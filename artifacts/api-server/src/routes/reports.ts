import { Router, type IRouter } from "express";
import { eq, count, sum, sql, desc } from "drizzle-orm";
import { db, ordersTable, orderItemsTable, productsTable, brandsTable, shopsTable, usersTable, inventoryTable, deliveriesTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/reports/dashboard", requireAuth, async (_req, res): Promise<void> => {
  // Total revenue & orders (this month vs last month for growth)
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);

  const [totalStats] = await db.select({
    totalRevenue: sql<number>`COALESCE(SUM(${ordersTable.total}), 0)`,
    totalOrders: count(ordersTable.id),
  }).from(ordersTable).where(sql`${ordersTable.status} NOT IN ('cancelled', 'rejected')`);

  const [lastMonthStats] = await db.select({
    totalRevenue: sql<number>`COALESCE(SUM(${ordersTable.total}), 0)`,
    totalOrders: count(ordersTable.id),
  }).from(ordersTable).where(sql`${ordersTable.created_at} BETWEEN ${startOfLastMonth} AND ${endOfLastMonth} AND ${ordersTable.status} NOT IN ('cancelled', 'rejected')`);

  const [pendingOrders] = await db.select({ count: count() }).from(ordersTable).where(eq(ordersTable.status, "pending"));
  const [activeShops] = await db.select({ count: count() }).from(shopsTable).where(eq(shopsTable.isActive, true));
  const [activeAgents] = await db.select({ count: count() }).from(usersTable).where(sql`${usersTable.role} = 'agent' AND ${usersTable.isActive} = true`);
  const [pendingDeliveries] = await db.select({ count: count() }).from(deliveriesTable).where(sql`${deliveriesTable.status} IN ('pending', 'assigned', 'in_transit')`);

  const inventoryItems = await db.select({
    quantity: inventoryTable.quantity,
    minStockLevel: productsTable.minStockLevel,
  }).from(inventoryTable).leftJoin(productsTable, eq(inventoryTable.productId, productsTable.id));

  const lowStockCount = inventoryItems.filter(i => i.quantity <= i.minStockLevel).length;

  // Monthly revenue for last 6 months
  const monthlyRevenue = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
    const label = d.toLocaleString("en", { month: "short", year: "2-digit" });

    const [stats] = await db.select({
      revenue: sql<number>`COALESCE(SUM(${ordersTable.total}), 0)`,
      orders: count(ordersTable.id),
    }).from(ordersTable).where(sql`${ordersTable.created_at} BETWEEN ${d} AND ${end} AND ${ordersTable.status} NOT IN ('cancelled', 'rejected')`);

    monthlyRevenue.push({
      label,
      revenue: parseFloat(String(stats.revenue)),
      orders: Number(stats.orders),
    });
  }

  // Recent orders
  const recentOrders = await db.select({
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
  }).from(ordersTable)
    .leftJoin(shopsTable, eq(ordersTable.shopId, shopsTable.id))
    .orderBy(desc(ordersTable.createdAt))
    .limit(5);

  const totalRevenue = parseFloat(String(totalStats.totalRevenue));
  const lastRevenue = parseFloat(String(lastMonthStats.totalRevenue));
  const totalOrders = Number(totalStats.totalOrders);
  const lastOrders = Number(lastMonthStats.totalOrders);

  res.json({
    totalRevenue,
    revenueGrowth: lastRevenue > 0 ? ((totalRevenue - lastRevenue) / lastRevenue) * 100 : 0,
    totalOrders,
    ordersGrowth: lastOrders > 0 ? ((totalOrders - lastOrders) / lastOrders) * 100 : 0,
    pendingOrders: Number(pendingOrders.count),
    activeShops: Number(activeShops.count),
    shopsGrowth: 0,
    lowStockProducts: lowStockCount,
    pendingDeliveries: Number(pendingDeliveries.count),
    activeAgents: Number(activeAgents.count),
    monthlyRevenue,
    recentOrders: recentOrders.map(o => ({
      ...o,
      shopName: o.shopName || "",
      agentName: null,
      subtotal: parseFloat(String(o.subtotal)),
      discount: parseFloat(String(o.discount)),
      total: parseFloat(String(o.total)),
      items: [],
    })),
  });
});

router.get("/reports/top-products", requireAuth, async (req, res): Promise<void> => {
  const { limit = "10" } = req.query as Record<string, string>;
  const limitNum = parseInt(limit, 10);

  const topProducts = await db.select({
    productId: orderItemsTable.productId,
    productName: productsTable.name,
    sku: productsTable.sku,
    brandName: brandsTable.name,
    totalSold: sql<number>`SUM(${orderItemsTable.quantity})`,
    totalRevenue: sql<number>`SUM(${orderItemsTable.totalPrice})`,
    imageUrl: productsTable.imageUrl,
  }).from(orderItemsTable)
    .leftJoin(productsTable, eq(orderItemsTable.productId, productsTable.id))
    .leftJoin(brandsTable, eq(productsTable.brandId, brandsTable.id))
    .leftJoin(ordersTable, eq(orderItemsTable.orderId, ordersTable.id))
    .where(sql`${ordersTable.status} NOT IN ('cancelled', 'rejected')`)
    .groupBy(orderItemsTable.productId, productsTable.name, productsTable.sku, brandsTable.name, productsTable.imageUrl)
    .orderBy(desc(sql`SUM(${orderItemsTable.quantity})`))
    .limit(limitNum);

  res.json(topProducts.map(p => ({
    ...p,
    totalSold: Number(p.totalSold),
    totalRevenue: parseFloat(String(p.totalRevenue)),
  })));
});

