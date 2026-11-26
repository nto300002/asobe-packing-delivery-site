import { adminApiResponse } from '@/lib/admin-api-error.mjs';
import { env } from 'cloudflare:workers';
import { requireStaff } from '@/lib/access-auth';

async function GETHandler() {
  const auth = await requireStaff('admin');
  if (auth.response) return auth.response;
  const db = env.DB;
  if (!db) return Response.json({ error: '保存先を利用できません' }, { status: 503 });
  const rows = await db.prepare(`SELECT id, actor_sub AS actorSub, occurred_at AS occurredAt,
    action, target FROM audit_logs ORDER BY id DESC LIMIT 200`).all();
  return Response.json({ entries: rows.results }, { headers: { 'Cache-Control': 'no-store' } });
}

export const GET = (...args: Parameters<typeof GETHandler>) => adminApiResponse(() => GETHandler(...args));
