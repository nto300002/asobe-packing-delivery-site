import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { auditStatement } from '../lib/audit-log.mjs';

test('a shared-data change records the signed-in actor, action and target', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE audit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, actor_sub TEXT NOT NULL, occurred_at TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL)');
  const db = { prepare(sql) { return { bind(...values) { return { run: async () => sqlite.prepare(sql).run(...values) }; } }; } };
  await auditStatement(db, 'google-sub-1', 'packing.count-card', 'variant:9').run();
  const row = sqlite.prepare('SELECT actor_sub AS actorSub, action, target FROM audit_logs').get();
  assert.deepEqual({ ...row }, { actorSub: 'google-sub-1', action: 'packing.count-card', target: 'variant:9' });
});
