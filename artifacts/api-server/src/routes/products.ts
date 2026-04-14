import { Router, type IRouter } from "express";
import { eq, and, like, count, sql } from "drizzle-orm";
import { db, productsTable, brandsTable, inventoryTable, stockMovementsTable, orderItemsTable, ordersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/products", requireAuth, async (req, res): Promise<void> => {
  const { brandId, search, page = "1", limit = "50" } = req.query as Record<string, string>;
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const offset = (pageNum - 1) * limitNum;

  const conditions = [];
  if (brandId) conditions.push(eq(productsTable.brandId, parseInt(brandId, 10)));
  if (search) conditions.push(like(productsTable.name, `%${search}%`));

  const baseQuery = db
    .select({
      id: productsTable.id,
      name: productsTable.name,
      sku: productsTable.sku,
      description: productsTable.description,
      brandId: productsTable.brandId,
      brandName: brandsTable.name,
      category: productsTable.category,
      unitPrice: productsTable.unitPrice,
      wholesalePrice: productsTable.wholesalePrice,
      unit: productsTable.unit,
      imageUrl: productsTable.imageUrl,
      isActive: productsTable.isActive,
      minStockLevel: productsTable.minStockLevel,
      packSize: productsTable.packSize,
      currency: productsTable.currency,
      stockQuantity: sql<number>`COALESCE(${inventoryTable.quantity}, 0)`.as("stock_quantity"),
      createdAt: productsTable.createdAt,
    })
    .from(productsTable)
    .leftJoin(brandsTable, eq(productsTable.brandId, brandsTable.id))
    .leftJoin(inventoryTable, eq(productsTable.id, inventoryTable.productId));

  let products;
  let totalResult;

  if (conditions.length > 0) {
    products = await baseQuery.where(and(...conditions)).limit(limitNum).offset(offset);
    [totalResult] = await db.select({ count: count() }).from(productsTable).where(and(...conditions));
  } else {
    products = await baseQuery.limit(limitNum).offset(offset);
    [totalResult] = await db.select({ count: count() }).from(productsTable);
  }

  const mapped = products.map(p => ({
    ...p,
    unitPrice: parseFloat(p.unitPrice as unknown as string),
    wholesalePrice: parseFloat(p.wholesalePrice as unknown as string),
    stockQuantity: Number(p.stockQuantity),
  }));

  res.json({ products: mapped, total: Number(totalResult.count), page: pageNum, limit: limitNum });
});

// Bulk CSV import — MUST be before /:id wildcard
router.post("/products/import", requireRole("admin"), async (req, res): Promise<void> => {
  const { rows } = req.body as {
    rows: Array<{
      name: string;
      sku?: string;
      brand: string;
      category?: string;
      unit?: string;
      packSize?: number;
      unitPrice: number;
      wholesalePrice: number;
      currency?: string;
    }>;
  };

  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ message: "Rows array is required" });
    return;
  }

  const results = { created: 0, skipped: 0, errors: [] as { row: number; message: string }[] };

  // Cache brands to avoid repeated queries
  const brandCache: Record<string, number> = {};
  const allBrands = await db.select({ id: brandsTable.id, name: brandsTable.name }).from(brandsTable);
  allBrands.forEach(b => { brandCache[b.name.toLowerCase()] = b.id; });

  // Cache existing SKUs
  const existingSkus = new Set<string>();
  const allSkus = await db.select({ sku: productsTable.sku }).from(productsTable);
  allSkus.forEach(p => existingSkus.add(p.sku));

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    try {
      if (!row.name || !row.brand || !row.unitPrice || !row.wholesalePrice) {
        results.errors.push({ row: i + 1, message: `${i + 1}-qatorda majburiy maydonlar yo'q (nom, brend, narx)` });
        continue;
      }

      // Resolve or create brand
      const brandKey = row.brand.trim().toLowerCase();
      let brandId = brandCache[brandKey];
      if (!brandId) {
        const [newBrand] = await db.insert(brandsTable).values({ name: row.brand.trim() }).returning({ id: brandsTable.id });
        brandId = newBrand.id;
        brandCache[brandKey] = brandId;
      }

      // Auto-generate SKU if not provided
      let sku = (row.sku || "").trim();
      if (!sku) {
        const prefix = row.brand.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
        let counter = 1;
        do {
          sku = `${prefix}-${String(counter).padStart(4, "0")}`;
          counter++;
        } while (existingSkus.has(sku));
      }

      if (existingSkus.has(sku)) {
        results.skipped++;
        continue;
      }

      const [product] = await db.insert(productsTable).values({
        name: row.name.trim(),
        sku,
        brandId,
        category: row.category?.trim() || null,
        unit: row.unit?.trim() || "dona",
        packSize: row.packSize ?? 1,
        unitPrice: String(row.unitPrice),
        wholesalePrice: String(row.wholesalePrice),
        currency: row.currency || "UZS",
        isActive: true,
        minStockLevel: 10,
      }).returning({ id: productsTable.id });

      await db.insert(inventoryTable).values({ productId: product.id, quantity: 0 });
      existingSkus.add(sku);
      results.created++;
    } catch (err: any) {
      results.errors.push({ row: i + 1, message: err.message || "Noma'lum xato" });
    }
  }

  res.json(results);
});

