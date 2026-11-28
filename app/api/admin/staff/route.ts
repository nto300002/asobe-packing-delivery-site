import { env } from "cloudflare:workers";
import { requireStaff } from "@/lib/access-auth";
import { auditStatement } from "@/lib/audit-log.mjs";
import { rejectWriteRequest } from "@/lib/write-request.mjs";
import { adminApiResponse, parseAdminInput } from "@/lib/admin-api-error.mjs";

async function GETHandler() {
  const auth = await requireStaff("admin");
  if (auth.response) return auth.response;
  const db = env.DB;
  if (!db) throw new Error("D1 binding DB unavailable");
  const result = await db.prepare(`SELECT c.access_sub AS accessSub, c.email,
    COALESCE(s.role, 'pending') AS role, COALESCE(s.active, 0) AS active,
    c.last_seen_at AS lastSeenAt FROM staff_candidates c
    LEFT JOIN staff_accounts s ON s.access_sub = c.access_sub ORDER BY c.last_seen_at DESC`).all();
  return Response.json({ accounts: result.results }, { headers: { "Cache-Control": "no-store" } });
}

async function PATCHHandler(request: Request) {
  const auth = await requireStaff("admin");
  if (auth.response) return auth.response;
  const rejected = rejectWriteRequest(request);
  if (rejected) return rejected;
  const db = env.DB;
  if (!db) throw new Error("D1 binding DB unavailable");
  const input = await parseAdminInput(request) as { accessSub?: unknown; role?: unknown; active?: unknown } | Response;
  if (input instanceof Response) return input;
  if (typeof input.accessSub !== "string" || !input.accessSub ||
    !["viewer", "editor", "admin"].includes(String(input.role)) || typeof input.active !== "boolean") {
    return Response.json({ error: "職員設定が正しくありません" }, { status: 400 });
  }
  if (input.accessSub === auth.staff!.sub && (!input.active || input.role !== "admin")) {
    return Response.json({ error: "自分の管理者権限はこの画面で解除できません" }, { status: 400 });
  }
  const candidate = await db.prepare("SELECT email FROM staff_candidates WHERE access_sub = ?")
    .bind(input.accessSub).first<{ email: string }>();
  if (!candidate) return Response.json({ error: "アカウントが見つかりません" }, { status: 404 });
  const statements = [
    db.prepare(`INSERT INTO staff_accounts (access_sub, email, role, active, updated_at)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT(access_sub) DO UPDATE SET
      email = excluded.email, role = excluded.role, active = excluded.active, updated_at = excluded.updated_at`)
      .bind(input.accessSub, candidate.email, input.role, input.active ? 1 : 0, new Date().toISOString()),
    auditStatement(db, auth.staff!.sub, 'packing.staff.update', `account:${input.accessSub}:${input.role}:${input.active ? 'active' : 'inactive'}`),
  ];
  if (!input.active) {
    statements.push(db.prepare("DELETE FROM app_sessions WHERE user_id = ?").bind(input.accessSub));
  }
  await db.batch(statements);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = (...args: Parameters<typeof GETHandler>) => adminApiResponse(() => GETHandler(...args));
export const PATCH = (...args: Parameters<typeof PATCHHandler>) => adminApiResponse(() => PATCHHandler(...args));
