import { Router, type IRouter } from "express";
import { eq, count, sql, inArray } from "drizzle-orm";
import { db, deliveriesTable, ordersTable, shopsTable, usersTable, orderItemsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { notifyDriver } from "../lib/telegram";

const router: IRouter = Router();

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function getDeliveryFull(deliveryId: number) {
  const [delivery] = await db.select().from(deliveriesTable).where(eq(deliveriesTable.id, deliveryId));
  if (!delivery) return null;

  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, delivery.orderId));
  const [shop] = order ? await db.select().from(shopsTable).where(eq(shopsTable.id, order.shopId)) : [null];
  const driver = delivery.driverId ? await db.select().from(usersTable).where(eq(usersTable.id, delivery.driverId)).then(r => r[0]) : null;

  return {
    ...delivery,
    orderId: delivery.orderId,
    orderNumber: order?.orderNumber || "",
    shopId: order?.shopId || 0,
    shopName: shop?.name || "",
    shopAddress: shop?.address || "",
    shopLatitude: shop?.latitude || null,
    shopLongitude: shop?.longitude || null,
    driverName: driver?.name || null,
  };
}

// IMPORTANT: my-stats and my-count must come BEFORE /:id to avoid being swallowed
router.get("/deliveries/my-stats", requireAuth, async (req, res): Promise<void> => {
  if (req.userRole !== "delivery") {
    res.json({ assigned: 0, inTransit: 0, delivered: 0 });
    return;
  }

  const myDeliveries = await db.select().from(deliveriesTable)
    .where(eq(deliveriesTable.driverId, req.userId!));

  res.json({
    assigned: myDeliveries.filter(d => d.status === "assigned").length,
    inTransit: myDeliveries.filter(d => d.status === "in_transit").length,
    delivered: myDeliveries.filter(d => d.status === "delivered").length,
  });
});

router.get("/deliveries/my-count", requireAuth, async (req, res): Promise<void> => {
  if (req.userRole !== "delivery") {
    res.json({ count: 0 });
    return;
  }

  const myDeliveries = await db.select().from(deliveriesTable)
    .where(eq(deliveriesTable.driverId, req.userId!));

  res.json({ count: myDeliveries.filter(d => d.status === "assigned").length, total: myDeliveries.length });
});

// Smart driver availability ranking
// GET /api/drivers/available?shopLat=X&shopLng=Y
router.get("/drivers/available", requireRole("admin"), async (req, res): Promise<void> => {
  const { shopLat, shopLng } = req.query as Record<string, string>;
  const targetLat = shopLat ? parseFloat(shopLat) : null;
  const targetLng = shopLng ? parseFloat(shopLng) : null;

  // All delivery-role users
  const drivers = await db.select().from(usersTable).where(eq(usersTable.role, "delivery"));

  // Active deliveries for all drivers (assigned + in_transit)
  const activeDeliveries = await db.select({
    driverId: deliveriesTable.driverId,
    orderId: deliveriesTable.orderId,
    status: deliveriesTable.status,
  }).from(deliveriesTable)
    .where(sql`${deliveriesTable.status} IN ('assigned', 'in_transit') AND ${deliveriesTable.driverId} IS NOT NULL`);

  // Get shops for those active deliveries to find current driver locations
  const orderIds = activeDeliveries.map(d => d.orderId);
  let shopByOrderId: Record<number, { lat: number | null; lng: number | null; name: string }> = {};

  if (orderIds.length > 0) {
    const orders = await db.select({
      id: ordersTable.id,
      shopId: ordersTable.shopId,
    }).from(ordersTable).where(inArray(ordersTable.id, orderIds));

    const shopIds = [...new Set(orders.map(o => o.shopId))];
    const shops = shopIds.length > 0
      ? await db.select({ id: shopsTable.id, name: shopsTable.name, latitude: shopsTable.latitude, longitude: shopsTable.longitude })
          .from(shopsTable).where(inArray(shopsTable.id, shopIds))
      : [];

    const shopMap = Object.fromEntries(shops.map(s => [s.id, s]));
    for (const o of orders) {
      const s = shopMap[o.shopId];
      shopByOrderId[o.id] = { lat: s?.latitude ?? null, lng: s?.longitude ?? null, name: s?.name ?? "" };
    }
  }

  const result = drivers.map(driver => {
    const myActive = activeDeliveries.filter(d => d.driverId === driver.id);
    const activeCount = myActive.length;

    // Use the most recent active delivery's shop as the driver's current approximate position
    let currentLat: number | null = null;
    let currentLng: number | null = null;
    let currentShopName = "";

    for (const d of myActive) {
      const s = shopByOrderId[d.orderId];
      if (s?.lat && s?.lng) {
        currentLat = s.lat;
        currentLng = s.lng;
        currentShopName = s.name;
        break;
      }
    }

    let distanceKm: number | null = null;
    if (targetLat != null && targetLng != null) {
      if (currentLat != null && currentLng != null) {
        // Distance from driver's current location to target shop
        distanceKm = Math.round(haversineKm(currentLat, currentLng, targetLat, targetLng) * 10) / 10;
      } else {
        // Driver has no active deliveries — treat them as 0 km away (prefer idle drivers)
        distanceKm = 0;
      }
    }

    return {
      id: driver.id,
      name: driver.name,
      phone: driver.phone || null,
      activeCount,
      distanceKm,
      currentShopName: currentShopName || null,
    };
  });

  // Sort: fewest active deliveries first, then by distance ascending
  result.sort((a, b) => {
    if (a.activeCount !== b.activeCount) return a.activeCount - b.activeCount;
    if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
    return 0;
  });

  // Mark the top driver as recommended
  const ranked = result.map((d, idx) => ({ ...d, recommended: idx === 0 }));

  res.json({ drivers: ranked });
});

