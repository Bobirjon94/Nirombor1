import { Router, type IRouter } from "express";
import { eq, and, count, ne } from "drizzle-orm";
import { db, usersTable, shopsTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

// Helper: select fields with shopName join
const userSelect = {
  id: usersTable.id,
  username: usersTable.username,
  name: usersTable.name,
  email: usersTable.email,
  role: usersTable.role,
  phone: usersTable.phone,
  telegramChatId: usersTable.telegramChatId,
  isActive: usersTable.isActive,
  shopId: usersTable.shopId,
  shopName: shopsTable.name,
  createdAt: usersTable.createdAt,
};

router.get("/users", requireAuth, async (req, res): Promise<void> => {
  const { role, page = "1", limit = "50" } = req.query as Record<string, string>;
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const offset = (pageNum - 1) * limitNum;

  const baseQuery = db
    .select(userSelect)
    .from(usersTable)
    .leftJoin(shopsTable, eq(usersTable.shopId, shopsTable.id));

  let users;
  let total;

  if (role) {
    users = await db
      .select(userSelect)
      .from(usersTable)
      .leftJoin(shopsTable, eq(usersTable.shopId, shopsTable.id))
      .where(eq(usersTable.role, role as "admin" | "shop" | "agent" | "delivery"))
      .limit(limitNum).offset(offset);

    const [t] = await db.select({ count: count() }).from(usersTable)
      .where(eq(usersTable.role, role as "admin" | "shop" | "agent" | "delivery"));
    total = Number(t.count);
  } else {
    users = await baseQuery.limit(limitNum).offset(offset);
    const [t] = await db.select({ count: count() }).from(usersTable);
    total = Number(t.count);
  }

  res.json({ users, total, page: pageNum, limit: limitNum });
});

router.post("/users", requireRole("admin"), async (req, res): Promise<void> => {
  const { username, password, name, email, role, phone, shopId, telegramChatId } = req.body;

  if (!username || !password || !name || !role) {
    res.status(400).json({ message: "Majburiy maydonlar to'ldirilmagan (username, password, name, role)" });
    return;
  }

  // Enforce 1 user per shop
  if (role === "shop" && shopId) {
    const [existing] = await db.select({ id: usersTable.id })
      .from(usersTable)
      .where(and(eq(usersTable.shopId, parseInt(shopId)), eq(usersTable.role, "shop")));
    if (existing) {
      res.status(409).json({ message: "Bu do'konga allaqachon foydalanuvchi biriktirilgan. Har bir do'kon uchun faqat 1 ta login ruxsat etiladi." });
      return;
    }
  }

  const [user] = await db.insert(usersTable).values({
    username, password, name, email, role, phone,
    telegramChatId: telegramChatId || null,
    shopId: shopId ? parseInt(shopId) : null,
  }).returning(userSelect);

  res.status(201).json({ ...user, shopName: null });
});

router.get("/users/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const [user] = await db
    .select(userSelect)
    .from(usersTable)
    .leftJoin(shopsTable, eq(usersTable.shopId, shopsTable.id))
    .where(eq(usersTable.id, id));

  if (!user) {
    res.status(404).json({ message: "Foydalanuvchi topilmadi" });
    return;
  }

  res.json(user);
});

router.put("/users/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const { name, email, phone, isActive, shopId, password, telegramChatId } = req.body;

  // Enforce 1 user per shop (excluding this user)
  if (shopId) {
    const [existing] = await db.select({ id: usersTable.id })
      .from(usersTable)
      .where(and(
        eq(usersTable.shopId, parseInt(shopId)),
        eq(usersTable.role, "shop"),
        ne(usersTable.id, id),
      ));
    if (existing) {
      res.status(409).json({ message: "Bu do'konga allaqachon foydalanuvchi biriktirilgan. Har bir do'kon uchun faqat 1 ta login ruxsat etiladi." });
      return;
    }
  }

  const updateFields: Record<string, any> = {
    name, email, phone, isActive,
    shopId: shopId ? parseInt(shopId) : null,
    telegramChatId: telegramChatId !== undefined ? (telegramChatId || null) : undefined,
  };
  if (updateFields.telegramChatId === undefined) delete updateFields.telegramChatId;
  if (password && password.trim().length > 0) {
    updateFields.password = password.trim();
  }

  const [user] = await db.update(usersTable)
    .set(updateFields)
    .where(eq(usersTable.id, id))
    .returning(userSelect);

  if (!user) {
    res.status(404).json({ message: "Foydalanuvchi topilmadi" });
    return;
  }

  const [withShop] = await db
    .select(userSelect)
    .from(usersTable)
    .leftJoin(shopsTable, eq(usersTable.shopId, shopsTable.id))
    .where(eq(usersTable.id, id));

  res.json(withShop);
});

router.delete("/users/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  await db.delete(usersTable).where(eq(usersTable.id, id));
  res.json({ success: true, message: "Foydalanuvchi o'chirildi" });
});

export default router;
