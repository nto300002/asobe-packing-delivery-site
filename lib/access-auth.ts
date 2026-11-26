import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { authorizePacking } from "@/lib/access-policy.mjs";

export type SiteIdentity = { sub: string; email: string };
type Role = "viewer" | "editor" | "admin";
export type Staff = SiteIdentity & { role: Role };

export async function getSiteIdentity(): Promise<SiteIdentity | null> {
  const user = await getChatGPTUser();
  return user ? { sub: user.userId, email: user.email } : null;
}

export async function requireStaff(minimum: Role): Promise<{ staff?: Staff; response?: Response }> {
  const identity = await getSiteIdentity();
  if (!identity) return { response: Response.json({ error: "ChatGPT アカウントでサインインしてください" }, { status: 401 }) };
  const db = env.DB;
  if (!db) throw new Error("D1 binding DB unavailable");
  await db.prepare(`INSERT INTO staff_candidates (access_sub, email, last_seen_at)
    VALUES (?, ?, ?) ON CONFLICT(access_sub) DO UPDATE SET
    email = excluded.email, last_seen_at = excluded.last_seen_at`)
    .bind(identity.sub, identity.email, new Date().toISOString()).run();
  const bootstrapEmail = (env as unknown as { ADMIN_OWNER_EMAIL?: string })
    .ADMIN_OWNER_EMAIL?.trim().toLowerCase();
  if (bootstrapEmail && identity.email.toLowerCase() === bootstrapEmail) {
    await db.prepare(`INSERT INTO staff_accounts (access_sub, email, role, active, updated_at)
      SELECT ?, ?, 'admin', 1, ? WHERE NOT EXISTS
      (SELECT 1 FROM staff_accounts WHERE role = 'admin')`)
      .bind(identity.sub, identity.email, new Date().toISOString()).run();
  }
  const row = await db.prepare("SELECT role, active FROM staff_accounts WHERE access_sub = ?")
    .bind(identity.sub).first<{ role: Role; active: number }>();
  const permission = authorizePacking(identity, row, minimum);
  if (permission.status !== 200) {
    return { response: Response.json({ error: "職員権限がありません" }, { status: 403 }) };
  }
  await db.prepare("UPDATE staff_accounts SET email = ?, updated_at = ? WHERE access_sub = ? AND email <> ?")
    .bind(identity.email, new Date().toISOString(), identity.sub, identity.email).run();
  return { staff: { ...identity, role: permission.role as Role } };
}