router.get("/deliveries", requireAuth, async (req, res): Promise<void> => {
  const { status, driverId, page = "1", limit = "50" } = req.query as Record<string, string>;
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const offset = (pageNum - 1) * limitNum;

  const filterDriverId = req.userRole === "delivery" ? req.userId : (driverId ? parseInt(driverId, 10) : undefined);

  let deliveries = await db.select().from(deliveriesTable)
    .orderBy(sql`${deliveriesTable.createdAt} DESC`)
    .limit(limitNum).offset(offset);

  if (filterDriverId) {
    deliveries = deliveries.filter(d => d.driverId === filterDriverId);
  }
  if (status) {
    deliveries = deliveries.filter(d => d.status === status);
  }

  const enriched = await Promise.all(deliveries.map(async d => {
    const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, d.orderId));
    const [shop] = order ? await db.select().from(shopsTable).where(eq(shopsTable.id, order.shopId)) : [null];
    const driver = d.driverId ? await db.select().from(usersTable).where(eq(usersTable.id, d.driverId)).then(r => r[0]) : null;

    return {
      ...d,
      orderNumber: order?.orderNumber || "",
      shopId: order?.shopId || 0,
      shopName: shop?.name || "",
      shopAddress: shop?.address || "",
      shopLatitude: shop?.latitude || null,
      shopLongitude: shop?.longitude || null,
      driverName: driver?.name || null,
    };
  }));

  const [totalResult] = await db.select({ count: count() }).from(deliveriesTable);

  res.json({ deliveries: enriched, total: Number(totalResult.count), page: pageNum, limit: limitNum });
});

router.get("/deliveries/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const delivery = await getDeliveryFull(id);
  if (!delivery) {
    res.status(404).json({ message: "Delivery not found" });
    return;
  }

  res.json(delivery);
});

router.post("/deliveries/:id/assign", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { driverId, scheduledAt } = req.body;

  await db.update(deliveriesTable)
    .set({ driverId, status: "assigned", scheduledAt: scheduledAt ? new Date(scheduledAt) : null })
    .where(eq(deliveriesTable.id, id));

  const delivery = await getDeliveryFull(id);
  if (!delivery) {
    res.status(404).json({ message: "Delivery not found" });
    return;
  }

  // Telegram notification to the assigned driver
  if (driverId) {
    try {
      const [driver] = await db.select({ telegramChatId: usersTable.telegramChatId })
        .from(usersTable).where(eq(usersTable.id, Number(driverId)));
      const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, delivery.orderId));
      const itemRows = order ? await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id)) : [];
      await notifyDriver(driver?.telegramChatId, {
        orderNumber: delivery.orderNumber ?? String(id),
        shopName: delivery.shopName ?? "",
        shopAddress: delivery.shopAddress ?? "",
        itemCount: itemRows.length,
      });
    } catch { /* never crash on notification errors */ }
  }

  res.json(delivery);
});

router.put("/deliveries/:id/status", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { status, notes } = req.body;

  const updateData: Record<string, unknown> = { status, notes };
  if (status === "delivered") {
    updateData.deliveredAt = new Date();
    const [delivery] = await db.select().from(deliveriesTable).where(eq(deliveriesTable.id, id));
    if (delivery) {
      await db.update(ordersTable).set({ status: "delivered" }).where(eq(ordersTable.id, delivery.orderId));
    }
  }

  await db.update(deliveriesTable).set(updateData as Parameters<typeof db.update>[0]).where(eq(deliveriesTable.id, id));

  const delivery = await getDeliveryFull(id);
  if (!delivery) {
    res.status(404).json({ message: "Delivery not found" });
    return;
  }

  res.json(delivery);
});

export default router;
