import { Router, type IRouter } from "express";
import { eq, count, sql } from "drizzle-orm";
import { db, deliveriesTable, ordersTable, shopsTable, usersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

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

router.get("/deliveries", requireAuth, async (req, res): Promise<void> => {
  const { status, driverId, page = "1", limit = "50" } = req.query as Record<string, string>;
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const offset = (pageNum - 1) * limitNum;

  // For delivery role, filter by their driver ID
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

  res.json(delivery);
});

router.put("/deliveries/:id/status", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { status, notes } = req.body;

  const updateData: Record<string, unknown> = { status, notes };
  if (status === "delivered") {
    updateData.deliveredAt = new Date();
    // Update order status too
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
  
  const assignedCount = myDeliveries.filter(d => d.status === "assigned").length;
  
  res.json({ count: assignedCount, total: myDeliveries.length });
});

export default router;
