import { count, eq } from "drizzle-orm";
import { db, usersTable, shopsTable } from "@workspace/db";
import { logger } from "./logger";

export async function seedIfEmpty() {
  const [{ c }] = await db.select({ c: count() }).from(usersTable);
  if (Number(c) > 0) return;

  logger.info("Database is empty — seeding default users and shops...");

  const [shop1] = await db.insert(shopsTable).values({
    name: "Chilonzor Do'koni",
    address: "Chilonzor tumani, Toshkent",
    phone: "+998901234567",
    email: "chilonzor@nirbuyurtma.com",
    latitude: 41.2994,
    longitude: 69.2401,
    isActive: true,
  }).returning();

  await db.insert(shopsTable).values([
    {
      name: "Yunusobod Do'koni",
      address: "Yunusobod tumani, Toshkent",
      phone: "+998901234568",
      email: "yunusobod@nirbuyurtma.com",
      latitude: 41.3499,
      longitude: 69.2840,
      isActive: true,
    },
    {
      name: "Mirzo Ulug'bek Do'koni",
      address: "Mirzo Ulug'bek tumani, Toshkent",
      phone: "+998901234569",
      email: "mirzo@nirbuyurtma.com",
      latitude: 41.3190,
      longitude: 69.3360,
      isActive: true,
    },
    {
      name: "Sergeli Do'koni",
      address: "Sergeli tumani, Toshkent",
      phone: "+998901234570",
      email: "sergeli@nirbuyurtma.com",
      latitude: 41.2324,
      longitude: 69.2418,
      isActive: true,
    },
  ]);

  await db.insert(usersTable).values([
    {
      username: "admin",
      password: "admin123",
      name: "Administrator",
      email: "admin@nirbuyurtma.com",
      role: "admin",
      isActive: true,
    },
    {
      username: "agent1",
      password: "agent123",
      name: "Agent 1",
      email: "agent1@nirbuyurtma.com",
      role: "agent",
      isActive: true,
    },
    {
      username: "driver1",
      password: "driver123",
      name: "Haydovchi 1",
      email: "driver1@nirbuyurtma.com",
      role: "delivery",
      isActive: true,
    },
    {
      username: "shop1",
      password: "shop123",
      name: "Do'kon 1",
      email: "shop1@nirbuyurtma.com",
      role: "shop",
      shopId: shop1.id,
      isActive: true,
    },
  ]);

  logger.info("Seeding complete — admin/agent1/driver1/shop1 users created");
}
