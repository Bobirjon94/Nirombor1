import { Router, type IRouter } from "express";
import { eq, and, like, count, sql } from "drizzle-orm";
import { db, productsTable, brandsTable, inventoryTable } from "@workspace/db";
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
  const { name, sku, description, brandId, category, unitPrice, wholesalePrice, unit, imageUrl, isActive, minStockLevel, packSize } = req.body;

  if (!name || !sku || !brandId || !unitPrice || !wholesalePrice) {
    res.status(400).json({ message: "Missing required fields" });
    return;
  }

  const [product] = await db.insert(productsTable).values({
    name, sku, description, brandId, category, unitPrice: String(unitPrice), wholesalePrice: String(wholesalePrice),
    unit: unit || "piece", imageUrl, isActive: isActive ?? true, minStockLevel: minStockLevel ?? 10,
    packSize: packSize ?? 1,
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

  const { name, sku, description, brandId, category, unitPrice, wholesalePrice, unit, imageUrl, isActive, minStockLevel, packSize } = req.body;

  const [product] = await db.update(productsTable)
    .set({ name, sku, description, brandId, category, unitPrice: String(unitPrice), wholesalePrice: String(wholesalePrice), unit, imageUrl, isActive, minStockLevel, packSize })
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

  await db.delete(productsTable).where(eq(productsTable.id, id));
  res.json({ success: true, message: "Product deleted" });
});

export default router;
