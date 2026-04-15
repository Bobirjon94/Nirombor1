import { Router, type IRouter } from "express";
import { eq, and, count, sql, gte, lte } from "drizzle-orm";
import { db, ordersTable, orderItemsTable, productsTable, shopsTable, usersTable, inventoryTable, stockMovementsTable, deliveriesTable, promotionsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { notifyDriver, notifyNewOrder } from "../lib/telegram";

const router: IRouter = Router();

async function getOrderWithItems(orderId: number) {
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!order) return null;

  const [shop] = await db.select().from(shopsTable).where(eq(shopsTable.id, order.shopId));
  const agent = order.agentId ? await db.select().from(usersTable).where(eq(usersTable.id, order.agentId)).then(r => r[0]) : null;

  const items = await db.select({
    id: orderItemsTable.id,
    productId: orderItemsTable.productId,
    productName: productsTable.name,
    sku: productsTable.sku,
    currency: productsTable.currency,
    quantity: orderItemsTable.quantity,
    unitPrice: orderItemsTable.unitPrice,
    totalPrice: orderItemsTable.totalPrice,
  }).from(orderItemsTable)
    .leftJoin(productsTable, eq(orderItemsTable.productId, productsTable.id))
    .where(eq(orderItemsTable.orderId, orderId));

  return {
    ...order,
    shopName: shop?.name || "",
    agentName: agent?.name || null,
    subtotal: parseFloat(String(order.subtotal)),
    discount: parseFloat(String(order.discount)),
    total: parseFloat(String(order.total)),
    items: items.map(item => ({
      ...item,
      unitPrice: parseFloat(String(item.unitPrice)),
      totalPrice: parseFloat(String(item.totalPrice)),
    })),
  };
}

router.get("/orders", requireAuth, async (req, res): Promise<void> => {
  const { status, shopId, agentId, from, to, page = "1", limit = "50" } = req.query as Record<string, string>;
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const offset = (pageNum - 1) * limitNum;

  const conditions: any[] = [];
  if (status) conditions.push(eq(ordersTable.status, status as any));
  if (shopId) conditions.push(eq(ordersTable.shopId, parseInt(shopId, 10)));
  if (agentId) conditions.push(eq(ordersTable.agentId, parseInt(agentId, 10)));
  if (from) conditions.push(gte(ordersTable.createdAt, new Date(from)));
  if (to) conditions.push(lte(ordersTable.createdAt, new Date(to)));

  const baseSelect = db.select({
    id: ordersTable.id,
    orderNumber: ordersTable.orderNumber,
    shopId: ordersTable.shopId,
    agentId: ordersTable.agentId,
    status: ordersTable.status,
    subtotal: ordersTable.subtotal,
    discount: ordersTable.discount,
    total: ordersTable.total,
    notes: ordersTable.notes,
    rejectionReason: ordersTable.rejectionReason,
    createdAt: ordersTable.createdAt,
    updatedAt: ordersTable.updatedAt,
    shopName: shopsTable.name,
    shopLatitude: shopsTable.latitude,
    shopLongitude: shopsTable.longitude,
    agentName: usersTable.name,
  }).from(ordersTable)
    .leftJoin(shopsTable, eq(ordersTable.shopId, shopsTable.id))
    .leftJoin(usersTable, eq(ordersTable.agentId, usersTable.id))
    .orderBy(sql`${ordersTable.createdAt} DESC`);

  const orders = conditions.length > 0
    ? await baseSelect.where(and(...conditions)).limit(limitNum).offset(offset)
    : await baseSelect.limit(limitNum).offset(offset);

  const [totalResult] = conditions.length > 0
    ? await db.select({ count: count() }).from(ordersTable).where(and(...conditions))
    : await db.select({ count: count() }).from(ordersTable);

  const ordersWithItems = await Promise.all(
    orders.map(async order => {
      const items = await db.select({
        id: orderItemsTable.id,
        productId: orderItemsTable.productId,
        productName: productsTable.name,
        sku: productsTable.sku,
        currency: productsTable.currency,
        quantity: orderItemsTable.quantity,
        unitPrice: orderItemsTable.unitPrice,
        totalPrice: orderItemsTable.totalPrice,
      }).from(orderItemsTable)
        .leftJoin(productsTable, eq(orderItemsTable.productId, productsTable.id))
        .where(eq(orderItemsTable.orderId, order.id));

      return {
        ...order,
        shopName: order.shopName || "",
        shopLatitude: (order as any).shopLatitude ?? null,
        shopLongitude: (order as any).shopLongitude ?? null,
        agentName: order.agentName || null,
        subtotal: parseFloat(String(order.subtotal)),
        discount: parseFloat(String(order.discount)),
        total: parseFloat(String(order.total)),
        items: items.map(item => ({
          ...item,
          unitPrice: parseFloat(String(item.unitPrice)),
          totalPrice: parseFloat(String(item.totalPrice)),
        })),
      };
    })
  );

  res.json({ orders: ordersWithItems, total: Number(totalResult.count), page: pageNum, limit: limitNum });
});

