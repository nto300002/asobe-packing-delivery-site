"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, CirclePlus, ClipboardList, PackageCheck, Plus, X } from "lucide-react";
import { networkError, readApiResponse } from "@/lib/client-api-error.mjs";

type Variant = { number: number; cardWork: number; candyReady: number; candyWork: number; stock: number };
type BalanceField = "cardWork" | "candyReady" | "candyWork" | "stock";
type DeliveryLine = { id: string; date: string; createdAt: string; isHistorical: number; number: number; quantity: number };
type State = { variants: Variant[]; deliveryLines: DeliveryLine[]; role: "viewer" | "editor" | "admin" };
const today = () => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
};
const jp = (date: string, options?: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00+09:00`).toLocaleDateString("ja-JP", options ?? { month: "long", day: "numeric", weekday: "long" });
const num = (n: number) => n.toLocaleString("ja-JP");
const shiftDate = (date: string, days: number) => { const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); };
const mondayOf = (date: string) => { const day = new Date(`${date}T00:00:00Z`).getUTCDay(); return shiftDate(date, -(day === 0 ? 6 : day - 1)); };
const lastPastWeekday = (date: string) => { let day = shiftDate(date, -1); while ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())) day = shiftDate(day, -1); return day; };

export default function PackingClient({ signOutPath }: { signOutPath: string }) {
  const [data, setData] = useState<State | null>(null);
  const [tab, setTab] = useState<"detail" | "calendar" | "history">("detail");
  const [selectedDate, setSelectedDate] = useState(today);
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [newNumber, setNewNumber] = useState("");
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [deliveryCounts, setDeliveryCounts] = useState<Record<number, string>>({});
  const [editingDelivery, setEditingDelivery] = useState<{ id: string; lines: DeliveryLine[] } | null>(null);
  const [deliveryEditCounts, setDeliveryEditCounts] = useState<Record<number, string>>({});
  const [confirmDeliveryEdit, setConfirmDeliveryEdit] = useState(false);
  const [historyDate, setHistoryDate] = useState(() => lastPastWeekday(today()));
  const [pastCounts, setPastCounts] = useState<Record<number, string>>({});
  const [pastConfirm, setPastConfirm] = useState(false);
  const [editingNumber, setEditingNumber] = useState<number | null>(null);
  const [editValues, setEditValues] = useState<Record<BalanceField, string>>({ cardWork: "0", candyReady: "0", candyWork: "0", stock: "0" });
  const currentDate = today();

  const reload = useCallback(async () => {
    const response = await fetch("/api/state", { cache: "no-store", signal: AbortSignal.timeout(20000) });
    const payload = await readApiResponse(response, "読み込み") as State;
    setData(payload);
  }, []);
  useEffect(() => { reload().catch(e => setError(networkError(e, "読み込み"))); }, [reload]);
  const action = async (body: object, success: string) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/action", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      await readApiResponse(response, "保存");
      await reload(); setNotice(success);
      return true;
    } catch (e) { setError(networkError(e, "保存")); return false; }
    finally { setBusy(false); }
  };
  const runCount = async (type: string, number: number, key: string) => {
    const quantity = Number(counts[key]);
    if (!Number.isSafeInteger(quantity) || quantity < 1) { setError("数量は１以上の整数で入力してください。"); return; }
    if (await action({ type, number, quantity }, "数量を保存しました。")) setCounts(prev => ({ ...prev, [key]: "" }));
  };
  const startCorrection = (variant: Variant) => {
    setError("");
    setEditValues({ cardWork: String(variant.cardWork), candyReady: String(variant.candyReady), candyWork: String(variant.candyWork), stock: String(variant.stock) });
    setEditingNumber(variant.number);
  };
  const saveCorrection = async (number: number) => {
    const fields: BalanceField[] = ["cardWork", "candyReady", "candyWork", "stock"];
    if (fields.some(field => !/^(0|[1-9]\d*)$/.test(editValues[field]) || Number(editValues[field]) > 1000000)) {
      setError("修正する数量は０以上の整数で入力してください。");
      return;
    }
    const balances = Object.fromEntries(fields.map(field => [field, Number(editValues[field])]));
    if (await action({ type: "correct-balances", number, balances }, `番号${number}の数量を修正しました。`)) setEditingNumber(null);
  };
  const quantity = (variant: Variant, field: BalanceField, label: string) => editingNumber === variant.number
    ? <input className="edit-quantity-input" aria-label={`番号${variant.number} ${label}の修正数量`} type="number" min="0" max="1000000" step="1" value={editValues[field]} onChange={e => setEditValues(prev => ({ ...prev, [field]: e.target.value }))} />
    : <strong>{num(variant[field])}</strong>;
  const byDate = useMemo(() => {
    const map = new Map<string, Map<number, number>>();
    for (const line of data?.deliveryLines ?? []) {
      if (!map.has(line.date)) map.set(line.date, new Map());
      const item = map.get(line.date)!;
      item.set(line.number, (item.get(line.number) ?? 0) + line.quantity);
    }
    return map;
  }, [data]);
  const totals = useMemo(() => {
    const map = new Map<number, number>();
    for (const line of data?.deliveryLines ?? []) map.set(line.number, (map.get(line.number) ?? 0) + line.quantity);
    return map;
  }, [data]);
  const todaySum = [...(byDate.get(currentDate)?.values() ?? [])].reduce((a, b) => a + b, 0);
  const stockSum = data?.variants.reduce((sum, item) => sum + item.stock, 0) ?? 0;
  const totalDelivered = [...totals.values()].reduce((a, b) => a + b, 0);
  const selectedLines = data?.deliveryLines.filter(line => line.date === selectedDate) ?? [];
  const deliveries = [...new Map(selectedLines.map(line => [line.id, line])).values()];
  const historyWeekStart = mondayOf(historyDate);
  const historyDays = Array.from({ length: 5 }, (_, i) => shiftDate(historyWeekStart, i));
  const historyWeekLines = data?.deliveryLines.filter(line => line.date >= historyWeekStart && line.date <= historyDays[4]) ?? [];
  const historyDayLines = data?.deliveryLines.filter(line => line.date === historyDate) ?? [];
  const historyDayDeliveries = [...new Map(historyDayLines.map(line => [line.id, line])).values()];
  const weekSum = historyWeekLines.reduce((sum, line) => sum + line.quantity, 0);
  const monthDate = new Date(`${month}-01T00:00:00+09:00`);
  const monthLabel = monthDate.toLocaleDateString("ja-JP", { year: "numeric", month: "long" });
  const start = new Date(monthDate); start.setDate(1 - start.getDay());
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  const shiftMonth = (delta: number) => { const d = new Date(`${month}-01T00:00:00+09:00`); d.setMonth(d.getMonth() + delta); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); };
  const selectDate = (date: string) => {
    setSelectedDate(date);
    void reload().catch(e => setError(e.message));
    requestAnimationFrame(() => document.getElementById("selected-delivery")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const deliveryPreview = data?.variants.map(item => ({ number: item.number, quantity: Number(deliveryCounts[item.number] || 0), stock: item.stock })) ?? [];
  const nine = deliveryPreview.find(item => item.number === 9)?.quantity ?? 0;
  const thirteen = deliveryPreview.find(item => item.number === 13)?.quantity ?? 0;
  const invalidDelivery = nine !== thirteen || deliveryPreview.some(item => !Number.isSafeInteger(item.quantity) || item.quantity < 0 || item.quantity > item.stock) || !deliveryPreview.some(item => item.quantity > 0);
  const saveDelivery = async () => {
    const lines = deliveryPreview.filter(item => item.quantity > 0).map(({ number, quantity }) => ({ number, quantity }));
    if (invalidDelivery) { setError("入力した数量とストックを確認してください。"); return; }
    if (await action({ type: "deliver", date: currentDate, id: crypto.randomUUID(), lines }, "納品を記録しました。")) { setDeliveryOpen(false); setDeliveryCounts({}); }
  };
  const startDeliveryEdit = (id: string) => {
    const lines = data?.deliveryLines.filter(line => line.id === id) ?? [];
    setEditingDelivery({ id, lines });
    setDeliveryEditCounts(Object.fromEntries(lines.map(line => [line.number, String(line.quantity)])));
    setConfirmDeliveryEdit(false);
    setError("");
  };
  const deliveryEditPreview = editingDelivery?.lines.map(line => ({
    number: line.number,
    oldQuantity: line.quantity,
    quantity: Number(deliveryEditCounts[line.number]),
    raw: deliveryEditCounts[line.number] ?? "",
    stock: data?.variants.find(variant => variant.number === line.number)?.stock ?? 0,
  })) ?? [];
  const editingHistorical = !!editingDelivery?.lines[0]?.isHistorical;
  const invalidDeliveryEdit = deliveryEditPreview.some(line => !/^(0|[1-9]\d*)$/.test(line.raw) || !Number.isSafeInteger(line.quantity) || line.quantity > 1000000 || (!editingHistorical && line.quantity > line.stock + line.oldQuantity))
    || (deliveryEditPreview.find(line => line.number === 9)?.quantity ?? 0) !== (deliveryEditPreview.find(line => line.number === 13)?.quantity ?? 0);
  const requestDeliveryEditConfirmation = () => {
    if (invalidDeliveryEdit) { setError("入力した数量とストックを確認してください。"); return; }
    setError("");
    setConfirmDeliveryEdit(true);
  };
  const saveDeliveryEdit = async () => {
    if (!editingDelivery || invalidDeliveryEdit) { setConfirmDeliveryEdit(false); setError("入力した数量とストックを確認してください。"); return; }
    if (await action({ type: editingHistorical ? "correct-past-delivery" : "correct-delivery", id: editingDelivery.id, editLines: deliveryEditPreview.map(line => ({ number: line.number, expectedQuantity: line.oldQuantity, quantity: line.quantity })) }, "納品記録の数量を修正しました。")) {
      setEditingDelivery(null);
      setConfirmDeliveryEdit(false);
    }
  };
  const pastPreview = data?.variants.map(item => ({ number: item.number, raw: pastCounts[item.number] ?? "", quantity: Number(pastCounts[item.number] || 0) })) ?? [];
  const invalidPast = historyDate >= currentDate || [0, 6].includes(new Date(`${historyDate}T00:00:00Z`).getUTCDay()) || pastPreview.some(item => item.raw !== "" && (!/^(0|[1-9]\d*)$/.test(item.raw) || !Number.isSafeInteger(item.quantity) || item.quantity > 1000000))
    || (pastPreview.find(item => item.number === 9)?.quantity ?? 0) !== (pastPreview.find(item => item.number === 13)?.quantity ?? 0)
    || !pastPreview.some(item => item.quantity > 0);
  const savePast = async () => {
    if (invalidPast) { setError("日付と数量を確認してください。"); setPastConfirm(false); return; }
    const lines = pastPreview.filter(item => item.quantity > 0).map(({ number, quantity }) => ({ number, quantity }));
    if (await action({ type: "deliver-past", date: historyDate, id: crypto.randomUUID(), lines }, "過去の納品を記録しました。")) {
      setPastCounts({}); setPastConfirm(false);
    }
  };

  return <div className={`app-shell role-${data?.role ?? "viewer"}`}>
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon"><PackageCheck size={23} strokeWidth={2} /></span><div><strong>封入・納品管理</strong><small>在庫と作業の記録</small></div></div>
      <div className="nav-label">メニュー</div>
      <nav aria-label="メインメニュー">
        <button className={`nav-item ${tab === "detail" ? "active" : ""}`} onClick={() => setTab("detail")}><ClipboardList size={19} /> 今日の詳細</button>
        <button className={`nav-item ${tab === "calendar" ? "active" : ""}`} onClick={() => setTab("calendar")}><CalendarDays size={19} /> 納品カレンダー</button>
        <button className={`nav-item ${tab === "history" ? "active" : ""}`} onClick={() => setTab("history")}><ClipboardList size={19} /> 過去の納品を管理</button>
      </nav>
      <div className="sidebar-bottom"><div className="sidebar-note"><span className="note-dot" /> データは自動で保存されます</div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="mobile-brand"><PackageCheck size={20} /> 封入・納品管理</div><a href="/staff">職員設定</a><form method="post" action={signOutPath} style={{ display: "inline", margin: 0 }}><button type="submit" style={{ background: "transparent", border: 0, padding: 0, font: "inherit", color: "inherit", textDecoration: "underline", cursor: "pointer" }}>ログアウト</button></form><span className="today-pill">{jp(currentDate, { year: "numeric", month: "long", day: "numeric", weekday: "short" })}</span></header>
      <div className="content">
        <div className="page-head"><div><div className="eyebrow">INVENTORY / DELIVERY</div><h1>{tab === "detail" ? "今日の詳細" : tab === "calendar" ? "納品カレンダー" : "過去の納品を管理"}</h1><p>{tab === "detail" ? "工程ごとの作業数とストックを確認します。" : tab === "calendar" ? "日別の納品数と累計を確認します。" : "過去の納品を週ごとに記録・確認します。"}</p></div><div className="head-actions"><button className="btn btn-light" onClick={() => setAddOpen(true)}><CirclePlus size={17} /> カードの種別(番号)を追加</button></div></div>
        <div className="mobile-nav"><button className={tab === "detail" ? "active" : ""} onClick={() => setTab("detail")}>今日の詳細</button><button className={tab === "calendar" ? "active" : ""} onClick={() => setTab("calendar")}>カレンダー</button><button className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}>過去の納品</button></div>
        {error && <div className="alert error" role="alert">{error}<button aria-label="閉じる" onClick={() => setError("")}><X size={16} /></button></div>}
        {notice && <div className="alert notice" role="status"><Check size={17} />{notice}<button aria-label="閉じる" onClick={() => setNotice("")}><X size={16} /></button></div>}
        {!data ? <div className="loading">{error ? "読み込みを再試行できます。" : "データを読み込んでいます…"}<button className="btn btn-light" onClick={() => reload().catch(e => setError(e.message))}>再読み込み</button></div> : <>
          <section className="summary-grid" aria-label="数量の概要">
            <div className="summary-card"><span className="summary-icon teal"><PackageCheck size={20} /></span><div><span className="summary-label">今日の納品</span><strong>{num(todaySum)}<small> 個</small></strong></div><span className="summary-foot">{jp(currentDate, { month: "numeric", day: "numeric" })} 時点</span></div>
            <div className="summary-card"><span className="summary-icon amber"><ClipboardList size={20} /></span><div><span className="summary-label">事務所内ストック</span><strong>{num(stockSum)}<small> 個</small></strong></div><span className="summary-foot">全番号の合計</span></div>
            <div className="summary-card"><span className="summary-icon blue"><CalendarDays size={20} /></span><div><span className="summary-label">累計納品数</span><strong>{num(totalDelivered)}<small> 個</small></strong></div><span className="summary-foot">これまでの合計</span></div>
          </section>
          {tab === "detail" ? <>
            <div className="section-heading"><div><h2>工程別の作業状況</h2><p>数量を入力し、確認後に次の工程へ進めます。</p></div><span>{data.variants.length} 種類の番号</span></div>
            <div className="variant-list">{data.variants.map(v => <section className="variant-card" key={v.number}>
              <div className="variant-title"><div className="number-mark">{v.number}</div><div><h3>番号 {v.number}</h3><span>封入から納品まで</span></div>{editingNumber !== v.number && <div className="stock-tag">ストック <strong>{num(v.stock)}</strong> 個</div>}<div className="correction-actions">{editingNumber === v.number ? <><button className="correction-cancel" disabled={busy} onClick={() => { setEditingNumber(null); setError(""); }}>キャンセル</button><button className="correction-done" disabled={busy} onClick={() => saveCorrection(v.number)}>完了</button></> : <button className="correction-start" disabled={busy || editingNumber !== null} onClick={() => startCorrection(v)}>修正</button>}</div></div>
              <div className="process-grid">
                <div className="process-panel"><div className="process-title"><span className="step">STEP 01</span><h4>カード封入</h4></div><p>封筒にカードを１枚ずつ入れる</p><div className="process-value">{quantity(v, "cardWork", "カード封入・作業中")}<span>個 作業中</span></div>{editingNumber !== v.number && <div className="count-row"><input aria-label={`番号${v.number} カード封入数量`} type="number" min="1" step="1" placeholder="数量を入力" value={counts[`card-${v.number}`] ?? ""} onChange={e => setCounts(prev => ({ ...prev, [`card-${v.number}`]: e.target.value }))} /><button className="btn btn-outline" disabled={busy} onClick={() => runCount("count-card", v.number, `card-${v.number}`)}>追加</button></div>}<button className="confirm-btn" disabled={busy || editingNumber === v.number || v.cardWork === 0} onClick={() => action({ type: "confirm-card", number: v.number }, "カード封入を確認し、次の工程へ移しました。")}>確認して次へ <ArrowRight size={16} /></button></div>
                <div className="process-panel"><div className="process-title"><span className="step">STEP 02</span><h4>お菓子封入</h4></div><p>カード入り封筒にお菓子を入れる</p><div className="process-value">{quantity(v, "candyWork", "お菓子封入・作業中")}<span>個 作業中</span></div><div className="available">作業待ち <span className="ready-quantity">{quantity(v, "candyReady", "お菓子封入・作業待ち")} 個</span></div>{editingNumber !== v.number && <div className="count-row"><input aria-label={`番号${v.number} お菓子封入数量`} type="number" min="1" max={v.candyReady} step="1" placeholder="数量を入力" value={counts[`candy-${v.number}`] ?? ""} onChange={e => setCounts(prev => ({ ...prev, [`candy-${v.number}`]: e.target.value }))} /><button className="btn btn-outline" disabled={busy || v.candyReady === 0} onClick={() => runCount("count-candy", v.number, `candy-${v.number}`)}>追加</button></div>}<button className="confirm-btn" disabled={busy || editingNumber === v.number || v.candyWork === 0} onClick={() => action({ type: "confirm-candy", number: v.number }, "お菓子封入を確認し、ストックに移しました。")}>確認してストックへ <ArrowRight size={16} /></button></div>
                <div className="process-panel stock-panel"><div className="process-title"><span className="step">READY</span><h4>納品ストック</h4></div><p>数量確認後に納品として記録</p><div className="process-value">{quantity(v, "stock", "納品ストック")}<span>個 保管中</span></div><div className="stock-divider" /><div className="delivered-mini"><span>今日の納品</span><strong>{num(byDate.get(currentDate)?.get(v.number) ?? 0)} 個</strong></div><div className="delivered-mini"><span>累計納品</span><strong>{num(totals.get(v.number) ?? 0)} 個</strong></div><button className="btn btn-primary deliver-from-stock" disabled={busy || editingNumber !== null} onClick={() => { setError(""); setDeliveryOpen(true); }}><Plus size={17} /> 納品する</button></div>
              </div>
            </section>)}</div>
          </> : tab === "calendar" ? <>
            <div className="calendar-layout"><section id="selected-delivery" className="day-card"><div className="day-card-head"><span className="eyebrow">DAILY DELIVERY</span><h2 aria-live="polite">{jp(selectedDate)}</h2><p>納品合計 <strong>{num([...((byDate.get(selectedDate)?.values()) ?? [])].reduce((a, b) => a + b, 0))} 個</strong></p></div>{deliveries.length ? <div className="delivery-history">{deliveries.map((delivery, i) => <div className="delivery-record" key={delivery.id}><div className="delivery-record-head"><strong>納品 {i + 1}</strong><div className="record-actions"><span>{new Date(delivery.createdAt).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" })}</span><button className="record-edit-button" disabled={busy} onClick={() => startDeliveryEdit(delivery.id)}>数量を修正</button></div></div>{selectedLines.filter(line => line.id === delivery.id).map(line => <div className="delivery-line" key={line.number}><span>番号 {line.number}</span><strong>{num(line.quantity)} 個</strong></div>)}</div>)}</div> : <div className="empty-day">この日の納品記録はありません。</div>}<div className="cumulative"><h3>番号別の累計納品</h3>{data.variants.map(v => <div key={v.number}><span>番号 {v.number}</span><strong>{num(totals.get(v.number) ?? 0)} 個</strong></div>)}</div></section>
              <section className="calendar-card"><div className="calendar-head"><div><h2>{monthLabel}</h2><span>日付を選ぶと納品の内訳を確認できます</span></div><div className="month-actions"><button aria-label="前月" onClick={() => shiftMonth(-1)}><ChevronLeft size={20} /></button><button onClick={() => { setMonth(currentDate.slice(0, 7)); selectDate(currentDate); }}>今日</button><button aria-label="翌月" onClick={() => shiftMonth(1)}><ChevronRight size={20} /></button></div></div><div className="calendar-grid weekday">{["日", "月", "火", "水", "木", "金", "土"].map(day => <span key={day}>{day}</span>)}</div><div className="calendar-grid days">{days.map(day => { const items = byDate.get(day); const sum = [...(items?.values() ?? [])].reduce((a, b) => a + b, 0); return <button key={day} className={`day ${day.slice(0, 7) !== month ? "outside" : ""} ${day === currentDate ? "today" : ""} ${day === selectedDate ? "selected" : ""}`} onClick={() => selectDate(day)} aria-pressed={day === selectedDate}><span>{Number(day.slice(-2))}</span>{sum > 0 && <><strong>{num(sum)}個</strong><i /></>}</button>; })}</div></section>
            </div>
          </> : <div className="history-layout">
            <section className="history-card"><div className="history-head"><div><span className="eyebrow">WEEKLY DELIVERY</span><h2>{jp(historyWeekStart, { month: "numeric", day: "numeric" })} 〜 {jp(historyDays[4], { month: "numeric", day: "numeric" })}</h2><p>平日の納品合計 <strong>{num(weekSum)} 個</strong></p></div><div className="month-actions"><button aria-label="前の週" onClick={() => setHistoryDate(shiftDate(historyDate, -7))}><ChevronLeft size={20} /></button><button aria-label="次の週" disabled={shiftDate(historyWeekStart, 7) > mondayOf(lastPastWeekday(currentDate))} onClick={() => setHistoryDate(shiftDate(historyDate, 7) > lastPastWeekday(currentDate) ? lastPastWeekday(currentDate) : shiftDate(historyDate, 7))}><ChevronRight size={20} /></button></div></div><div className="history-week-numbers">{data.variants.map(v => <div key={v.number}><span>番号 {v.number}</span><strong>{num(historyWeekLines.filter(line => line.number === v.number).reduce((sum, line) => sum + line.quantity, 0))} 個</strong></div>)}</div><div className="history-days">{historyDays.map(day => { const sum = [...(byDate.get(day)?.values() ?? [])].reduce((a, b) => a + b, 0); return <button key={day} disabled={day >= currentDate} className={day === historyDate ? "selected" : ""} onClick={() => { setHistoryDate(day); setPastCounts({}); setError(""); }} aria-pressed={day === historyDate}><span>{jp(day, { month: "numeric", day: "numeric", weekday: "short" })}</span><strong>{num(sum)} 個</strong></button>; })}</div></section>
            <section className="history-card history-entry"><div className="history-head"><div><span className="eyebrow">PAST DELIVERY</span><h2>{jp(historyDate)}の納品</h2><p>この日の納品合計 <strong>{num(historyDayLines.reduce((sum, line) => sum + line.quantity, 0))} 個</strong></p></div></div><div className="history-body"><h3>納品を追加</h3><p>過去に納品した数量を入力します。現在のストック数は変わりません。</p><div className="delivery-input-list">{data.variants.map(v => <div className="delivery-input-row" key={v.number}><strong>番号 {v.number}</strong><div className="quantity-field"><input aria-label={`番号${v.number} 過去の納品数量`} type="number" min="0" max="1000000" step="1" value={pastCounts[v.number] ?? ""} placeholder="0" onChange={e => setPastCounts(prev => ({ ...prev, [v.number]: e.target.value }))} /><span>個</span></div></div>)}</div>{invalidPast && pastPreview.some(item => item.quantity > 0) && <div className="inline-error">入力した数量を確認してください。</div>}<div className="history-entry-actions"><span>追加する合計 <strong>{num(pastPreview.reduce((sum, item) => sum + (Number.isFinite(item.quantity) ? item.quantity : 0), 0))} 個</strong></span><button className="btn btn-primary" disabled={busy || invalidPast} onClick={() => { setError(""); setPastConfirm(true); }}>内容を確認</button></div><h3 className="history-records-heading">この日の記録</h3>{historyDayDeliveries.length ? historyDayDeliveries.map((delivery, i) => <div className="delivery-record" key={delivery.id}><div className="delivery-record-head"><strong>納品 {i + 1}</strong>{!!delivery.isHistorical && <button className="record-edit-button" disabled={busy} onClick={() => startDeliveryEdit(delivery.id)}>数量を修正</button>}</div>{historyDayLines.filter(line => line.id === delivery.id).map(line => <div className="delivery-line" key={line.number}><span>番号 {line.number}</span><strong>{num(line.quantity)} 個</strong></div>)}</div>) : <p className="history-empty">この日の納品記録はありません。</p>}</div></section>
          </div>}
        </>}
      </div>
    </main>
    {addOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setAddOpen(false); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="add-title"><div className="modal-head"><div><span className="eyebrow">NEW NUMBER</span><h2 id="add-title">担当番号を追加</h2></div><button className="icon-btn" aria-label="閉じる" onClick={() => setAddOpen(false)}><X size={20} /></button></div><p>新しく担当するカード番号を登録します。１〜24から選んでください。</p><label className="field-label" htmlFor="new-number">カード番号</label><input id="new-number" className="field" type="number" min="1" max="24" value={newNumber} onChange={e => setNewNumber(e.target.value)} placeholder="例：15" />{error && <div className="inline-error" role="alert">{error}</div>}<div className="modal-actions"><button className="btn btn-light" onClick={() => setAddOpen(false)}>キャンセル</button><button className="btn btn-primary" disabled={busy} onClick={async () => { if (await action({ type: "add-variant", number: Number(newNumber) }, "担当番号を追加しました。")) { setAddOpen(false); setNewNumber(""); } }}>追加する</button></div></div></div>}
    {deliveryOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setDeliveryOpen(false); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="delivery-title"><div className="modal-head"><div><span className="eyebrow">NEW DELIVERY</span><h2 id="delivery-title">今日の納品を記録</h2></div><button className="icon-btn" aria-label="閉じる" onClick={() => setDeliveryOpen(false)}><X size={20} /></button></div><p>{jp(currentDate, { year: "numeric", month: "long", day: "numeric" })} の納品数を入力してください。</p><div className="delivery-input-list">{data?.variants.map(v => <div className="delivery-input-row" key={v.number}><div><strong>番号 {v.number}</strong><span>ストック {num(v.stock)} 個</span></div><div className="quantity-field"><input aria-label={`番号${v.number} 納品数量`} type="number" min="0" max={v.stock} step="1" value={deliveryCounts[v.number] ?? ""} placeholder="0" onChange={e => setDeliveryCounts(prev => ({ ...prev, [v.number]: e.target.value }))} /><span>個</span></div></div>)}</div>{invalidDelivery && deliveryPreview.some(item => item.quantity > 0) && <div className="inline-error">入力した数量とストックを確認してください。</div>}{error && <div className="inline-error" role="alert">{error}</div>}<div className="modal-total"><span>今回の納品合計</span><strong>{num(deliveryPreview.reduce((a, b) => a + (Number.isFinite(b.quantity) ? b.quantity : 0), 0))} 個</strong></div><div className="modal-actions"><button className="btn btn-light" onClick={() => setDeliveryOpen(false)}>キャンセル</button><button className="btn btn-primary" disabled={busy || invalidDelivery} onClick={saveDelivery}>確認して納品済みにする</button></div></div></div>}
    {pastConfirm && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !busy) setPastConfirm(false); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="past-confirm-title"><div className="modal-head"><div><span className="eyebrow">PAST DELIVERY</span><h2 id="past-confirm-title">過去の納品を確認</h2></div><button className="icon-btn" aria-label="閉じる" disabled={busy} onClick={() => setPastConfirm(false)}><X size={20} /></button></div><p>{jp(historyDate, { year: "numeric", month: "long", day: "numeric", weekday: "long" })}の納品として登録します。</p><div className="delivery-input-list">{pastPreview.filter(item => item.quantity > 0).map(item => <div className="delivery-edit-compare" key={item.number}><strong>番号 {item.number}</strong><span><strong>{num(item.quantity)} 個</strong></span></div>)}</div><div className="modal-total"><span>納品合計</span><strong>{num(pastPreview.reduce((sum, item) => sum + item.quantity, 0))} 個</strong></div>{error && <div className="inline-error" role="alert">{error}</div>}<div className="modal-actions"><button className="btn btn-light" disabled={busy} onClick={() => setPastConfirm(false)}>戻る</button><button className="btn btn-primary" disabled={busy || invalidPast} onClick={savePast}>この内容で記録</button></div></div></div>}
    {editingDelivery && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !busy) { setEditingDelivery(null); setConfirmDeliveryEdit(false); } }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="delivery-edit-title"><div className="modal-head"><div><span className="eyebrow">DELIVERY CORRECTION</span><h2 id="delivery-edit-title">{confirmDeliveryEdit ? "修正内容を確認" : "納品数量を修正"}</h2></div><button className="icon-btn" aria-label="閉じる" disabled={busy} onClick={() => { setEditingDelivery(null); setConfirmDeliveryEdit(false); }}><X size={20} /></button></div>{confirmDeliveryEdit ? <><p>{jp(editingDelivery.lines[0].date, { month: "long", day: "numeric" })}の納品記録を次の内容に変更しますか？</p><div className="delivery-input-list">{deliveryEditPreview.map(line => <div className="delivery-edit-compare" key={line.number}><strong>番号 {line.number}</strong><span>{num(line.oldQuantity)} 個 <ArrowRight size={15} /> <strong>{num(line.quantity)} 個</strong></span></div>)}</div><div className="modal-total"><span>この記録の合計</span><strong>{num(deliveryEditPreview.reduce((sum, line) => sum + line.oldQuantity, 0))} 個 → {num(deliveryEditPreview.reduce((sum, line) => sum + line.quantity, 0))} 個</strong></div></> : <><p>{editingHistorical ? "過去の記録の数量を入力してください。累計納品数に反映します。" : "この記録の数量を入力してください。変更後の数量に合わせてストックと累計も更新します。"}</p><div className="delivery-input-list">{deliveryEditPreview.map(line => <div className="delivery-input-row" key={line.number}><div><strong>番号 {line.number}</strong><span>現在の記録 {num(line.oldQuantity)} 個</span></div><div className="quantity-field"><input aria-label={`番号${line.number} 修正後の納品数量`} type="number" min="0" max={editingHistorical ? 1000000 : line.oldQuantity + line.stock} step="1" value={line.raw} onChange={e => setDeliveryEditCounts(prev => ({ ...prev, [line.number]: e.target.value }))} /><span>個</span></div></div>)}</div>{invalidDeliveryEdit && <div className="inline-error">入力した数量{editingHistorical ? "" : "とストック"}を確認してください。</div>}</>}{error && <div className="inline-error" role="alert">{error}</div>}<div className="modal-actions"><button className="btn btn-light" disabled={busy} onClick={() => { if (confirmDeliveryEdit) setConfirmDeliveryEdit(false); else setEditingDelivery(null); }}>{confirmDeliveryEdit ? "戻る" : "キャンセル"}</button><button className="btn btn-primary" disabled={busy || invalidDeliveryEdit} onClick={confirmDeliveryEdit ? saveDeliveryEdit : requestDeliveryEditConfirmation}>{confirmDeliveryEdit ? "変更を確定" : "確認へ進む"}</button></div></div></div>}
  </div>;
}
