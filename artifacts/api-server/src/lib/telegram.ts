const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

export async function sendTelegramMessage(chatId: string, text: string): Promise<void> {
  if (!BOT_TOKEN) return;
  if (!chatId) return;
  try {
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
    });
  } catch {
    // Telegram errors should never crash the main flow
  }
}

export async function notifyDriver(chatId: string | null | undefined, opts: {
  orderNumber: string;
  shopName: string;
  shopAddress: string;
  itemCount: number;
}): Promise<void> {
  if (!chatId) return;
  const msg =
    `🚚 <b>Yangi yetkazib berish tayinlandi!</b>\n\n` +
    `📦 Buyurtma: <b>#${opts.orderNumber}</b>\n` +
    `🏪 Do'kon: <b>${opts.shopName}</b>\n` +
    `📍 Manzil: ${opts.shopAddress}\n` +
    `🛒 Mahsulotlar soni: <b>${opts.itemCount} ta</b>\n\n` +
    `DistriHub ilovasiga kiring va yo'nalishni boshlang.`;
  await sendTelegramMessage(chatId, msg);
}

export async function notifyWarehouse(chatId: string | null | undefined, opts: {
  orderNumber: string;
  shopName: string;
  itemCount: number;
  total: number;
}): Promise<void> {
  if (!chatId) return;
  const msg =
    `📋 <b>Yangi buyurtma tasdiqlandi!</b>\n\n` +
    `📦 Buyurtma: <b>#${opts.orderNumber}</b>\n` +
    `🏪 Do'kon: <b>${opts.shopName}</b>\n` +
    `🛒 Mahsulotlar: <b>${opts.itemCount} ta</b>\n` +
    `💰 Summa: <b>${opts.total.toLocaleString()} so'm</b>\n\n` +
    `Buyurtmani ombordan tayyorlang.`;
  await sendTelegramMessage(chatId, msg);
}

export async function notifyNewOrder(chatId: string | null | undefined, opts: {
  orderNumber: string;
  shopName: string;
  itemCount: number;
  total: number;
  notes?: string;
}): Promise<void> {
  if (!chatId) return;
  const msg =
    `🔔 <b>Yangi buyurtma keldi!</b>\n\n` +
    `📦 Buyurtma: <b>#${opts.orderNumber}</b>\n` +
    `🏪 Do'kon: <b>${opts.shopName}</b>\n` +
    `🛒 Mahsulotlar: <b>${opts.itemCount} ta</b>\n` +
    `💰 Summa: <b>${opts.total.toLocaleString()} so'm</b>` +
    (opts.notes ? `\n📝 Izoh: ${opts.notes}` : "") +
    `\n\nDistriHub admin paneliga kiring va tasdiqlang.`;
  await sendTelegramMessage(chatId, msg);
}
