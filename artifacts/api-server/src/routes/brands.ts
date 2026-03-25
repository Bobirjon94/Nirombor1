import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, brandsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/brands", requireAuth, async (_req, res): Promise<void> => {
  const brands = await db.select().from(brandsTable).orderBy(brandsTable.name);
  res.json(brands);
});

router.post("/brands", requireRole("admin"), async (req, res): Promise<void> => {
  const { name, description, logoUrl, isActive } = req.body;

  if (!name) {
    res.status(400).json({ message: "Name is required" });
    return;
  }

  const [brand] = await db.insert(brandsTable)
    .values({ name, description, logoUrl, isActive: isActive ?? true })
    .returning();

  res.status(201).json(brand);
});

router.put("/brands/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const { name, description, logoUrl, isActive } = req.body;

  const [brand] = await db.update(brandsTable)
    .set({ name, description, logoUrl, isActive })
    .where(eq(brandsTable.id, id))
    .returning();

  if (!brand) {
    res.status(404).json({ message: "Brand not found" });
    return;
  }

  res.json(brand);
});

router.delete("/brands/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  await db.delete(brandsTable).where(eq(brandsTable.id, id));
  res.json({ success: true, message: "Brand deleted" });
});

export default router;
