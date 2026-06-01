import React, { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const viteEnv = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : {};
const supabaseUrl = viteEnv.VITE_SUPABASE_URL || "";
const supabaseKey = viteEnv.VITE_SUPABASE_ANON_KEY || "";
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const CLOUD_ROW_ID = "main";

const FUND_TYPES = ["經常門", "資本門"];
const ACCOUNT_TYPES = ["業務費", "設備費", "獎補助費", "出差旅費"];
const DEFAULT_UNITS = ["規劃及管考科", "資訊管理科", "民族法制科", "國際事務科"];
const DEFAULT_MAJORS = [
  { unit: "規劃及管考科", major: "01規劃原住民族政策" },
  { unit: "資訊管理科", major: "02行政資訊" },
  { unit: "民族法制科", major: "03民族法制" },
  { unit: "國際事務科", major: "04國際事務" },
];
const DEFAULT_PLANS = [
  { unit: "規劃及管考科", major: "01規劃原住民族政策", plan: "法規會及訴願審議委員會兼任委員兼職費" },
  { unit: "規劃及管考科", major: "01規劃原住民族政策", plan: "辦理原住民族日活動所需經費" },
  { unit: "資訊管理科", major: "02行政資訊", plan: "資訊相關系統及軟硬體設施維護費" },
  { unit: "民族法制科", major: "03民族法制", plan: "原住民族法制整合推動業務" },
  { unit: "國際事務科", major: "04國際事務", plan: "推動原住民族國際交流合作" },
];
const DEFAULT_EXEC_ITEMS = [
  { unit: "規劃及管考科", major: "01規劃原住民族政策", plan: "法規會及訴願審議委員會兼任委員兼職費", execItem: "委員會議辦理" },
  { unit: "規劃及管考科", major: "01規劃原住民族政策", plan: "辦理原住民族日活動所需經費", execItem: "活動宣傳及行政支援" },
  { unit: "資訊管理科", major: "02行政資訊", plan: "資訊相關系統及軟硬體設施維護費", execItem: "系統維運及設備更新" },
  { unit: "民族法制科", major: "03民族法制", plan: "原住民族法制整合推動業務", execItem: "法制會議及審查作業" },
  { unit: "國際事務科", major: "04國際事務", plan: "推動原住民族國際交流合作", execItem: "國際交流活動辦理" },
];
const DEFAULT_BUDGET_DETAILS = [
  { unit: "規劃及管考科", major: "01規劃原住民族政策", plan: "法規會及訴願審議委員會兼任委員兼職費", execItem: "委員會議辦理", fundType: "經常門", accountType: "業務費", expenseName: "出席費", budget: 120000 },
  { unit: "規劃及管考科", major: "01規劃原住民族政策", plan: "法規會及訴願審議委員會兼任委員兼職費", execItem: "委員會議辦理", fundType: "經常門", accountType: "業務費", expenseName: "一般業務費", budget: 30000 },
  { unit: "規劃及管考科", major: "01規劃原住民族政策", plan: "辦理原住民族日活動所需經費", execItem: "活動宣傳及行政支援", fundType: "經常門", accountType: "業務費", expenseName: "媒體宣傳費", budget: 200000 },
  { unit: "資訊管理科", major: "02行政資訊", plan: "資訊相關系統及軟硬體設施維護費", execItem: "系統維運及設備更新", fundType: "資本門", accountType: "設備費", expenseName: "設備採購", budget: 9654000 },
  { unit: "民族法制科", major: "03民族法制", plan: "原住民族法制整合推動業務", execItem: "法制會議及審查作業", fundType: "經常門", accountType: "業務費", expenseName: "審查費", budget: 250000 },
  { unit: "國際事務科", major: "04國際事務", plan: "推動原住民族國際交流合作", execItem: "國際交流活動辦理", fundType: "經常門", accountType: "業務費", expenseName: "一般業務費", budget: 300000 },
];

const k = (...v) => v.join("__");
const n = (v) => Number(v || 0);
const money = (v) => `NT$ ${n(v).toLocaleString("zh-TW")}`;
const today = () => new Date().toISOString().slice(0, 10);
const uniq = (xs) => [...new Set(xs.filter(Boolean))];
const load = (name, fallback) => { try { const v = localStorage.getItem(name); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const save = (name, data) => { try { localStorage.setItem(name, JSON.stringify(data)); } catch {} };
const makeId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
const budgetKey = (x) => k(x.unit, x.major, x.plan, x.execItem, x.fundType, x.accountType, x.expenseName);
const csvCell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
const toCsv = (rows, heads) => [heads.map(csvCell).join(","), ...rows.map((r) => heads.map((h) => csvCell(r[h])).join(","))].join("\n");
const downloadText = (filename, text, type = "text/plain;charset=utf-8") => { const blob = new Blob([text], { type }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url); };

function buildLedger(budgetDetails, records) {
  const map = Object.fromEntries(budgetDetails.map((b) => [budgetKey(b), { ...b, cert: 0, adv: 0, actual: 0, remain: n(b.budget) }]));
  records.forEach((r) => {
    const key = budgetKey(r);
    map[key] ||= { unit: r.unit, major: r.major, plan: r.plan, execItem: r.execItem, fundType: r.fundType, accountType: r.accountType, expenseName: r.expenseName, budget: 0, cert: 0, adv: 0, actual: 0, remain: 0 };
    map[key].cert += n(r.cert);
    map[key].adv += n(r.adv);
    map[key].actual += n(r.actual);
    map[key].remain = n(map[key].budget) - map[key].cert - map[key].adv - map[key].actual;
  });
  return map;
}
function updateEverywhere(oldVal, newVal, field, setters) {
  if (!oldVal || !newVal || oldVal === newVal) return;
  const rep = (v) => (v === oldVal ? newVal : v);
  const updateRows = (fn) => fn((xs) => xs.map((x) => ({ ...x, [field]: rep(x[field]) })));
  if (field === "unit") {
    setters.setUnits((xs) => xs.map(rep));
    updateRows(setters.setMajors); updateRows(setters.setPlans); updateRows(setters.setExecItems); updateRows(setters.setBudgetDetails); updateRows(setters.setRecords);
  } else {
    updateRows(setters.setMajors); updateRows(setters.setPlans); updateRows(setters.setExecItems); updateRows(setters.setBudgetDetails); updateRows(setters.setRecords);
  }
  [setters.setForm, setters.setMajorForm, setters.setPlanForm, setters.setExecForm, setters.setBudgetForm].forEach((fn) => fn((x) => ({ ...x, [field]: rep(x[field]) })));
}
function runSelfTests() {
  const rec = [{ unit: "規劃及管考科", major: "01規劃原住民族政策", plan: "法規會及訴願審議委員會兼任委員兼職費", execItem: "委員會議辦理", fundType: "經常門", accountType: "業務費", expenseName: "出席費", cert: 1000 }];
  const led = buildLedger(DEFAULT_BUDGET_DETAILS, rec);
  console.assert(led[k("規劃及管考科", "01規劃原住民族政策", "法規會及訴願審議委員會兼任委員兼職費", "委員會議辦理", "經常門", "業務費", "出席費")].remain === 119000, "預算明細應扣簽證數");
}
if (typeof window !== "undefined") {
  runSelfTests();
}

export default function BudgetControlDashboard() {
  const [tab, setTab] = useState("summary");
  const [units, setUnits] = useState(() => load("hier-units", DEFAULT_UNITS));
  const [majors, setMajors] = useState(() => load("hier-majors", DEFAULT_MAJORS));
  const [plans, setPlans] = useState(() => load("hier-plans", DEFAULT_PLANS));
  const [execItems, setExecItems] = useState(() => load("hier-exec-items", DEFAULT_EXEC_ITEMS));
  const [budgetDetails, setBudgetDetails] = useState(() => load("hier-budget-details", DEFAULT_BUDGET_DETAILS));
const [records, setRecords] = useState(() => load("hier-records", []));
  const [cloudStatus, setCloudStatus] = useState(supabase ? "準備連線雲端" : "未設定 Supabase");
  const [lastSavedAt, setLastSavedAt] = useState("");
  const cloudLoadedRef = useRef(false);
  const saveTimerRef = useRef(null);
  const first = budgetDetails[0] || DEFAULT_BUDGET_DETAILS[0];
  const [detailUnit, setDetailUnit] = useState(first.unit);
  const [form, setForm] = useState({ ...first, date: today(), docNo: "", handler: "", summary: "", cert: "", adv: "", actual: "" });
  const [editingRecordId, setEditingRecordId] = useState(null);
  const [majorForm, setMajorForm] = useState({ unit: first.unit, major: "" });
  const [planForm, setPlanForm] = useState({ unit: first.unit, major: first.major, plan: "" });
  const [execForm, setExecForm] = useState({ unit: first.unit, major: first.major, plan: first.plan, execItem: "" });
  const [budgetForm, setBudgetForm] = useState({ unit: first.unit, major: first.major, plan: first.plan, execItem: first.execItem, fundType: "經常門", accountType: "業務費", expenseName: "", budget: "" });
  const setters = { setUnits, setMajors, setPlans, setExecItems, setBudgetDetails, setRecords, setForm, setMajorForm, setPlanForm, setExecForm, setBudgetForm };

  useEffect(() => save("hier-units", units), [units]);
  useEffect(() => save("hier-majors", majors), [majors]);
  useEffect(() => save("hier-plans", plans), [plans]);
  useEffect(() => save("hier-exec-items", execItems), [execItems]);
  useEffect(() => save("hier-budget-details", budgetDetails), [budgetDetails]);
useEffect(() => save("hier-records", records), [records]);

  const cloudPayload = useMemo(() => ({ units, majors, plans, execItems, budgetDetails, records }), [units, majors, plans, execItems, budgetDetails, records]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const loadCloud = async () => {
      setCloudStatus("正在讀取雲端資料…");
      const { data, error } = await supabase.from("budget_app_data").select("data").eq("id", CLOUD_ROW_ID).maybeSingle();
      if (!active) return;
      if (error) {
        setCloudStatus(`雲端讀取失敗：${error.message}`);
        cloudLoadedRef.current = true;
        return;
      }
      const remote = data?.data;
      if (remote && Object.keys(remote).length > 0) {
        setUnits(remote.units || DEFAULT_UNITS);
        setMajors(remote.majors || DEFAULT_MAJORS);
        setPlans(remote.plans || DEFAULT_PLANS);
        setExecItems(remote.execItems || DEFAULT_EXEC_ITEMS);
        setBudgetDetails(remote.budgetDetails || DEFAULT_BUDGET_DETAILS);
        setRecords(remote.records || []);
        setCloudStatus("已載入雲端資料");
      } else {
        setCloudStatus("雲端尚無資料，將以本機資料初始化");
      }
      cloudLoadedRef.current = true;
    };
    loadCloud();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!supabase || !cloudLoadedRef.current) return;
    setCloudStatus("正在自動儲存…");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      const { error } = await supabase.from("budget_app_data").upsert({ id: CLOUD_ROW_ID, data: cloudPayload, updated_at: new Date().toISOString() });
      if (error) {
        setCloudStatus(`雲端儲存失敗：${error.message}`);
        return;
      }
      const now = new Date().toLocaleString("zh-TW");
      setLastSavedAt(now);
      setCloudStatus("已自動儲存到雲端");
    }, 800);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [cloudPayload]);

  const ledger = useMemo(() => buildLedger(budgetDetails, records), [budgetDetails, records]);
  const opt = {
    majors: (unit) => majors.filter((x) => x.unit === unit).map((x) => x.major),
    plans: (unit, major) => plans.filter((x) => x.unit === unit && x.major === major).map((x) => x.plan),
    execs: (unit, major, plan) => execItems.filter((x) => x.unit === unit && x.major === major && x.plan === plan).map((x) => x.execItem),
    fundTypes: (base) => uniq(budgetDetails.filter((x) => x.unit === base.unit && x.major === base.major && x.plan === base.plan && x.execItem === base.execItem).map((x) => x.fundType)),
    accountTypes: (base) => uniq(budgetDetails.filter((x) => x.unit === base.unit && x.major === base.major && x.plan === base.plan && x.execItem === base.execItem && x.fundType === base.fundType).map((x) => x.accountType)),
    expenseNames: (base) => budgetDetails.filter((x) => x.unit === base.unit && x.major === base.major && x.plan === base.plan && x.execItem === base.execItem && x.fundType === base.fundType && x.accountType === base.accountType).map((x) => x.expenseName),
  };
  const selectCascade = (patch) => {
    setForm((old) => {
      let f = { ...old, ...patch };
      if (patch.unit) { f.major = opt.majors(f.unit)[0] || ""; f.plan = opt.plans(f.unit, f.major)[0] || ""; f.execItem = opt.execs(f.unit, f.major, f.plan)[0] || ""; }
      if (patch.major) { f.plan = opt.plans(f.unit, f.major)[0] || ""; f.execItem = opt.execs(f.unit, f.major, f.plan)[0] || ""; }
      if (patch.plan) { f.execItem = opt.execs(f.unit, f.major, f.plan)[0] || ""; }
      if (patch.execItem || patch.plan || patch.major || patch.unit) { f.fundType = opt.fundTypes(f)[0] || "經常門"; }
      if (patch.fundType || patch.execItem || patch.plan || patch.major || patch.unit) { f.accountType = opt.accountTypes(f)[0] || "業務費"; }
      if (patch.accountType || patch.fundType || patch.execItem || patch.plan || patch.major || patch.unit) { f.expenseName = opt.expenseNames(f)[0] || ""; }
      return f;
    });
  };
  const currentLedger = ledger[budgetKey(form)];
  const submitRecord = (e) => {
    e.preventDefault();
    const total = n(form.cert) + n(form.adv) + n(form.actual);
    if (!form.expenseName) return alert("這個分項尚未設定可用預算項目，請先到設定新增。");
    if (!form.docNo.trim() || !form.summary.trim() || total <= 0) return alert("請填文號、摘要，並至少輸入一個金額。");
    if ((currentLedger?.remain || 0) - total < 0 && !confirm("本項預算不足，仍要登帳？")) return;
    if (editingRecordId) {
      setRecords((rs) => rs.map((r) => r.id === editingRecordId ? { ...form, id: editingRecordId, cert: n(form.cert), adv: n(form.adv), actual: n(form.actual), total } : r));
      setEditingRecordId(null);
    } else {
      setRecords((rs) => [{ id: makeId(), ...form, cert: n(form.cert), adv: n(form.adv), actual: n(form.actual), total }, ...rs]);
    }
    setForm((f) => ({ ...f, date: today(), docNo: "", summary: "", cert: "", adv: "", actual: "" }));
  };
  const convert = (id) => setRecords((rs) => rs.map((r) => r.id === id ? { ...r, actual: n(r.actual) + n(r.cert) + n(r.adv), cert: 0, adv: 0, summary: r.summary?.includes("已轉實支") ? r.summary : `${r.summary}（已轉實支）` } : r));
  const addMajor = (e) => { e.preventDefault(); if (!majorForm.major.trim()) return; setMajors((xs) => [...xs, { ...majorForm, major: majorForm.major.trim() }]); setMajorForm((f) => ({ ...f, major: "" })); };
  const addPlan = (e) => { e.preventDefault(); if (!planForm.plan.trim()) return; setPlans((xs) => [...xs, { ...planForm, plan: planForm.plan.trim() }]); setPlanForm((f) => ({ ...f, plan: "" })); };
  const addExec = (e) => { e.preventDefault(); if (!execForm.execItem.trim()) return; setExecItems((xs) => [...xs, { ...execForm, execItem: execForm.execItem.trim() }]); setExecForm((f) => ({ ...f, execItem: "" })); };
  const upsertBudget = (e) => {
    e.preventDefault();
    if (!budgetForm.expenseName.trim()) return alert("請輸入用途項目，例如出席費或一般業務費。");
    const row = { ...budgetForm, expenseName: budgetForm.expenseName.trim(), budget: n(budgetForm.budget) };
    setMajors((xs) => xs.some((x) => k(x.unit, x.major) === k(row.unit, row.major)) ? xs : [...xs, { unit: row.unit, major: row.major }]);
    setPlans((xs) => xs.some((x) => k(x.unit, x.major, x.plan) === k(row.unit, row.major, row.plan)) ? xs : [...xs, { unit: row.unit, major: row.major, plan: row.plan }]);
    setExecItems((xs) => xs.some((x) => k(x.unit, x.major, x.plan, x.execItem) === k(row.unit, row.major, row.plan, row.execItem)) ? xs : [...xs, { unit: row.unit, major: row.major, plan: row.plan, execItem: row.execItem }]);
    setBudgetDetails((xs) => xs.some((x) => budgetKey(x) === budgetKey(row)) ? xs.map((x) => budgetKey(x) === budgetKey(row) ? row : x) : [...xs, row]);
    setBudgetForm((f) => ({ ...f, expenseName: "", budget: "" }));
  };
  const summaryByUnit = units.map((unit) => ({ unit, total: Object.values(ledger).filter((x) => x.unit === unit).reduce((s, x) => s + x.remain, 0) }));
  const officeTotal = summaryByUnit.reduce((s, x) => s + x.total, 0);
  const warnings = { notConverted: records.filter((r) => n(r.cert) > 0 || n(r.adv) > 0), low: Object.values(ledger).filter((x) => x.remain > 0 && x.remain < 10000), negative: Object.values(ledger).filter((x) => x.remain < 0) };
  const exportJson = () => downloadText(`預算控帳備份_${today()}.json`, JSON.stringify({ units, majors, plans, execItems, budgetDetails, records }, null, 2), "application/json;charset=utf-8");
  const exportCsv = () => downloadText(`登帳紀錄_${today()}.csv`, "﻿" + toCsv(records.map((r) => ({ 日期: r.date, 科別: r.unit, 大項: r.major, 計畫: r.plan, 分項執行項目: r.execItem, 經費別: r.fundType, 科目別: r.accountType, 用途項目: r.expenseName, 文號: r.docNo, 承辦人: r.handler, 摘要: r.summary, 簽證數: r.cert, 預付數: r.adv, 實支數: r.actual, 合計: r.total })), ["日期", "科別", "大項", "計畫", "分項執行項目", "經費別", "科目別", "用途項目", "文號", "承辦人", "摘要", "簽證數", "預付數", "實支數", "合計"]), "text/csv;charset=utf-8");

  return <div className="min-h-screen bg-slate-100 p-6 text-slate-900"><div className="mx-auto max-w-7xl space-y-6"><Header tab={tab} setTab={setTab} cloudStatus={cloudStatus} lastSavedAt={lastSavedAt} />
    {tab === "summary" && <Summary officeTotal={officeTotal} summaryByUnit={summaryByUnit} ledger={ledger} />}
    {tab === "entry" && <Entry form={form} setForm={setForm} selectCascade={selectCascade} opt={opt} units={units} currentLedger={currentLedger} submitRecord={submitRecord} records={records} setRecords={setRecords} editingRecordId={editingRecordId} setEditingRecordId={setEditingRecordId} />}
    {tab === "setting" && <Setting data={{ units, majors, plans, execItems, budgetDetails, majorForm, planForm, execForm, budgetForm }} actions={{ setUnits, setMajors, setPlans, setExecItems, setBudgetDetails, setMajorForm, setPlanForm, setExecForm, setBudgetForm, addMajor, addPlan, addExec, upsertBudget, updateEverywhere: (o, nv, field) => updateEverywhere(o, nv, field, setters) }} />}
    {tab === "detail" && <Detail units={units} detailUnit={detailUnit} setDetailUnit={setDetailUnit} majors={majors} plans={plans} execItems={execItems} ledger={ledger} records={records} />}
    {tab === "warning" && <Warning warnings={warnings} convert={convert} />}
    {tab === "data" && <DataPage records={records} budgetDetails={budgetDetails} exportJson={exportJson} exportCsv={exportCsv} />}
  </div></div>;
}

