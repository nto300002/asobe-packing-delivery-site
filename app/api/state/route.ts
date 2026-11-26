import { env } from "cloudflare:workers";
import { requireStaff } from "@/lib/access-auth";

export async function GET() {
  try {
    const auth = await requireStaff("viewer");
    if (auth.response) return auth.response;
    const db = env.DB;
    if (!db) throw new Error("保存先に接続できません。");
    const count = await db.prepare("SELECT COUNT(*) AS count FROM variants").first<{ count: number }>();
    if (!count?.count) {
      await db.batch([
        db.prepare("INSERT OR IGNORE INTO variants (number, created_at) VALUES (9, ?)").bind(new Date().toISOString()),
        db.prepare("INSERT OR IGNORE INTO variants (number, created_at) VALUES (13, ?)").bind(new Date().toISOString()),
        db.prepare("INSERT OR IGNORE INTO balances (number) VALUES (9)"),
        db.prepare("INSERT OR IGNORE INTO balances (number) VALUES (13)"),
      ]);
    }
    const [variantResult, deliveryResult] = await Promise.all([
      db.prepare("SELECT v.number, b.card_work AS cardWork, b.candy_ready AS candyReady, b.candy_work AS candyWork, b.stock FROM variants v JOIN balances b ON b.number = v.number ORDER BY v.number").all(),
      db.prepare("SELECT d.id, d.delivery_date AS date, d.created_at AS createdAt, d.is_historical AS isHistorical, l.number, l.quantity FROM deliveries d JOIN delivery_lines l ON l.delivery_id = d.id ORDER BY d.delivery_date DESC, d.created_at DESC, l.number").all(),
    ]);
    return Response.json({ variants: variantResult.results, deliveryLines: deliveryResult.results, role: auth.staff!.role }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("state load failed", error);
    return Response.json({ error: "保存データを読み込めませんでした。再読み込みしてください。" }, { status: 500 });
  }
}
