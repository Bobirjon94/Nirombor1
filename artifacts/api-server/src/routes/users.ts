import { Router, type IRouter } from "express";
import { eq, and, count, sql } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/users", requireAuth, async (req, res): Promise<void> => {
  const { role, page = "1", limit = "50" } = req.query as Record<string, string>;
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const offset = (pageNum - 1) * limitNum;

  let query = db.select({
    id: usersTable.id,
    username: usersTable.username,
    name: usersTable.name,
    email: usersTable.email,
    role: usersTable.role,
    phone: usersTable.phone,
    isActive: usersTable.isActive,
    shopId: usersTable.shopId,
    createdAt: usersTable.createdAt,
  }).from(usersTable);

  if (role) {
    const users = await db.select({
      id: usersTable.id,
      username: usersTable.username,
      name: usersTable.name,
      email: usersTable.email,
      role: usersTable.role,
      phone: usersTable.phone,
      isActive: usersTable.isActive,
      shopId: usersTable.shopId,
      createdAt: usersTable.createdAt,
    }).from(usersTable)
      .where(eq(usersTable.role, role as "admin" | "shop" | "agent" | "delivery"))
      .limit(limitNum).offset(offset);

    const [total] = await db.select({ count: count() }).from(usersTable)
      .where(eq(usersTable.role, role as "admin" | "shop" | "agent" | "delivery"));

    res.json({ users, total: Number(total.count), page: pageNum, limit: limitNum });
    return;
  }

  const users = await query.limit(limitNum).offset(offset);
  const [total] = await db.select({ count: count() }).from(usersTable);

  res.json({ users, total: Number(total.count), page: pageNum, limit: limitNum });
});

router.post("/users", requireRole("admin"), async (req, res): Promise<void> => {
  const { username, password, name, email, role, phone, shopId } = req.body;

  if (!username || !password || !name || !email || !role) {
    res.status(400).json({ message: "Missing required fields" });
    return;
  }

  const [user] = await db.insert(usersTable).values({
    username, password, name, email, role, phone, shopId: shopId ?? null,
  }).returning({
    id: usersTable.id,
    username: usersTable.username,
    name: usersTable.name,
    email: usersTable.email,
    role: usersTable.role,
    phone: usersTable.phone,
    isActive: usersTable.isActive,
    shopId: usersTable.shopId,
    createdAt: usersTable.createdAt,
  });

  res.status(201).json({ ...user, shopId: user.shopId ?? null });
});

router.get("/users/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [user] = await db.select({
    id: usersTable.id,
    username: usersTable.username,
    name: usersTable.name,
    email: usersTable.email,
    role: usersTable.role,
    phone: usersTable.phone,
    isActive: usersTable.isActive,
    shopId: usersTable.shopId,
    createdAt: usersTable.createdAt,
  }).from(usersTable).where(eq(usersTable.id, id));

  if (!user) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  res.json({ ...user, shopId: user.shopId ?? null });
});

router.put("/users/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const { name, email, phone, isActive, shopId } = req.body;

  const [user] = await db.update(usersTable)
    .set({ name, email, phone, isActive, shopId: shopId ?? null })
    .where(eq(usersTable.id, id))
    .returning({
      id: usersTable.id,
      username: usersTable.username,
      name: usersTable.name,
      email: usersTable.email,
      role: usersTable.role,
      phone: usersTable.phone,
      isActive: usersTable.isActive,
      shopId: usersTable.shopId,
      createdAt: usersTable.createdAt,
    });

  if (!user) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  res.json({ ...user, shopId: user.shopId ?? null });
});

router.delete("/users/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  await db.delete(usersTable).where(eq(usersTable.id, id));
  res.json({ success: true, message: "User deleted" });
});

export default router;
