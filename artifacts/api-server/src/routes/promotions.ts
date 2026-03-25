import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, promotionsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/promotions", requireAuth, async (req, res): Promise<void> => {
  const { active } = req.query as Record<string, string>;

  let promotions = await db.select().from(promotionsTable).orderBy(promotionsTable.createdAt);

  if (active === "true") {
    promotions = promotions.filter(p => p.isActive);
  }

  res.json(promotions.map(p => ({
    ...p,
    discountValue: parseFloat(String(p.discountValue)),
    minOrderAmount: p.minOrderAmount ? parseFloat(String(p.minOrderAmount)) : null,
  })));
});

router.post("/promotions", requireRole("admin"), async (req, res): Promise<void> => {
  const { title, description, code, discountType, discountValue, minOrderAmount, targetRole, isActive, startDate, endDate } = req.body;

  if (!title || !discountType || discountValue === undefined) {
    res.status(400).json({ message: "Missing required fields" });
    return;
  }

  const [promo] = await db.insert(promotionsTable).values({
    title, description, code, discountType, discountValue: String(discountValue),
    minOrderAmount: minOrderAmount ? String(minOrderAmount) : null,
    targetRole, isActive: isActive ?? true,
    startDate: startDate ? new Date(startDate) : null,
    endDate: endDate ? new Date(endDate) : null,
  }).returning();

  res.status(201).json({
    ...promo,
    discountValue: parseFloat(String(promo.discountValue)),
    minOrderAmount: promo.minOrderAmount ? parseFloat(String(promo.minOrderAmount)) : null,
  });
});

router.put("/promotions/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const { title, description, code, discountType, discountValue, minOrderAmount, targetRole, isActive, startDate, endDate } = req.body;

  const [promo] = await db.update(promotionsTable)
    .set({
      title, description, code, discountType, discountValue: String(discountValue),
      minOrderAmount: minOrderAmount ? String(minOrderAmount) : null,
      targetRole, isActive,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
    })
    .where(eq(promotionsTable.id, id))
    .returning();

  if (!promo) {
    res.status(404).json({ message: "Promotion not found" });
    return;
  }

  res.json({
    ...promo,
    discountValue: parseFloat(String(promo.discountValue)),
    minOrderAmount: promo.minOrderAmount ? parseFloat(String(promo.minOrderAmount)) : null,
  });
});

router.delete("/promotions/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  await db.delete(promotionsTable).where(eq(promotionsTable.id, id));
  res.json({ success: true, message: "Promotion deleted" });
});

export default router;