function Header({ tab, setTab, cloudStatus, lastSavedAt }) { return <header className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200 md:flex md:items-center md:justify-between"><div><div className="text-sm font-semibold tracking-widest text-slate-500">COMPREHENSIVE PLANNING DEPARTMENT</div><h1 className="mt-1 text-3xl font-bold">預算控帳系統</h1><p className="mt-2 text-sm text-slate-500">科別 → 大項 → 計畫 → 分項執行項目 → 經費別 → 科目別 → 用途項目。</p><p className="mt-2 text-xs text-slate-500">雲端狀態：{cloudStatus}{lastSavedAt ? `｜最後儲存：${lastSavedAt}` : ""}</p></div><div className="mt-4 flex flex-wrap gap-2 md:mt-0">{["summary:總表", "entry:登帳", "setting:設定", "detail:明細", "warning:經費預警", "data:資料下載"].map((x) => { const [kk, v] = x.split(":"); return <button key={kk} onClick={() => setTab(kk)} className={tab === kk ? activeBtn : normalBtn}>{v}</button>; })}</div></header>; }
function Summary({ officeTotal, summaryByUnit, ledger }) { return <><section className="rounded-3xl bg-slate-950 p-6 text-white"><div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between"><div><h2 className="text-2xl font-bold">總表</h2><p className="mt-1 text-sm text-slate-300">依科別彙整所有大項、計畫與用途項目餘額。</p></div><div className="text-right"><div className="text-sm text-slate-300">處合計剩餘預算</div><div className="text-4xl font-bold text-amber-300">{money(officeTotal)}</div></div></div><div className="mt-6 grid gap-4 md:grid-cols-4">{summaryByUnit.map((x) => <Card key={x.unit} title={x.unit} value={x.total} dark />)}</div></section><section className="card"><h2 className="title">預算明細總覽</h2><BudgetTable rows={Object.values(ledger)} /></section></>; }
function Entry({ form, setForm, selectCascade, opt, units, currentLedger, submitRecord, records, setRecords, editingRecordId, setEditingRecordId }) { return <section className="card"><h2 className="title">登帳</h2><p className="hint">登帳會扣到最細項：經費別＋科目別＋用途項目。</p><form onSubmit={submitRecord} className="gridForm"><Field label="科別"><Select v={form.unit} set={(v) => selectCascade({ unit: v })} list={units} /></Field><Field label="大項"><Select v={form.major} set={(v) => selectCascade({ major: v })} list={opt.majors(form.unit)} /></Field><Field label="計畫"><Select v={form.plan} set={(v) => selectCascade({ plan: v })} list={opt.plans(form.unit, form.major)} /></Field><Field label="分項執行項目"><Select v={form.execItem} set={(v) => selectCascade({ execItem: v })} list={opt.execs(form.unit, form.major, form.plan)} /></Field><Field label="經費別"><Select v={form.fundType} set={(v) => selectCascade({ fundType: v })} list={opt.fundTypes(form).length ? opt.fundTypes(form) : FUND_TYPES} /></Field><Field label="科目別"><Select v={form.accountType} set={(v) => selectCascade({ accountType: v })} list={opt.accountTypes(form).length ? opt.accountTypes(form) : ACCOUNT_TYPES} /></Field><Field label="用途項目"><Select v={form.expenseName} set={(v) => setForm((f) => ({ ...f, expenseName: v }))} list={opt.expenseNames(form)} /><div className="mt-1 text-xs text-slate-500">本項可用：{money(currentLedger?.remain || 0)}／預算：{money(currentLedger?.budget || 0)}</div></Field><Field label="日期"><input className={inputClass} type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} /></Field><Field label="文號"><input className={inputClass} value={form.docNo} onChange={(e) => setForm((f) => ({ ...f, docNo: e.target.value }))} /></Field><Field label="承辦人"><input className={inputClass} value={form.handler} onChange={(e) => setForm((f) => ({ ...f, handler: e.target.value }))} /></Field><Field label="簽證數"><input className={inputClass} type="number" value={form.cert} onChange={(e) => setForm((f) => ({ ...f, cert: e.target.value }))} /></Field><Field label="預付數"><input className={inputClass} type="number" value={form.adv} onChange={(e) => setForm((f) => ({ ...f, adv: e.target.value }))} /></Field><Field label="實支數"><input className={inputClass} type="number" value={form.actual} onChange={(e) => setForm((f) => ({ ...f, actual: e.target.value }))} /></Field><div className="md:col-span-2 xl:col-span-4"><Field label="摘要"><textarea className="min-h-24 w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm" value={form.summary} onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))} /></Field></div><button className="btnDark">{editingRecordId ? "更新登帳" : "送出登帳"}</button>{editingRecordId && <button type="button" onClick={() => { setEditingRecordId(null); setForm((f) => ({ ...f, date: today(), docNo: "", summary: "", cert: "", adv: "", actual: "" })); }} className="btnDanger">取消修改</button>}<button type="button" onClick={() => confirm("確定清除登帳紀錄？") && setRecords([])} className="btnDanger">清除登帳</button></form><Records records={records} editable onEdit={(r) => { setForm({ ...r, cert: String(r.cert || ""), adv: String(r.adv || ""), actual: String(r.actual || "") }); setEditingRecordId(r.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} onDelete={(id) => confirm("確定刪除這筆登帳？") && setRecords((rs) => rs.filter((r) => r.id !== id))} /></section>; }
function Setting({ data, actions }) { const { units, majors, plans, execItems, budgetDetails, majorForm, planForm, execForm, budgetForm } = data; const A = actions; const [edit, setEdit] = useState({ field: "", old: "", value: "" }); const saveEdit = () => { A.updateEverywhere(edit.old, edit.value.trim(), edit.field); setEdit({ field: "", old: "", value: "" }); }; return <section className="card"><h2 className="title">設定</h2><p className="hint">請依序設定：科別、大項、計畫、分項執行項目、細項預算。</p><h3 className="section">一、科別設定</h3><form onSubmit={(e) => { e.preventDefault(); const v = edit.value.trim(); if (v) A.setUnits((xs) => uniq([...xs, v])); setEdit({ field: "", old: "", value: "" }); }} className="gridForm"><Field label="新增科別"><input className={inputClass} value={edit.field === "newUnit" ? edit.value : ""} onChange={(e) => setEdit({ field: "newUnit", old: "", value: e.target.value })} /></Field><button className="btnDark">新增科別</button></form><Table heads={["科別", "操作"]}>{units.map((u) => <tr key={u}><Td>{edit.field === "unit" && edit.old === u ? <input className={inputClass} value={edit.value} onChange={(e) => setEdit((x) => ({ ...x, value: e.target.value }))} /> : u}</Td><Td>{edit.field === "unit" && edit.old === u ? <button className="btnMini" onClick={saveEdit}>儲存</button> : <button className="btnMini" onClick={() => setEdit({ field: "unit", old: u, value: u })}>編輯</button>}<button className="del ml-2" onClick={() => A.setUnits((xs) => xs.filter((x) => x !== u))}>刪除</button></Td></tr>)}</Table><h3 className="section">二、大項設定</h3><form onSubmit={A.addMajor} className="gridForm"><Field label="科別"><Select v={majorForm.unit} set={(v) => A.setMajorForm((f) => ({ ...f, unit: v }))} list={units} /></Field><Field label="大項"><input className={inputClass} value={majorForm.major} onChange={(e) => A.setMajorForm((f) => ({ ...f, major: e.target.value }))} /></Field><button className="btnDark">新增大項</button></form><SimpleRows rows={majors} field="major" edit={edit} setEdit={setEdit} saveEdit={saveEdit} del={(row) => A.setMajors((xs) => xs.filter((x) => k(x.unit, x.major) !== k(row.unit, row.major)))} /><h3 className="section">三、計畫設定</h3><form onSubmit={A.addPlan} className="gridForm"><Field label="科別"><Select v={planForm.unit} set={(v) => A.setPlanForm((f) => ({ ...f, unit: v, major: majors.find((x) => x.unit === v)?.major || "" }))} list={units} /></Field><Field label="大項"><Select v={planForm.major} set={(v) => A.setPlanForm((f) => ({ ...f, major: v }))} list={majors.filter((x) => x.unit === planForm.unit).map((x) => x.major)} /></Field><Field label="計畫"><input className={inputClass} value={planForm.plan} onChange={(e) => A.setPlanForm((f) => ({ ...f, plan: e.target.value }))} /></Field><button className="btnDark">新增計畫</button></form><SimpleRows rows={plans} field="plan" edit={edit} setEdit={setEdit} saveEdit={saveEdit} del={(row) => A.setPlans((xs) => xs.filter((x) => k(x.unit, x.major, x.plan) !== k(row.unit, row.major, row.plan)))} /><h3 className="section">四、分項執行項目設定</h3><form onSubmit={A.addExec} className="gridForm"><Field label="科別"><Select v={execForm.unit} set={(v) => A.setExecForm((f) => ({ ...f, unit: v, major: majors.find((x) => x.unit === v)?.major || "" }))} list={units} /></Field><Field label="大項"><Select v={execForm.major} set={(v) => A.setExecForm((f) => ({ ...f, major: v, plan: plans.find((x) => x.unit === f.unit && x.major === v)?.plan || "" }))} list={majors.filter((x) => x.unit === execForm.unit).map((x) => x.major)} /></Field><Field label="計畫"><Select v={execForm.plan} set={(v) => A.setExecForm((f) => ({ ...f, plan: v }))} list={plans.filter((x) => x.unit === execForm.unit && x.major === execForm.major).map((x) => x.plan)} /></Field><Field label="分項執行項目"><input className={inputClass} value={execForm.execItem} onChange={(e) => A.setExecForm((f) => ({ ...f, execItem: e.target.value }))} /></Field><button className="btnDark">新增分項</button></form><SimpleRows rows={execItems} field="execItem" edit={edit} setEdit={setEdit} saveEdit={saveEdit} del={(row) => A.setExecItems((xs) => xs.filter((x) => k(x.unit, x.major, x.plan, x.execItem) !== k(row.unit, row.major, row.plan, row.execItem)))} /><h3 className="section">五、細項預算設定</h3><form onSubmit={A.upsertBudget} className="gridForm"><BudgetFormFields form={budgetForm} setForm={A.setBudgetForm} units={units} majors={majors} plans={plans} execItems={execItems} /><Field label="經費別"><Select v={budgetForm.fundType} set={(v) => A.setBudgetForm((f) => ({ ...f, fundType: v }))} list={FUND_TYPES} /></Field><Field label="科目別"><Select v={budgetForm.accountType} set={(v) => A.setBudgetForm((f) => ({ ...f, accountType: v }))} list={ACCOUNT_TYPES} /></Field><Field label="用途項目"><input className={inputClass} value={budgetForm.expenseName} onChange={(e) => A.setBudgetForm((f) => ({ ...f, expenseName: e.target.value }))} placeholder="例：出席費、一般業務費" /></Field><Field label="預算數"><input className={inputClass} type="number" value={budgetForm.budget} onChange={(e) => A.setBudgetForm((f) => ({ ...f, budget: e.target.value }))} /></Field><button className="btnDark">新增／更新</button></form><BudgetTable rows={budgetDetails.map((x) => ({ ...x, cert: 0, adv: 0, actual: 0, remain: x.budget }))} editable onLoad={A.setBudgetForm} onDelete={(row) => A.setBudgetDetails((xs) => xs.filter((x) => budgetKey(x) !== budgetKey(row)))} /></section>; }
function BudgetFormFields({ form, setForm, units, majors, plans, execItems }) { return <><Field label="科別"><Select v={form.unit} set={(v) => setForm((f) => ({ ...f, unit: v, major: majors.find((x) => x.unit === v)?.major || "" }))} list={units} /></Field><Field label="大項"><Select v={form.major} set={(v) => setForm((f) => ({ ...f, major: v, plan: plans.find((x) => x.unit === f.unit && x.major === v)?.plan || "" }))} list={majors.filter((x) => x.unit === form.unit).map((x) => x.major)} /></Field><Field label="計畫"><Select v={form.plan} set={(v) => setForm((f) => ({ ...f, plan: v, execItem: execItems.find((x) => x.unit === f.unit && x.major === f.major && x.plan === v)?.execItem || "" }))} list={plans.filter((x) => x.unit === form.unit && x.major === form.major).map((x) => x.plan)} /></Field><Field label="分項執行項目"><Select v={form.execItem} set={(v) => setForm((f) => ({ ...f, execItem: v }))} list={execItems.filter((x) => x.unit === form.unit && x.major === form.major && x.plan === form.plan).map((x) => x.execItem)} /></Field></>; }
function Detail({ units, detailUnit, setDetailUnit, majors, plans, execItems, ledger, records }) { return <section className="card"><div className="md:flex md:items-center md:justify-between"><div><h2 className="title">明細</h2><p className="hint">依科別展開大項、計畫與分項執行項目。</p></div><Select v={detailUnit} set={setDetailUnit} list={units} /></div>{majors.filter((m) => m.unit === detailUnit).map((m) => <div key={m.major} className="mt-6 overflow-hidden rounded-2xl border border-slate-300"><div className="bg-orange-300 px-4 py-3 font-bold">{m.major}</div>{plans.filter((p) => p.unit === m.unit && p.major === m.major).map((p) => <div key={p.plan} className="border-t border-slate-300"><div className="bg-yellow-200 px-4 py-3 font-bold text-blue-800">{p.plan}</div>{uniq([...execItems.filter((e) => e.unit === p.unit && e.major === p.major && e.plan === p.plan).map((e) => e.execItem), ...Object.values(ledger).filter((x) => x.unit === p.unit && x.major === p.major && x.plan === p.plan).map((x) => x.execItem)]).map((execName) => { const rows = Object.values(ledger).filter((x) => x.unit === p.unit && x.major === p.major && x.plan === p.plan && x.execItem === execName); const rs = records.filter((r) => r.unit === p.unit && r.major === p.major && r.plan === p.plan && r.execItem === execName); return <div key={execName} className="border-t border-slate-200 bg-white p-3"><div className="font-bold">{execName}</div><BudgetTable rows={rows} />{rs.length > 0 && <Records records={rs} compact />}</div>; })}</div>)}</div>)}</section>; }
function Warning({ warnings, convert }) { return <section className="card"><h2 className="title">經費預警</h2><div className="mt-4 grid gap-4 md:grid-cols-3"><Warn title="未轉實支" n={warnings.notConverted.length} /><Warn title="低於1萬" n={warnings.low.length} /><Warn title="超支" n={warnings.negative.length} red /></div><h3 className="section">未轉實支</h3><Table heads={["日期", "科別", "計畫", "分項", "用途", "簽證", "預付", "操作"]}>{warnings.notConverted.map((r) => <tr key={r.id}><Td>{r.date}</Td><Td>{r.unit}</Td><Td>{r.plan}</Td><Td>{r.execItem}</Td><Td>{r.expenseName}</Td><TdR>{money(r.cert)}</TdR><TdR>{money(r.adv)}</TdR><Td><button className="btnMini" onClick={() => convert(r.id)}>轉實支</button></Td></tr>)}</Table><h3 className="section">低餘額／超支</h3><BudgetTable rows={[...warnings.negative, ...warnings.low]} /></section>; }
function DataPage({ records, budgetDetails, exportJson, exportCsv }) { return <section className="card"><h2 className="title">資料下載</h2><p className="hint">資料存在本機瀏覽器。建議定期下載 JSON 備份。</p><div className="mt-6 grid gap-4 md:grid-cols-2"><button className="btnDark" onClick={exportJson}>下載完整備份 JSON</button><button className="btnDark" onClick={exportCsv}>下載登帳紀錄 CSV</button></div><div className="mt-6 grid gap-4 md:grid-cols-2"><Warn title="預算細項" n={budgetDetails.length} /><Warn title="登帳筆數" n={records.length} /></div><Records records={records} /></section>; }
function SimpleRows({ rows, field, edit, setEdit, saveEdit, del }) { const heads = field === "major" ? ["科別", "大項", "操作"] : field === "plan" ? ["科別", "大項", "計畫", "操作"] : ["科別", "大項", "計畫", "分項執行項目", "操作"]; return <Table heads={heads}>{rows.map((r) => <tr key={JSON.stringify(r)}><Td>{r.unit}</Td>{field !== "major" && <Td>{r.major}</Td>}{field === "execItem" && <Td>{r.plan}</Td>}<Td>{edit.field === field && edit.old === r[field] ? <input className={inputClass} value={edit.value} onChange={(e) => setEdit((x) => ({ ...x, value: e.target.value }))} /> : r[field]}</Td><Td>{edit.field === field && edit.old === r[field] ? <button className="btnMini" onClick={saveEdit}>儲存</button> : <button className="btnMini" onClick={() => setEdit({ field, old: r[field], value: r[field] })}>編輯</button>}<button className="del ml-2" onClick={() => del(r)}>刪除</button></Td></tr>)}</Table>; }
function BudgetTable({ rows, editable, onLoad, onDelete }) { return <Table heads={["科別", "大項", "計畫", "分項", "經費別", "科目別", "用途項目", "預算", "簽證", "預付", "實支", "餘額", ...(editable ? ["操作"] : [])]}>{rows.map((r) => <tr key={budgetKey(r)}><Td>{r.unit}</Td><Td>{r.major}</Td><Td>{r.plan}</Td><Td>{r.execItem}</Td><Td>{r.fundType}</Td><Td>{r.accountType}</Td><Td>{r.expenseName}</Td><TdR>{money(r.budget)}</TdR><TdR>{money(r.cert)}</TdR><TdR>{money(r.adv)}</TdR><TdR>{money(r.actual)}</TdR><TdR strong warn={r.remain > 0 && r.remain < 10000} danger={r.remain < 0}>{money(r.remain)}</TdR>{editable && <Td><button className="btnMini" onClick={() => onLoad(r)}>帶入</button><button className="del ml-2" onClick={() => onDelete(r)}>刪除</button></Td>}</tr>)}</Table>; }
function Records({ records, compact, editable, onEdit, onDelete }) { return <div className={compact ? "overflow-x-auto" : "mt-8 overflow-x-auto"}>{!compact && <h3 className="mb-3 font-bold">登帳紀錄</h3>}<Table heads={["日期", "科別", "大項", "計畫", "分項", "經費別", "科目別", "用途", "文號", "承辦", "摘要", "簽證", "預付", "實支", "合計", ...(editable ? ["操作"] : [])]}>{records.map((r) => <tr key={r.id}><Td>{r.date}</Td><Td>{r.unit}</Td><Td>{r.major}</Td><Td>{r.plan}</Td><Td>{r.execItem}</Td><Td>{r.fundType}</Td><Td>{r.accountType}</Td><Td>{r.expenseName}</Td><Td>{r.docNo}</Td><Td>{r.handler}</Td><Td>{r.summary}</Td><TdR>{money(r.cert)}</TdR><TdR>{money(r.adv)}</TdR><TdR>{money(r.actual)}</TdR><TdR strong>{money(r.total)}</TdR>{editable && <Td><button className="btnMini" onClick={() => onEdit(r)}>修改</button><button className="del ml-2" onClick={() => onDelete(r.id)}>刪除</button></Td>}</tr>)}</Table></div>; }
function Select({ v, set, list }) { const items = list || []; return <select className={inputClass} value={v || ""} onChange={(e) => set(e.target.value)}>{items.length === 0 && <option value="">尚無可選項目</option>}{items.map((x) => <option key={x}>{x}</option>)}</select>; }
function Table({ heads, children }) { return <div className="mt-4 w-full max-w-full overflow-x-auto rounded-2xl border border-slate-200"><table className="min-w-[1800px] table-auto border-collapse text-sm"><thead><tr className="bg-slate-100 text-left">{heads.map((h) => <Th key={h}>{h}</Th>)}</tr></thead><tbody>{children}</tbody></table></div>; }
function Card({ title, value, dark }) { return <div className={dark ? "rounded-2xl bg-white/10 p-4 ring-1 ring-white/10" : "rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200"}><div className={dark ? "text-sm text-slate-300" : "text-sm text-slate-500"}>{title}</div><div className={dark ? "mt-2 text-2xl font-bold text-white" : "mt-2 text-2xl font-bold"}>{money(value)}</div></div>; }
function Warn({ title, n, red }) { return <div className={`rounded-2xl p-5 ring-1 ${red ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-amber-50 text-amber-700 ring-amber-200"}`}><div className="text-sm font-medium">{title}</div><div className="mt-2 text-3xl font-bold">{n}</div></div>; }
function Field({ label, children }) { return <label className="block"><div className="mb-1.5 text-sm font-semibold text-slate-600">{label}</div>{children}</label>; }
function Th({ children }) { return <th className="whitespace-nowrap border border-slate-200 px-3 py-2 align-top font-semibold">{children}</th>; }
function Td({ children, strong }) { return <td className={`min-w-28 break-words border border-slate-200 px-3 py-2 align-top leading-6 ${strong ? "font-bold" : ""}`}>{children}</td>; }
function TdR({ children, strong, warn, danger }) { return <td className={`min-w-28 whitespace-nowrap border border-slate-200 px-3 py-2 text-right align-top leading-6 ${strong ? "font-bold" : ""} ${danger ? "bg-rose-50 text-rose-700" : warn ? "bg-amber-50 text-amber-700" : ""}`}>{children}</td>; }
const inputClass = "h-11 w-full rounded-2xl border border-slate-300 px-4 text-sm outline-none focus:border-slate-600";
const normalBtn = "rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50";
const activeBtn = "rounded-2xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white";
