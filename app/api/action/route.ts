import { env } from "cloudflare:workers";
import { requireStaff } from "@/lib/access-auth";
import { auditStatement } from "@/lib/audit-log.mjs";
import { rejectWriteRequest } from "@/lib/write-request.mjs";

type EditLine = { number: number; quantity: number; expectedQuantity: number };
type Payload = { type?: string; number?: number; quantity?: number; date?: string; lines?: { number: number; quantity: number }[]; editLines?: EditLine[]; id?: string; balances?: { cardWork?: number; candyReady?: number; candyWork?: number; stock?: number } };
const bad = (message: string) => Response.json({ error: message }, { status: 400 });
const validQty = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0 && Number(value) <= 1000000;
const validNumber = (value: unknown) => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 24;
const validBalance = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= 1000000;

export async function POST(request: Request) {
  try {
    const initialAuth = await requireStaff("viewer");
    if (initialAuth.response) return initialAuth.response;
    const rejected = rejectWriteRequest(request);
    if (rejected) return rejected;
    const body = (await request.json()) as Payload | null;
    if (!body || typeof body !== "object" || Array.isArray(body)) return bad("操作の形式が正しくありません。");
    const adminActions = new Set(["add-variant", "deliver-past", "correct-delivery", "correct-past-delivery", "correct-balances"]);
    const auth = await requireStaff(adminActions.has(body.type ?? "") ? "admin" : "editor");
    if (auth.response) return auth.response;
    const db = env.DB;
    if (!db) throw new Error("DB unavailable");
    const success = async (action: string, target: string) => {
      await auditStatement(db, auth.staff!.sub, action, target).run();
      return Response.json({ ok: true });
    };
    if (body.type === "add-variant") {
      if (!validNumber(body.number)) return bad("番号は１〜24で指定してください。");
      const exists = await db.prepare("SELECT number FROM variants WHERE number = ?").bind(body.number).first();
      if (exists) return bad("この番号は既に登録されています。");
      await db.batch([
        db.prepare("INSERT INTO variants (number, created_at) VALUES (?, ?)").bind(body.number, new Date().toISOString()),
        db.prepare("INSERT INTO balances (number) VALUES (?)").bind(body.number),
      ]);
      return success('packing.add-variant', `variant:${body.number}`);
    }
    if (body.type === "deliver" || body.type === "deliver-past") {
      const { lines, date, id } = body;
      if (!Array.isArray(lines) || !lines.length || !lines.every(line => validNumber(line.number) && validQty(line.quantity))) return bad("納品する番号と数量を指定してください。");
      if (new Set(lines.map(line => line.number)).size !== lines.length) return bad("同じ番号を重複して指定できません。");
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) return bad("納品日が正しくありません。");
      if (typeof id !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(id)) return bad("納品IDが正しくありません。");
      const nine = lines.find(line => line.number === 9)?.quantity ?? 0;
      const thirteen = lines.find(line => line.number === 13)?.quantity ?? 0;
      if (nine !== thirteen) return bad("納品数量を確認してください。");
      const tokyoToday = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const historical = body.type === "deliver-past";
      if (historical ? date >= tokyoToday : date !== tokyoToday) return bad(historical ? "過去の日付を選択してください。" : "本日の日付を選択してください。");
      if (historical && [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay())) return bad("過去の納品は月曜日から金曜日の日付を選択してください。");
      const values = lines.map(() => "(?, ?)").join(", ");
      const params = lines.flatMap(line => [line.number, line.quantity]);
      const statements = [
        historical
          ? db.prepare("INSERT OR IGNORE INTO deliveries (id, delivery_date, created_at, is_historical) VALUES (?, ?, ?, 1)").bind(id, date, new Date().toISOString())
          : db.prepare(`INSERT OR IGNORE INTO deliveries (id, delivery_date, created_at)
          SELECT ?, ?, ? WHERE NOT EXISTS (
            SELECT 1 FROM (VALUES ${values}) AS req
            LEFT JOIN balances b ON b.number = req.column1
            WHERE COALESCE(b.stock, 0) < req.column2
          )`).bind(id, date, new Date().toISOString(), ...params),
        ...lines.flatMap(line => [
          ...(historical ? [] : [db.prepare("UPDATE balances SET stock = stock - ? WHERE number = ? AND EXISTS (SELECT 1 FROM deliveries WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM delivery_lines WHERE delivery_id = ? AND number = ?)").bind(line.quantity, line.number, id, id, line.number)]),
          db.prepare("INSERT INTO delivery_lines (delivery_id, number, quantity) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM deliveries WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM delivery_lines WHERE delivery_id = ? AND number = ?)").bind(id, line.number, line.quantity, id, id, line.number),
        ]),
      ];
      const result = await db.batch(statements);
      if (!result[0].meta.changes) {
        const existing = await db.prepare("SELECT id FROM deliveries WHERE id = ?").bind(id).first();
        if (!existing) return bad(historical ? "納品を記録できませんでした。番号を確認してください。" : "ストックが不足しています。数量を確認してください。");
      }
      if (!result[0].meta.changes) return Response.json({ ok: true });
      return success(`packing.${body.type}`, `delivery:${id}`);
    }
    if (body.type === "correct-delivery" || body.type === "correct-past-delivery") {
      const { id, editLines } = body;
      if (typeof id !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(id)) return bad("納品記録を確認できませんでした。");
      if (!Array.isArray(editLines) || !editLines.length || !editLines.every(line => validNumber(line.number) && validBalance(line.quantity) && validBalance(line.expectedQuantity))) return bad("修正する数量は０以上の整数で入力してください。");
      if (new Set(editLines.map(line => line.number)).size !== editLines.length) return bad("同じ番号を重複して指定できません。");
      const nine = editLines.find(line => line.number === 9)?.quantity ?? 0;
      const thirteen = editLines.find(line => line.number === 13)?.quantity ?? 0;
      if (nine !== thirteen) return bad("納品数量を確認してください。");
      const tokyoToday = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const delivery = await db.prepare("SELECT delivery_date AS date, is_historical AS isHistorical FROM deliveries WHERE id = ?").bind(id).first<{ date: string; isHistorical: number }>();
      if (!delivery) return bad("納品記録が見つかりません。再読み込みしてください。");
      const historical = body.type === "correct-past-delivery";
      if (historical ? !delivery.isHistorical || delivery.date >= tokyoToday : !!delivery.isHistorical || delivery.date > tokyoToday) return bad("この納品記録は修正できません。");
      const existing = await db.prepare("SELECT l.number, l.quantity, b.stock FROM delivery_lines l JOIN balances b ON b.number = l.number WHERE l.delivery_id = ? ORDER BY l.number").bind(id).all<{ number: number; quantity: number; stock: number }>();
      if (existing.results.length !== editLines.length || editLines.some(line => !existing.results.some(row => row.number === line.number))) return bad("記録が更新されています。再読み込みしてください。");
      if (editLines.every(line => existing.results.some(row => row.number === line.number && row.quantity === line.quantity))) return Response.json({ ok: true });
      if (editLines.some(line => {
        const row = existing.results.find(item => item.number === line.number)!;
        return row.quantity !== line.expectedQuantity;
      })) return Response.json({ error: "記録が更新されています。再読み込みしてください。" }, { status: 409 });
      if (!historical && editLines.some(line => {
        const row = existing.results.find(item => item.number === line.number)!;
        return row.stock + row.quantity < line.quantity;
      })) return bad("ストックが不足しています。数量を確認してください。");
      const values = editLines.map(() => "(?, ?, ?)").join(", ");
      const guard = db.prepare(`INSERT INTO deliveries (id, delivery_date, created_at)
        SELECT d.id, d.delivery_date, d.created_at FROM deliveries d
        WHERE d.id = ? AND (
          d.delivery_date ${historical ? ">=" : ">"} ? OR d.is_historical <> ?
          OR (SELECT COUNT(*) FROM delivery_lines WHERE delivery_id = d.id) <> ?
          OR EXISTS (
            SELECT 1 FROM (VALUES ${values}) AS requested
            LEFT JOIN delivery_lines l ON l.delivery_id = d.id AND l.number = requested.column1
            LEFT JOIN balances b ON b.number = requested.column1
            WHERE l.quantity IS NULL OR l.quantity <> requested.column2
              ${historical ? "" : "OR COALESCE(b.stock, 0) + requested.column2 < requested.column3"}
          )
        )`).bind(id, tokyoToday, historical ? 1 : 0, editLines.length, ...editLines.flatMap(line => [line.number, line.expectedQuantity, line.quantity]));
      try {
        await db.batch([
          guard,
          ...editLines.flatMap(line => [
            ...(historical ? [] : [db.prepare("UPDATE balances SET stock = stock + ? - ? WHERE number = ?").bind(line.expectedQuantity, line.quantity, line.number)]),
            db.prepare("UPDATE delivery_lines SET quantity = ? WHERE delivery_id = ? AND number = ?").bind(line.quantity, id, line.number),
          ]),
        ]);
      } catch (error) {
        console.error("delivery correction conflict", error);
        return Response.json({ error: "記録が更新されています。再読み込みしてから修正してください。" }, { status: 409 });
      }
      return success(`packing.${body.type}`, `delivery:${id}`);
    }
    if (!validNumber(body.number)) return bad("番号を選択してください。");
    const number = body.number;
    if (body.type === "correct-balances") {
      const balances = body.balances;
      if (!balances || ![balances.cardWork, balances.candyReady, balances.candyWork, balances.stock].every(validBalance)) return bad("修正する数量は０以上の整数で入力してください。");
      const result = await db.prepare("UPDATE balances SET card_work = ?, candy_ready = ?, candy_work = ?, stock = ? WHERE number = ?")
        .bind(balances.cardWork, balances.candyReady, balances.candyWork, balances.stock, number).run();
      if (!result.meta.changes) return bad("番号が見つかりません。最新の状態を確認してください。");
      return success('packing.correct-balances', `variant:${number}`);
    }
    let statement;
    if (body.type === "count-card") {
      if (!validQty(body.quantity)) return bad("数量は１以上で入力してください。");
      statement = db.prepare("UPDATE balances SET card_work = card_work + ? WHERE number = ?").bind(body.quantity, number);
    } else if (body.type === "confirm-card") {
      statement = db.prepare("UPDATE balances SET candy_ready = candy_ready + card_work, card_work = 0 WHERE number = ? AND card_work > 0").bind(number);
    } else if (body.type === "count-candy") {
      if (!validQty(body.quantity)) return bad("数量は１以上で入力してください。");
      statement = db.prepare("UPDATE balances SET candy_ready = candy_ready - ?, candy_work = candy_work + ? WHERE number = ? AND candy_ready >= ?").bind(body.quantity, body.quantity, number, body.quantity);
    } else if (body.type === "confirm-candy") {
      statement = db.prepare("UPDATE balances SET stock = stock + candy_work, candy_work = 0 WHERE number = ? AND candy_work > 0").bind(number);
    } else return bad("操作を確認できませんでした。");
    const result = await statement.run();
    if (!result.meta.changes) return bad("数量がありません。最新の状態を確認してください。");
    return success(`packing.${body.type}`, `variant:${number}`);
  } catch (error) {
    console.error("action failed", error);
    return Response.json({ error: "保存できませんでした。内容を保ったまま、もう一度お試しください。" }, { status: 500 });
  }
}