// SKU lookup — MUST be before /:id wildcard
router.get("/products/by-sku/:sku", requireAuth, async (req, res): Promise<void> => {
  const sku = Array.isArray(req.params.sku) ? req.params.sku[0] : req.params.sku;

  const [product] = await db
    .select({
      id: productsTable.id,
      name: productsTable.name,
      sku: productsTable.sku,
      unit: productsTable.unit,
      packSize: productsTable.packSize,
      currency: productsTable.currency,
      minStockLevel: productsTable.minStockLevel,
      brandName: brandsTable.name,
      stockQuantity: sql<number>`COALESCE(${inventoryTable.quantity}, 0)`.as("stock_quantity"),
    })
    .from(productsTable)
    .leftJoin(brandsTable, eq(productsTable.brandId, brandsTable.id))
    .leftJoin(inventoryTable, eq(productsTable.id, inventoryTable.productId))
    .where(eq(productsTable.sku, sku));

  if (!product) {
    res.status(404).json({ message: `SKU topilmadi: ${sku}` });
    return;
  }

  res.json({
    ...product,
    stockQuantity: Number(product.stockQuantity),
  });
});

router.post("/products", requireRole("admin"), async (req, res): Promise<void> => {
  const { name, sku, description, brandId, category, unitPrice, wholesalePrice, unit, imageUrl, isActive, minStockLevel, packSize, currency } = req.body;

  if (!name || !sku || !brandId || !unitPrice || !wholesalePrice) {
    res.status(400).json({ message: "Missing required fields" });
    return;
  }

  const [product] = await db.insert(productsTable).values({
    name, sku, description, brandId, category, unitPrice: String(unitPrice), wholesalePrice: String(wholesalePrice),
    unit: unit || "piece", imageUrl, isActive: isActive ?? true, minStockLevel: minStockLevel ?? 10,
    packSize: packSize ?? 1, currency: currency || "UZS",
  }).returning();

  // Create inventory record
  await db.insert(inventoryTable).values({ productId: product.id, quantity: 0 });

  const [brand] = await db.select().from(brandsTable).where(eq(brandsTable.id, product.brandId));

  res.status(201).json({
    ...product,
    brandName: brand?.name || "",
    unitPrice: parseFloat(product.unitPrice as unknown as string),
    wholesalePrice: parseFloat(product.wholesalePrice as unknown as string),
    stockQuantity: 0,
  });
});