router.post("/orders", requireAuth, async (req, res): Promise<void> => {
  const { shopId, items, notes, promotionCode } = req.body;

  if (!shopId || !items || items.length === 0) {
    res.status(400).json({ message: "Shop ID and items are required" });
    return;
  }

  // Calculate totals + validate stock availability
  let subtotal = 0;
  const enrichedItems = [];

  for (const item of items) {
    const [product] = await db.select().from(productsTable).where(eq(productsTable.id, item.productId));
    if (!product) {
      res.status(400).json({ message: `Mahsulot topilmadi: ${item.productId}` });
      return;
    }
    const [inv] = await db.select().from(inventoryTable).where(eq(inventoryTable.productId, item.productId));
    const available = inv ? inv.quantity : 0;
    if (item.quantity > available) {
      res.status(400).json({ message: `"${product.name}" uchun zaxira yetarli emas. Mavjud: ${available}, So'ralgan: ${item.quantity}` });
      return;
    }
    const unitPrice = parseFloat(String(product.wholesalePrice));
    const totalPrice = unitPrice * item.quantity;
    subtotal += totalPrice;
    enrichedItems.push({ productId: item.productId, quantity: item.quantity, unitPrice, totalPrice });
  }

  // Apply promotion
  let discount = 0;
  if (promotionCode) {
    const [promo] = await db.select().from(promotionsTable).where(eq(promotionsTable.code, promotionCode));
    if (promo && promo.isActive) {
      if (promo.discountType === "percentage") {
        discount = subtotal * (parseFloat(String(promo.discountValue)) / 100);
      } else {
        discount = parseFloat(String(promo.discountValue));
      }
      await db.update(promotionsTable).set({ usageCount: promo.usageCount + 1 }).where(eq(promotionsTable.id, promo.id));
    }
  }

  const total = subtotal - discount;
  const orderNumber = `ORD-${Date.now()}`;

  const [order] = await db.insert(ordersTable).values({
    orderNumber,
    shopId,
    agentId: req.userRole === "agent" ? req.userId : null,
    subtotal: String(subtotal),
    discount: String(discount),
    total: String(total),
    notes,
    promotionCode,
  }).returning();

  for (const item of enrichedItems) {
    await db.insert(orderItemsTable).values({
      orderId: order.id,
      productId: item.productId,
      quantity: item.quantity,
      unitPrice: String(item.unitPrice),
      totalPrice: String(item.totalPrice),
    });
  }

  const result = await getOrderWithItems(order.id);

  // ── Notify all admins about the new order ──────────────────────
  try {
    const [shop] = await db.select().from(shopsTable).where(eq(shopsTable.id, shopId));
    const admins = await db.select({ telegramChatId: usersTable.telegramChatId })
      .from(usersTable).where(eq(usersTable.role, "admin"));
    for (const admin of admins) {
      await notifyNewOrder(admin.telegramChatId, {
        orderNumber,
        shopName: shop?.name ?? "",
        itemCount: enrichedItems.length,
        total,
        notes,
      });
    }
  } catch { /* never crash on notification errors */ }
  // ───────────────────────────────────────────────────────────────

  res.status(201).json(result);
});

router.get("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const order = await getOrderWithItems(id);
  if (!order) {
    res.status(404).json({ message: "Order not found" });
    return;
  }

  res.json(order);
});

