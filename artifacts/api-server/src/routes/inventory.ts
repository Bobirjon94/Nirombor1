import { Router, type IRouter } from "express";
import { eq, lt, sql } from "drizzle-orm";
import { db, inventoryTable, stockMovementsTable, productsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/inventory", requireAuth, async (req, res): Promise<void> => {
  const { lowStock } = req.query as Record<string, string>;

  const items = await db
    .select({
      id: inventoryTable.id,
      productId: inventoryTable.productId,
      productName: productsTable.name,
      sku: productsTable.sku,
      quantity: inventoryTable.quantity,
      minStockLevel: productsTable.minStockLevel,
      lastUpdated: inventoryTable.lastUpdated,
    })
    .from(inventoryTable)
    .leftJoin(productsTable, eq(inventoryTable.productId, productsTable.id));

  const mapped = items.map(item => ({
    ...item,
    isLowStock: item.quantity <= item.minStockLevel,
  }));

  if (lowStock === "true") {
    res.json(mapped.filter(i => i.isLowStock));
    return;
  }

  res.json(mapped);
});

router.put("/inventory/:productId", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.productId) ? req.params.productId[0] : req.params.productId;
  const productId = parseInt(raw, 10);
  const { quantity, reason } = req.body;

  const [existing] = await db.select().from(inventoryTable).where(eq(inventoryTable.productId, productId));

  if (!existing) {
    res.status(404).json({ message: "Inventory record not found" });
    return;
  }

  const diff = quantity - existing.quantity;
  const type = diff > 0 ? "in" : diff < 0 ? "out" : "adjustment";

  const [updated] = await db.update(inventoryTable)
    .set({ quantity, lastUpdated: new Date() })
    .where(eq(inventoryTable.productId, productId))
    .returning();

  await db.insert(stockMovementsTable).values({
    productId,
    type,
    quantity: Math.abs(diff),
    reason: reason || "Manual adjustment",
  });

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, productId));

  res.json({
    ...updated,
    productName: product?.name || "",
    sku: product?.sku || "",
    minStockLevel: product?.minStockLevel || 10,
    isLowStock: updated.quantity <= (product?.minStockLevel || 10),
  });
});

router.get("/inventory/movements", requireAuth, async (req, res): Promise<void> => {
  const { productId, from, to } = req.query as Record<string, string>;

  const movements = await db
    .select({
      id: stockMovementsTable.id,
      productId: stockMovementsTable.productId,
      productName: productsTable.name,
      type: stockMovementsTable.type,
      quantity: stockMovementsTable.quantity,
      reason: stockMovementsTable.reason,
      orderId: stockMovementsTable.orderId,
      createdAt: stockMovementsTable.createdAt,
    })
    .from(stockMovementsTable)
    .leftJoin(productsTable, eq(stockMovementsTable.productId, productsTable.id))
    .orderBy(sql`${stockMovementsTable.createdAt} DESC`);

  res.json(movements);
});

export default router;
