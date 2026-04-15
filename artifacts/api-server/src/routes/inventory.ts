import { Router, type IRouter } from "express";
import { eq, lt, sql } from "drizzle-orm";
import { db, inventoryTable, stockMovementsTable, productsTable, brandsTable } from "@workspace/db";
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
      brandName: brandsTable.name,
      category: productsTable.category,
      imageUrl: productsTable.imageUrl,
    })
    .from(inventoryTable)
    .leftJoin(productsTable, eq(inventoryTable.productId, productsTable.id))
    .leftJoin(brandsTable, eq(productsTable.brandId, brandsTable.id));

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

// Scan gun endpoint: look up product by SKU and return with stock + pack info
router.get("/inventory/scan/:sku", requireAuth, async (req, res): Promise<void> => {
  const sku = Array.isArray(req.params.sku) ? req.params.sku[0] : req.params.sku;

  const [product] = await db
    .select({
      id: productsTable.id,
      name: productsTable.name,
      sku: productsTable.sku,
      unit: productsTable.unit,
      packSize: productsTable.packSize,
      minStockLevel: productsTable.minStockLevel,
      quantity: inventoryTable.quantity,
      productId: inventoryTable.productId,
    })
    .from(productsTable)
    .leftJoin(inventoryTable, eq(inventoryTable.productId, productsTable.id))
    .where(eq(productsTable.sku, sku));

  if (!product) {
    res.status(404).json({ message: `SKU topilmadi: ${sku}` });
    return;
  }

  res.json({
    id: product.id,
    name: product.name,
    sku: product.sku,
    unit: product.unit,
    packSize: product.packSize ?? 1,
    currentStock: product.quantity ?? 0,
    minStockLevel: product.minStockLevel,
    isLowStock: (product.quantity ?? 0) <= product.minStockLevel,
  });
});

// Scan-based stock movement: add or remove stock by SKU
router.post("/inventory/scan", requireRole("admin"), async (req, res): Promise<void> => {
  const { sku, mode, units, boxes, counterparty } = req.body;
  // mode: "in" | "out"
  // units: number of individual units
  // boxes: number of boxes (multiplied by packSize on the server)

  if (!sku || !mode) {
    res.status(400).json({ message: "sku and mode are required" });
    return;
  }

  const [product] = await db.select().from(productsTable).where(eq(productsTable.sku, sku));
  if (!product) {
    res.status(404).json({ message: `SKU topilmadi: ${sku}` });
    return;
  }

  const packSize = product.packSize ?? 1;
  const boxUnits = (Number(boxes) || 0) * packSize;
  const looseUnits = Number(units) || 0;
  const totalUnits = boxUnits + looseUnits;

  if (totalUnits <= 0) {
    res.status(400).json({ message: "Miqdor noldan katta bo'lishi kerak" });
    return;
  }

  const [existing] = await db.select().from(inventoryTable).where(eq(inventoryTable.productId, product.id));
  if (!existing) {
    res.status(404).json({ message: "Inventory yozuvi topilmadi" });
    return;
  }

  let newQty: number;
  if (mode === "in") {
    newQty = existing.quantity + totalUnits;
  } else {
    newQty = Math.max(0, existing.quantity - totalUnits);
  }

  const [updated] = await db.update(inventoryTable)
    .set({ quantity: newQty, lastUpdated: new Date() })
    .where(eq(inventoryTable.productId, product.id))
    .returning();

  const boxDesc = Number(boxes) > 0 ? ` (${boxes} quti × ${packSize})` : "";
  await db.insert(stockMovementsTable).values({
    productId: product.id,
    type: mode,
    quantity: totalUnits,
    reason: `Skanerdan: ${mode === "in" ? "Qabul" : "Chiqim"} — ${totalUnits} ${product.unit}${boxDesc}`,
    counterparty: counterparty || null,
  });

  res.json({
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    unit: product.unit,
    packSize,
    previousStock: existing.quantity,
    addedUnits: totalUnits,
    newStock: updated.quantity,
    mode,
  });
});

// Per-product kirim/chiqim summary
router.get("/inventory/summary", requireRole("admin"), async (req, res): Promise<void> => {
  const rows = await db
    .select({
      productId: productsTable.id,
      productName: productsTable.name,
      sku: productsTable.sku,
      unit: productsTable.unit,
      currentStock: inventoryTable.quantity,
      minStockLevel: productsTable.minStockLevel,
      totalIn: sql<number>`COALESCE(SUM(CASE WHEN ${stockMovementsTable.type} = 'in' THEN ${stockMovementsTable.quantity} ELSE 0 END), 0)`,
      totalOut: sql<number>`COALESCE(SUM(CASE WHEN ${stockMovementsTable.type} = 'out' THEN ${stockMovementsTable.quantity} ELSE 0 END), 0)`,
      totalAdjustment: sql<number>`COALESCE(SUM(CASE WHEN ${stockMovementsTable.type} = 'adjustment' THEN ${stockMovementsTable.quantity} ELSE 0 END), 0)`,
      movementCount: sql<number>`COUNT(${stockMovementsTable.id})`,
    })
    .from(inventoryTable)
    .leftJoin(productsTable, eq(inventoryTable.productId, productsTable.id))
    .leftJoin(stockMovementsTable, eq(stockMovementsTable.productId, productsTable.id))
    .groupBy(
      productsTable.id, productsTable.name, productsTable.sku,
      productsTable.unit, productsTable.minStockLevel, inventoryTable.quantity
    )
    .orderBy(productsTable.name);

  res.json(rows.map(r => ({
    ...r,
    totalIn: Number(r.totalIn),
    totalOut: Number(r.totalOut),
    totalAdjustment: Number(r.totalAdjustment),
    movementCount: Number(r.movementCount),
    isLowStock: (r.currentStock ?? 0) <= (r.minStockLevel ?? 0),
  })));
});

router.get("/inventory/movements", requireAuth, async (req, res): Promise<void> => {
  const { productId, from, to } = req.query as Record<string, string>;

  const movements = await db
    .select({
      id: stockMovementsTable.id,
      productId: stockMovementsTable.productId,
      productName: productsTable.name,
      sku: productsTable.sku,
      type: stockMovementsTable.type,
      quantity: stockMovementsTable.quantity,
      reason: stockMovementsTable.reason,
      counterparty: stockMovementsTable.counterparty,
      orderId: stockMovementsTable.orderId,
      createdAt: stockMovementsTable.createdAt,
    })
    .from(stockMovementsTable)
    .leftJoin(productsTable, eq(stockMovementsTable.productId, productsTable.id))
    .orderBy(sql`${stockMovementsTable.createdAt} DESC`);

  res.json(movements);
});

export default router;