router.post("/orders/:id/approve", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { driverId } = req.body || {};

  const [order] = await db.update(ordersTable)
    .set({ status: "approved" })
    .where(eq(ordersTable.id, id))
    .returning();

  if (!order) {
    res.status(404).json({ message: "Order not found" });
    return;
  }

  // Deduct stock from warehouse
  const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, id));
  for (const item of items) {
    await db.update(inventoryTable)
      .set({ quantity: sql`GREATEST(0, ${inventoryTable.quantity} - ${item.quantity})` })
      .where(eq(inventoryTable.productId, item.productId));

    await db.insert(stockMovementsTable).values({
      productId: item.productId,
      type: "out",
      quantity: item.quantity,
      reason: `Tasdiqlangan buyurtma: ${order.orderNumber}`,
      orderId: id,
    });
  }

  // Check if delivery already exists (prevent duplicate)
  const existing = await db.select().from(deliveriesTable).where(eq(deliveriesTable.orderId, id));
  if (existing.length === 0) {
    const { driverId } = req.body || {};
    if (driverId) {
      await db.insert(deliveriesTable).values({ orderId: id, driverId: Number(driverId), status: "assigned" });
    } else {
      await db.insert(deliveriesTable).values({ orderId: id });
    }
  } else {
    const { driverId } = req.body || {};
    if (driverId) {
      await db.update(deliveriesTable)
        .set({ driverId: Number(driverId), status: "assigned" })
        .where(eq(deliveriesTable.orderId, id));
    }
  }

  const result = await getOrderWithItems(id);

  // ── Notify assigned driver ─────────────────────────────────────
  if (driverId) {
    try {
      const [shop] = await db.select().from(shopsTable).where(eq(shopsTable.id, order.shopId));
      const [driver] = await db.select({ telegramChatId: usersTable.telegramChatId })
        .from(usersTable).where(eq(usersTable.id, Number(driverId)));
      await notifyDriver(driver?.telegramChatId, {
        orderNumber: order.orderNumber ?? String(id),
        shopName: shop?.name ?? "",
        shopAddress: shop?.address ?? "",
        itemCount: items.length,
      });
    } catch { /* never crash on notification errors */ }
  }
  // ───────────────────────────────────────────────────────────────

  res.json(result);
});

router.post("/orders/:id/reject", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { reason } = req.body || {};

  const [order] = await db.update(ordersTable)
    .set({ status: "rejected", rejectionReason: reason || null })
    .where(eq(ordersTable.id, id))
    .returning();

  if (!order) {
    res.status(404).json({ message: "Order not found" });
    return;
  }

  const result = await getOrderWithItems(id);
  res.json(result);
});

router.put("/orders/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { items, notes, discount } = req.body;

  const [existingOrder] = await db.select().from(ordersTable).where(eq(ordersTable.id, id));
  if (!existingOrder) {
    res.status(404).json({ message: "Buyurtma topilmadi" });
    return;
  }
  if (existingOrder.status !== "pending") {
    res.status(400).json({ message: "Faqat kutilayotgan buyurtmalarni tahrirlash mumkin" });
    return;
  }

  let subtotal = 0;
  const enrichedItems: { productId: number; quantity: number; unitPrice: number; totalPrice: number }[] = [];

  if (items && items.length > 0) {
    for (const item of items) {
      const [product] = await db.select().from(productsTable).where(eq(productsTable.id, item.productId));
      if (!product) {
        res.status(400).json({ message: `Mahsulot ${item.productId} topilmadi` });
        return;
      }
      const unitPrice = item.unitPrice !== undefined ? item.unitPrice : parseFloat(String(product.wholesalePrice));
      const totalPrice = unitPrice * item.quantity;
      subtotal += totalPrice;
      enrichedItems.push({ productId: item.productId, quantity: item.quantity, unitPrice, totalPrice });
    }

    await db.delete(orderItemsTable).where(eq(orderItemsTable.orderId, id));
    for (const item of enrichedItems) {
      await db.insert(orderItemsTable).values({
        orderId: id,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: String(item.unitPrice),
        totalPrice: String(item.totalPrice),
      });
    }
  } else {
    const existingItems = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, id));
    for (const item of existingItems) {
      subtotal += parseFloat(String(item.totalPrice));
    }
  }

  const discountVal = discount !== undefined ? parseFloat(String(discount)) : parseFloat(String(existingOrder.discount));
  const total = subtotal - discountVal;

  await db.update(ordersTable).set({
    subtotal: String(subtotal),
    discount: String(discountVal),
    total: String(total),
    notes: notes !== undefined ? notes : existingOrder.notes,
  }).where(eq(ordersTable.id, id));

  const result = await getOrderWithItems(id);
  res.json(result);
});

router.post("/orders/:id/cancel", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [order] = await db.update(ordersTable)
    .set({ status: "cancelled" })
    .where(eq(ordersTable.id, id))
    .returning();

  if (!order) {
    res.status(404).json({ message: "Order not found" });
    return;
  }

  const result = await getOrderWithItems(id);
  res.json(result);
});

export default router;
