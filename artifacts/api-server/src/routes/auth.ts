import { Router, type IRouter, type Request } from "express";
import { eq } from "drizzle-orm";
import jwt from "jsonwebtoken";
import { db, usersTable } from "@workspace/db";

const router: IRouter = Router();

export const JWT_SECRET = process.env.JWT_SECRET || "distri-hub-jwt-secret-2024";

export function signToken(userId: number, role: string): string {
  return jwt.sign({ userId, role }, JWT_SECRET, { expiresIn: "7d" });
}

export function verifyToken(token: string): { userId: number; role: string } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { userId: number; role: string };
  } catch {
    return null;
  }
}

export function extractToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) return auth.slice(7);
  return null;
}

router.post("/auth/login", async (req, res): Promise<void> => {
  const { username, password } = req.body;

  if (!username || !password) {
    res.status(400).json({ message: "Username and password are required" });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.username, username));

  if (!user || user.password !== password || !user.isActive) {
    res.status(401).json({ message: "Invalid credentials" });
    return;
  }

  const token = signToken(user.id, user.role);

  const { password: _pwd, ...safeUser } = user;
  res.json({
    user: { ...safeUser, shopId: user.shopId ?? null },
    token,
    message: "Login successful",
  });
});

router.post("/auth/logout", (_req, res): void => {
  res.json({ success: true, message: "Logged out" });
});

router.get("/auth/me", async (req, res): Promise<void> => {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ message: "Invalid or expired token" });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, payload.userId));

  if (!user) {
    res.status(401).json({ message: "User not found" });
    return;
  }

  const { password: _pwd, ...safeUser } = user;
  res.json({ ...safeUser, shopId: user.shopId ?? null });
});

export default router;