router.get("/reports/top-shops", requireAuth, async (req, res): Promise<void> => {
  const { limit = "10" } = req.query as Record<string, string>;
  const limitNum = parseInt(limit, 10);

  const topShops = await db.select({
    shopId: ordersTable.shopId,
    shopName: shopsTable.name,
    address: shopsTable.address,
    agentId: shopsTable.agentId,
    totalOrders: count(ordersTable.id),
    totalRevenue: sql<number>`SUM(${ordersTable.total})`,
  }).from(ordersTable)
    .leftJoin(shopsTable, eq(ordersTable.shopId, shopsTable.id))
    .where(sql`${ordersTable.status} NOT IN ('cancelled', 'rejected')`)
    .groupBy(ordersTable.shopId, shopsTable.name, shopsTable.address, shopsTable.agentId)
    .orderBy(desc(sql`SUM(${ordersTable.total})`))
    .limit(limitNum);

  const result = await Promise.all(topShops.map(async s => {
    const agent = s.agentId ? await db.select().from(usersTable).where(eq(usersTable.id, s.agentId)).then(r => r[0]) : null;
    return {
      ...s,
      agentName: agent?.name || null,
      totalOrders: Number(s.totalOrders),
      totalRevenue: parseFloat(String(s.totalRevenue)),
    };
  }));

  res.json(result);
});

router.get("/reports/sales", requireAuth, async (req, res): Promise<void> => {
  const { groupBy = "month" } = req.query as Record<string, string>;

  const now = new Date();
  const dataPoints = [];

  if (groupBy === "day") {
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      const label = start.toLocaleDateString("en", { month: "short", day: "numeric" });

      const [stats] = await db.select({
        revenue: sql<number>`COALESCE(SUM(${ordersTable.total}), 0)`,
        orders: count(ordersTable.id),
      }).from(ordersTable).where(sql`${ordersTable.created_at} BETWEEN ${start} AND ${end} AND ${ordersTable.status} NOT IN ('cancelled', 'rejected')`);

      dataPoints.push({ label, revenue: parseFloat(String(stats.revenue)), orders: Number(stats.orders) });
    }
  } else {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
      const label = d.toLocaleString("en", { month: "short", year: "2-digit" });

      const [stats] = await db.select({
        revenue: sql<number>`COALESCE(SUM(${ordersTable.total}), 0)`,
        orders: count(ordersTable.id),
      }).from(ordersTable).where(sql`${ordersTable.created_at} BETWEEN ${d} AND ${end} AND ${ordersTable.status} NOT IN ('cancelled', 'rejected')`);

      dataPoints.push({ label, revenue: parseFloat(String(stats.revenue)), orders: Number(stats.orders) });
    }
  }

  res.json(dataPoints);
});

router.get("/reports/financial", requireAuth, async (_req, res): Promise<void> => {
  const [totals] = await db.select({
    totalRevenue: sql<number>`COALESCE(SUM(${ordersTable.total}), 0)`,
    totalDiscount: sql<number>`COALESCE(SUM(${ordersTable.discount}), 0)`,
    totalOrders: count(ordersTable.id),
  }).from(ordersTable).where(sql`${ordersTable.status} NOT IN ('cancelled', 'rejected')`);

  // Revenue by brand
  const byBrand = await db.select({
    brandName: brandsTable.name,
    revenue: sql<number>`SUM(${orderItemsTable.totalPrice})`,
    orders: count(ordersTable.id),
  }).from(orderItemsTable)
    .leftJoin(ordersTable, eq(orderItemsTable.orderId, ordersTable.id))
    .leftJoin(productsTable, eq(orderItemsTable.productId, productsTable.id))
    .leftJoin(brandsTable, eq(productsTable.brandId, brandsTable.id))
    .where(sql`${ordersTable.status} NOT IN ('cancelled', 'rejected')`)
    .groupBy(brandsTable.name)
    .orderBy(desc(sql`SUM(${orderItemsTable.totalPrice})`));

  const totalRevenue = parseFloat(String(totals.totalRevenue));
  const totalOrders = Number(totals.totalOrders);
  const totalDiscounts = parseFloat(String(totals.totalDiscount));

  res.json({
    totalRevenue,
    totalCost: totalRevenue * 0.65,
    grossProfit: totalRevenue * 0.35,
    totalDiscounts,
    totalOrders,
    averageOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0,
    revenueByBrand: byBrand.map(b => ({
      brandName: b.brandName || "Unknown",
      revenue: parseFloat(String(b.revenue)),
      orders: Number(b.orders),
    })),
  });
});

router.get("/reports/agent-performance", requireAuth, async (_req, res): Promise<void> => {
  const agents = await db.select().from(usersTable).where(eq(usersTable.role, "agent"));

  const result = await Promise.all(agents.map(async agent => {
    const [orderStats] = await db.select({
      totalOrders: count(ordersTable.id),
      totalRevenue: sql<number>`COALESCE(SUM(${ordersTable.total}), 0)`,
    }).from(ordersTable).where(sql`${ordersTable.agent_id} = ${agent.id} AND ${ordersTable.status} NOT IN ('cancelled', 'rejected')`);

    const [shopCount] = await db.select({ count: count() }).from(shopsTable).where(eq(shopsTable.agentId, agent.id));

    const totalOrders = Number(orderStats.totalOrders);
    const totalRevenue = parseFloat(String(orderStats.totalRevenue));

    return {
      agentId: agent.id,
      agentName: agent.name,
      totalOrders,
      totalRevenue,
      totalShops: Number(shopCount.count),
      averageOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0,
    };
  }));

  res.json(result);
});

export default router;
