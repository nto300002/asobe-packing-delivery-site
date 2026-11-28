"use client";

import { useEffect, useState } from "react";

type Account = { accessSub: string; email: string; role: string; active: number };
type Audit = { id: number; actorSub: string; occurredAt: string; action: string; target: string };

async function api<T = Record<string, unknown>>(options?: RequestInit): Promise<T> {
  const response = await fetch("/api/admin/staff", { cache: "no-store", ...options });
  const result = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? "操作できませんでした");
  return result;
}

export default function StaffPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [message, setMessage] = useState("");

  async function reload() {
    const [staff, log] = await Promise.all([
      api<{ accounts: Account[] }>(),
      fetch('/api/admin/audit', { cache: 'no-store' }).then(async response => {
        const result = await response.json() as { entries?: Audit[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? '操作記録を読み込めませんでした');
        return result;
      }),
    ]);
    setAccounts(staff.accounts);
    setAudit(log.entries ?? []);
  }
  useEffect(() => { reload().catch(error => setMessage(error.message)); }, []);

  function change(subject: string, patch: Partial<Account>) {
    setAccounts(previous => previous.map(item => item.accessSub === subject ? { ...item, ...patch } : item));
  }

  async function save(account: Account) {
    setMessage("");
    try {
      await api({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...account, active: !!account.active }) });
      await reload();
      setMessage("職員設定を保存しました。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存できませんでした"); }
  }

  return <main style={{ maxWidth: 850, margin: "3rem auto", padding: "1.5rem", fontFamily: "sans-serif" }}>
    <h1>職員アカウント管理</h1>
    <p>ChatGPT でサインインしたアカウントがこの一覧に現れます。ここで担当者の権限を設定してください。</p>
    {message && <p role="status">{message}</p>}
    {accounts.map(account => <section key={account.accessSub} style={{ border: "1px solid #bbb", margin: "1rem 0", padding: "1rem" }}>
      <strong>{account.email}</strong><small style={{ display: "block" }}>ID: {account.accessSub}</small>
      <label>役割 <select value={account.role} onChange={event => change(account.accessSub, { role: event.target.value })}>
        <option value="pending">未承認</option><option value="viewer">閲覧</option><option value="editor">編集</option><option value="admin">管理</option>
      </select></label>{" "}
      <label><input type="checkbox" checked={!!account.active} onChange={event => change(account.accessSub, { active: event.target.checked ? 1 : 0 })} /> 有効</label>{" "}
      <button type="button" disabled={account.role === "pending"} onClick={() => save(account)}>保存</button>
    </section>)}
    <h2>操作記録</h2>
    <div style={{ maxHeight: 350, overflow: 'auto' }}>
      {audit.map(entry => <div key={entry.id} style={{ padding: '0.5rem', borderBottom: '1px solid #ddd', overflowWrap: 'anywhere' }}>
        <time>{entry.occurredAt}</time>　{entry.actorSub}　{entry.action}　{entry.target}
      </div>)}
    </div>
    <p><a href="/">封入・納品管理に戻る</a></p>
  </main>;
}
