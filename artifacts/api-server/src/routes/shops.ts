import { Router, type IRouter } from "express";
import { eq, count, sum, sql } from "drizzle-orm";
import { db, shopsTable, usersTable, ordersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import https from "https";
import http from "http";

const router: IRouter = Router();

async function getShopWithStats(shopId: number) {
  const [shop] = await db.select().from(shopsTable).where(eq(shopsTable.id, shopId));
  if (!shop) return null;

  const agent = shop.agentId ? await db.select().from(usersTable).where(eq(usersTable.id, shop.agentId)).then(r => r[0]) : null;
  const owner = shop.ownerId ? await db.select().from(usersTable).where(eq(usersTable.id, shop.ownerId)).then(r => r[0]) : null;

  const [stats] = await db.select({
    totalOrders: count(ordersTable.id),
    totalRevenue: sql<number>`COALESCE(SUM(${ordersTable.total}), 0)`,
  }).from(ordersTable).where(eq(ordersTable.shopId, shopId));

  return {
    ...shop,
    agentName: agent?.name || null,
    ownerName: owner?.name || null,
    totalOrders: Number(stats?.totalOrders || 0),
    totalRevenue: parseFloat(String(stats?.totalRevenue || 0)),
  };
}

function followRedirect(url: string, maxRedirects = 8): Promise<string> {
  return new Promise((resolve, reject) => {
    const get = url.startsWith("https") ? https.get : http.get;
    const req = get(url, { headers: { "User-Agent": "Mozilla/5.0" } }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        if (maxRedirects <= 0) return reject(new Error("Too many redirects"));
        const next = res.headers.location.startsWith("http") ? res.headers.location : new URL(res.headers.location, url).toString();
        resolve(followRedirect(next, maxRedirects - 1));
      } else {
        resolve(res.headers["x-final-url"] as string || url);
      }
    });
    req.on("error", reject);
    req.setTimeout(5000, () => { req.destroy(); reject(new Error("Timeout")); });
  });
}

router.get("/resolve-maps-url", requireAuth, async (req, res): Promise<void> => {
  const url = req.query.url as string;
  if (!url) { res.status(400).json({ message: "url required" }); return; }
  try {
    const resolved = await followRedirect(url);
    res.json({ resolved });
  } catch {
    res.status(400).json({ message: "Could not resolve URL" });
  }
});

router.get("/shops", requireAuth, async (req, res): Promise<void> => {
  const { agentId } = req.query as Record<string, string>;

  let shops;
  if (agentId) {
    shops = await db.select().from(shopsTable).where(eq(shopsTable.agentId, parseInt(agentId, 10)));
  } else {
    shops = await db.select().from(shopsTable).orderBy(shopsTable.name);
  }

  const result = await Promise.all(shops.map(async shop => {
    const agent = shop.agentId ? await db.select().from(usersTable).where(eq(usersTable.id, shop.agentId)).then(r => r[0]) : null;
    const owner = shop.ownerId ? await db.select().from(usersTable).where(eq(usersTable.id, shop.ownerId)).then(r => r[0]) : null;
    const [stats] = await db.select({
      totalOrders: count(ordersTable.id),
      totalRevenue: sql<number>`COALESCE(SUM(${ordersTable.total}), 0)`,
    }).from(ordersTable).where(eq(ordersTable.shopId, shop.id));

    return {
      ...shop,
      agentName: agent?.name || null,
      ownerName: owner?.name || null,
      totalOrders: Number(stats?.totalOrders || 0),
      totalRevenue: parseFloat(String(stats?.totalRevenue || 0)),
    };
  }));

  res.json(result);
});

router.post("/shops", requireRole("admin"), async (req, res): Promise<void> => {
  const { name, address, phone, email, agentId, ownerId, isActive, latitude, longitude } = req.body;

  if (!name || !address) {
    res.status(400).json({ message: "Name and address are required" });
    return;
  }

  const [shop] = await db.insert(shopsTable)
    .values({ name, address, phone, email, agentId: agentId ?? null, ownerId: ownerId ?? null, isActive: isActive ?? true, latitude: latitude ?? null, longitude: longitude ?? null })
    .returning();

  res.status(201).json({ ...shop, agentName: null, ownerName: null, totalOrders: 0, totalRevenue: 0 });
});

router.get("/shops/:id", requireAuth, async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const shop = await getShopWithStats(id);
  if (!shop) {
    res.status(404).json({ message: "Shop not found" });
    return;
  }

  res.json(shop);
});

router.put("/shops/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  const { name, address, phone, email, agentId, ownerId, isActive, latitude, longitude } = req.body;

  await db.update(shopsTable)
    .set({ name, address, phone, email, agentId: agentId ?? null, ownerId: ownerId ?? null, isActive, latitude: latitude ?? null, longitude: longitude ?? null })
    .where(eq(shopsTable.id, id));

  const shop = await getShopWithStats(id);
  if (!shop) {
    res.status(404).json({ message: "Shop not found" });
    return;
  }

  res.json(shop);
});

router.delete("/shops/:id", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);

  // Unlink any users attached to this shop
  await db.update(usersTable).set({ shopId: null }).where(eq(usersTable.shopId, id));

  await db.delete(shopsTable).where(eq(shopsTable.id, id));
  res.json({ success: true, message: "Do'kon o'chirildi" });
});

router.post("/shops/:id/assign-agent", requireRole("admin"), async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = parseInt(raw, 10);
  const { agentId } = req.body;

  await db.update(shopsTable).set({ agentId }).where(eq(shopsTable.id, id));

  const shop = await getShopWithStats(id);
  if (!shop) {
    res.status(404).json({ message: "Shop not found" });
    return;
  }

  res.json(shop);
});

export default router;