router.get("/products/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [product] = await db
    .select({
      id: productsTable.id,
      name: productsTable.name,
      sku: productsTable.sku,
      description: productsTable.description,
      brandId: productsTable.brandId,
      brandName: brandsTable.name,
      category: productsTable.category,
      unitPrice: productsTable.unitPrice,
      wholesalePrice: productsTable.wholesalePrice,
      unit: productsTable.unit,
      imageUrl: productsTable.imageUrl,
      isActive: productsTable.isActive,
      minStockLevel: productsTable.minStockLevel,
      stockQuantity: sql<number>`COALESCE(${inventoryTable.quantity}, 0)`.as("stock_quantity"),
      createdAt: productsTable.createdAt,
    })
    .from(productsTable)
    .leftJoin(brandsTable, eq(productsTable.brandId, brandsTable.id))
    .leftJoin(inventoryTable, eq(productsTable.id, inventoryTable.productId))
    .where(eq(productsTable.id, id));

  if (!product) {
    res.status(404).json({ message: "Product not found" });
    return;
  }

  res.json({
    ...product,
    unitPrice: parseFloat(product.unitPrice as unknown as string),
    wholesalePrice: parseFloat(product.wholesalePrice as unknown as string),
    stockQuantity: Number(product.stockQuantity),
  });
});

router.put("/products/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const { name, sku, description, brandId, category, unitPrice, wholesalePrice, unit, imageUrl, isActive, minStockLevel, packSize, currency } = req.body;

  const [product] = await db.update(productsTable)
    .set({ name, sku, description, brandId, category, unitPrice: String(unitPrice), wholesalePrice: String(wholesalePrice), unit, imageUrl, isActive, minStockLevel, packSize, currency: currency || "UZS" })
    .where(eq(productsTable.id, id))
    .returning();

  if (!product) {
    res.status(404).json({ message: "Product not found" });
    return;
  }

  const [brand] = await db.select().from(brandsTable).where(eq(brandsTable.id, product.brandId));
  const [inv] = await db.select().from(inventoryTable).where(eq(inventoryTable.productId, id));

  res.json({
    ...product,
    brandName: brand?.name || "",
    unitPrice: parseFloat(product.unitPrice as unknown as string),
    wholesalePrice: parseFloat(product.wholesalePrice as unknown as string),
    stockQuantity: inv?.quantity || 0,
  });
});

router.delete("/products/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [product] = await db.select().from(productsTable).where(eq(productsTable.id, id));
  if (!product) {
    res.status(404).json({ message: "Mahsulot topilmadi" });
    return;
  }

  // Find all order items referencing this product
  const affectedItems = await db.select().from(orderItemsTable).where(eq(orderItemsTable.productId, id));

  if (affectedItems.length > 0) {
    // Remove order items and recalculate each affected order's totals
    const affectedOrderIds = [...new Set(affectedItems.map(i => i.orderId))];

    await db.delete(orderItemsTable).where(eq(orderItemsTable.productId, id));

    for (const orderId of affectedOrderIds) {
      const remaining = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, orderId));
      const newSubtotal = remaining.reduce((sum, r) => sum + parseFloat(String(r.totalPrice)), 0);
      const [ord] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
      if (ord) {
        const discount = parseFloat(String(ord.discount)) || 0;
        const newTotal = Math.max(0, newSubtotal - discount);
        await db.update(ordersTable)
          .set({ subtotal: String(newSubtotal), total: String(newTotal) })
          .where(eq(ordersTable.id, orderId));
      }
    }
  }

  // Delete stock movements, inventory, then product
  await db.delete(stockMovementsTable).where(eq(stockMovementsTable.productId, id));
  await db.delete(inventoryTable).where(eq(inventoryTable.productId, id));
  await db.delete(productsTable).where(eq(productsTable.id, id));

  res.json({ success: true, message: "Mahsulot o'chirildi", affectedOrders: affectedItems.length > 0 ? [...new Set(affectedItems.map(i => i.orderId))].length : 0 });
});

export default router;
