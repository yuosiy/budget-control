 import React, { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
const CLOUD_ROW_ID = "main";

const DEFAULT_UNITS = ["規劃及管考科", "資訊管理科", "民族法制科", "國際事務科"];
const FUND_TYPES = ["經常門", "資本門"];
const USE_TYPES = [
  "業務費－一般業務費",
  "業務費－出席費",
  "業務費－兼職酬金",
  "業務費－短程車資",
  "業務費－媒體宣傳費",
  "業務費－印刷費",
  "業務費－膳費",
  "設備費",
  "獎補助費",
  "出差旅費",
];

const DEFAULT_BUDGETS = [
  {
    id: "b-1",
    unit: "規劃及管考科",
    subject: "01規劃原住民族政策",
    detail: "法規會及訴願審議委員會兼任委員兼職費",
    subDetail: "兼任委員11人及法規會兼任委員8人兼職酬金",
    fundType: "經常門",
    useType: "業務費－兼職酬金",
    budget: 160000,
  },
  {
    id: "b-2",
    unit: "規劃及管考科",
    subject: "01規劃原住民族政策",
    detail: "辦理原住民族日活動所需經費",
    subDetail: "",
    fundType: "經常門",
    useType: "業務費－媒體宣傳費",
    budget: 200000,
  },
  {
    id: "b-3",
    unit: "資訊管理科",
    subject: "02行政資訊",
    detail: "資訊相關系統及軟硬體設施維護費",
    subDetail: "",
    fundType: "資本門",
    useType: "設備費",
    budget: 9654000,
  },
];

const money = (v) => `NT$ ${Number(v || 0).toLocaleString("zh-TW")}`;
const pct = (used, budget) => {
  if (!budget || Number(budget) === 0) return "0.00%";
  return `${((Number(used || 0) / Number(budget)) * 100).toFixed(2)}%`;
};
const today = () => new Date().toISOString().slice(0, 10);
const id = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
const num = (v) => Number(v || 0);
const uniq = (xs) => [...new Set(xs.filter((x) => x !== undefined && x !== null))];
const usedAmount = (entry) => (num(entry.actualAmount) > 0 ? num(entry.actualAmount) : num(entry.certAmount));
const load = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};
const csvCell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
const toCsv = (rows, heads) => [heads.map(csvCell).join(","), ...rows.map((r) => heads.map((h) => csvCell(r[h])).join(","))].join("\n");
const downloadText = (filename, text, type = "text/plain;charset=utf-8") => {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};
const budgetPath = (b) =>
  [b.unit, b.subject, b.detail, b.subDetail, b.fundType, b.useType].filter(Boolean).join(" › ");

function normalizeCloud(raw) {
  if (!raw || Object.keys(raw).length === 0) return null;

  if (Array.isArray(raw.budgets)) {
    return {
      budgets: raw.budgets.map((b) => ({ ...b, id: b.id || id(), budget: num(b.budget) })),
      entries: Array.isArray(raw.entries) ? raw.entries : [],
      units: Array.isArray(raw.units) ? raw.units : DEFAULT_UNITS,
      useTypes: Array.isArray(raw.useTypes) ? raw.useTypes : USE_TYPES,
    };
  }

  if (Array.isArray(raw.budgetDetails)) {
    const budgets = raw.budgetDetails.map((b, index) => ({
      id: b.id || `m-${index}-${Date.now()}`,
      unit: b.unit || "",
      subject: b.major || "",
      detail: b.plan || "",
      subDetail: b.execItem || "",
      fundType: b.fundType || "經常門",
      useType: `${b.accountType || ""}${b.expenseName ? `－${b.expenseName}` : ""}` || "業務費－一般業務費",
      budget: num(b.budget),
    }));

    const entries = Array.isArray(raw.records)
      ? raw.records.map((r) => {
          const useType = `${r.accountType || ""}${r.expenseName ? `－${r.expenseName}` : ""}` || "業務費－一般業務費";
          const matched = budgets.find(
            (b) =>
              b.unit === (r.unit || "") &&
              b.subject === (r.major || "") &&
              b.detail === (r.plan || "") &&
              b.subDetail === (r.execItem || "") &&
              b.fundType === (r.fundType || "經常門") &&
              b.useType === useType
          );

          return {
            id: r.id || id(),
            budgetId: matched?.id || budgets[0]?.id || "",
            date: r.date || today(),
            docNo: r.docNo || "",
            handler: r.handler || "",
            certAmount: num(r.cert),
            advanceAmount: num(r.adv),
            actualAmount: num(r.actual),
            reason: r.summary || "",
          };
        })
      : [];

    return { budgets, entries, units: Array.isArray(raw.units) ? raw.units : DEFAULT_UNITS, useTypes: Array.isArray(raw.useTypes) ? raw.useTypes : USE_TYPES };
  }

  return null;
}

function buildLedger(budgets, entries) {
  return budgets.map((b) => {
    const related = entries.filter((e) => e.budgetId === b.id);
    const used = related.reduce((s, e) => s + usedAmount(e), 0);
    const budget = num(b.budget);
    const remain = budget - used;
    return {
      ...b,
      budget,
      used,
      remain,
      rate: budget ? (used / budget) * 100 : 0,
      status: remain <= 0 ? "已用罄" : budget > 0 && remain / budget <= 0.1 ? "低於10%" : "正常",
    };
  });
}

function sumRows(rows) {
  const budget = rows.reduce((s, r) => s + num(r.budget), 0);
  const used = rows.reduce((s, r) => s + num(r.used), 0);
  return { budget, used, remain: budget - used, rate: budget ? (used / budget) * 100 : 0 };
}

function buildDetailHierarchy(ledger) {
  const subjects = new Map();

  ledger.forEach((row) => {
    const subjectKey = [row.unit, row.subject].join("__");
    if (!subjects.has(subjectKey)) {
      subjects.set(subjectKey, {
        unit: row.unit,
        subject: row.subject,
        rows: [],
        details: new Map(),
      });
    }

    const subject = subjects.get(subjectKey);
    subject.rows.push(row);

    const detailKey = [row.unit, row.subject, row.detail].join("__");
    if (!subject.details.has(detailKey)) {
      subject.details.set(detailKey, {
        unit: row.unit,
        subject: row.subject,
        detail: row.detail,
        rows: [],
      });
    }

    subject.details.get(detailKey).rows.push(row);
  });

  return [...subjects.values()].map((subject) => {
    const subjectSum = sumRows(subject.rows);
    return {
      ...subject,
      ...subjectSum,
      details: [...subject.details.values()].map((detail) => ({
        ...detail,
        ...sumRows(detail.rows),
      })),
    };
  });
}

function summarizeFundRows(rows) {
  const currentRows = rows.filter((r) => r.fundType === "經常門");
  const capitalRows = rows.filter((r) => r.fundType === "資本門");
  const current = sumRows(currentRows);
  const capital = sumRows(capitalRows);
  const total = sumRows(rows);
  return { current, capital, total };
}

export default function BudgetControlDashboard() {
  const [tab, setTab] = useState("home");
  const isReadOnly = new URLSearchParams(window.location.search).get("view") === "1" || window.location.pathname.includes("/view");
  const [units, setUnits] = useState(() => load("budget-v2-units", DEFAULT_UNITS));
  const [budgets, setBudgets] = useState(() => load("budget-v2-budgets", DEFAULT_BUDGETS));
  const [entries, setEntries] = useState(() => load("budget-v2-entries", []));
  const [useTypes, setUseTypes] = useState(() => load("budget-v2-use-types", USE_TYPES));
  const [cloudStatus, setCloudStatus] = useState(supabase ? "準備連線雲端" : "未設定 Supabase");
  const [lastSavedAt, setLastSavedAt] = useState("");
  const cloudLoadedRef = useRef(false);
  const saveTimerRef = useRef(null);

  const [budgetForm, setBudgetForm] = useState({
    id: "",
    unit: units[0] || "",
    subject: "",
    detail: "",
    subDetail: "",
    fundType: "經常門",
    useType: "業務費－一般業務費",
    budget: "",
    newUnit: "",
  });
  const [useTypeForm, setUseTypeForm] = useState({ oldName: "", name: "" });

  const [entryForm, setEntryForm] = useState({
    id: "",
    budgetId: budgets[0]?.id || "",
    date: today(),
    docNo: "",
    handler: "",
    certAmount: "",
    advanceAmount: "",
    actualAmount: "",
    reason: "",
  });

  useEffect(() => save("budget-v2-units", units), [units]);
  useEffect(() => save("budget-v2-budgets", budgets), [budgets]);
  useEffect(() => save("budget-v2-entries", entries), [entries]);
  useEffect(() => save("budget-v2-use-types", useTypes), [useTypes]);

  const payload = useMemo(() => ({ units, budgets, entries, useTypes, version: 2 }), [units, budgets, entries, useTypes]);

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

      const remote = normalizeCloud(data?.data);

      if (remote) {
        setUnits(remote.units || DEFAULT_UNITS);
        setBudgets(remote.budgets?.length ? remote.budgets : DEFAULT_BUDGETS);
        setEntries(remote.entries || []);
        setUseTypes(remote.useTypes || USE_TYPES);
        setCloudStatus("已載入雲端資料");
      } else {
        if (isReadOnly) {
          setCloudStatus("雲端尚無資料，檢視模式不會初始化資料");
        } else {
          setCloudStatus("雲端尚無資料，正在以本機資料初始化…");
          const localPayload = { units, budgets, entries, useTypes, version: 2 };
          const { error: initError } = await supabase
            .from("budget_app_data")
            .upsert({ id: CLOUD_ROW_ID, data: localPayload, updated_at: new Date().toISOString() });

          if (initError) {
            setCloudStatus(`雲端初始化失敗：${initError.message}`);
          } else {
            setCloudStatus("已將本機資料初始化到雲端");
            setLastSavedAt(new Date().toLocaleString("zh-TW"));
          }
        }
      }

      cloudLoadedRef.current = true;
    };

    loadCloud();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isReadOnly || !supabase || !cloudLoadedRef.current) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setCloudStatus("正在自動儲存…");

    saveTimerRef.current = setTimeout(async () => {
      const { error } = await supabase
        .from("budget_app_data")
        .upsert({ id: CLOUD_ROW_ID, data: payload, updated_at: new Date().toISOString() });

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
  }, [payload]);

  const ledger = useMemo(() => buildLedger(budgets, entries), [budgets, entries]);
  const office = useMemo(() => sumRows(ledger), [ledger]);
  const byUnit = useMemo(
    () =>
      units.map((unit) => {
        const rows = ledger.filter((r) => r.unit === unit);
        return { unit, ...sumRows(rows) };
      }),
    [units, ledger]
  );

  const selectedBudget = budgets.find((b) => b.id === entryForm.budgetId);

  const saveBudget = (e) => {
    e.preventDefault();
    if (!budgetForm.unit || !budgetForm.subject || !budgetForm.detail || !budgetForm.fundType || !budgetForm.useType) {
      alert("請至少填寫科別、歲出科目、歲出提要明細、門別、用途別。");
      return;
    }

    const row = {
      ...budgetForm,
      id: budgetForm.id || id(),
      budget: num(budgetForm.budget),
    };
    delete row.newUnit;

    setUnits((xs) => (xs.includes(row.unit) ? xs : [...xs, row.unit]));
    setBudgets((xs) => (xs.some((b) => b.id === row.id) ? xs.map((b) => (b.id === row.id ? row : b)) : [...xs, row]));
    setBudgetForm((f) => ({ ...f, id: "", detail: "", subDetail: "", budget: "" }));
  };

  const saveEntry = (e) => {
    e.preventDefault();
    if (!entryForm.budgetId) {
      alert("請先選擇經費。");
      return;
    }
    if (!entryForm.docNo.trim() || !entryForm.reason.trim()) {
      alert("請填文號及支出事由。");
      return;
    }
    if (num(entryForm.certAmount) + num(entryForm.actualAmount) <= 0) {
      alert("簽證數或實支數至少要填一個。");
      return;
    }

    const row = {
      ...entryForm,
      id: entryForm.id || id(),
      certAmount: num(entryForm.certAmount),
      advanceAmount: num(entryForm.advanceAmount),
      actualAmount: num(entryForm.actualAmount),
    };

    setEntries((xs) => (xs.some((x) => x.id === row.id) ? xs.map((x) => (x.id === row.id ? row : x)) : [row, ...xs]));
    setEntryForm((f) => ({
      ...f,
      id: "",
      date: today(),
      docNo: "",
      handler: "",
      certAmount: "",
      advanceAmount: "",
      actualAmount: "",
      reason: "",
    }));
  };

  const exportSummaryCsv = () => {
    const rows = [
      { 層級: "處合計", 科別: "", 預算金額: office.budget, 累計數: office.used, 剩餘金額: office.remain, 執行率: pct(office.used, office.budget) },
      ...byUnit.map((u) => ({ 層級: "科別", 科別: u.unit, 預算金額: u.budget, 累計數: u.used, 剩餘金額: u.remain, 執行率: pct(u.used, u.budget) })),
    ];
    downloadText(`首頁統計_${today()}.csv`, "\uFEFF" + toCsv(rows, ["層級", "科別", "預算金額", "累計數", "剩餘金額", "執行率"]), "text/csv;charset=utf-8");
  };

  const exportDetailCsv = () => {
    const rows = entries.map((e) => {
      const b = budgets.find((x) => x.id === e.budgetId) || {};
      const led = ledger.find((x) => x.id === b.id);
      return {
        科別: b.unit,
        歲出科目: b.subject,
        歲出提要明細: b.detail,
        歲出提要明細項下: b.subDetail,
        門別: b.fundType,
        用途別: b.useType,
        預算數: b.budget,
        累計數: usedAmount(e),
        剩餘金額: led?.remain ?? "",
        執行率: pct(led?.used, b.budget),
        日期: e.date,
        文號: e.docNo,
        承辦人: e.handler,
        簽證數: e.certAmount,
        預付數: e.advanceAmount,
        實支數: e.actualAmount,
        支出事由: e.reason,
      };
    });
    downloadText(
      `明細支出_${today()}.csv`,
      "\uFEFF" +
        toCsv(rows, [
          "科別",
          "歲出科目",
          "歲出提要明細",
          "歲出提要明細項下",
          "門別",
          "用途別",
          "預算數",
          "累計數",
          "剩餘金額",
          "執行率",
          "日期",
          "文號",
          "承辦人",
          "簽證數",
          "預付數",
          "實支數",
          "支出事由",
        ]),
      "text/csv;charset=utf-8"
    );
  };

  const exportJson = () => downloadText(`預算控帳備份_${today()}.json`, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");

  return (
    <div className="min-h-screen w-full bg-slate-100 p-3 text-slate-900 md:p-6">
      <div className="w-full max-w-none space-y-6">
        <Header tab={tab} setTab={setTab} cloudStatus={cloudStatus} lastSavedAt={lastSavedAt} isReadOnly={isReadOnly} />
        {tab === "home" && <Home office={office} byUnit={byUnit} ledger={ledger} />}
        {!isReadOnly && tab === "setting" && (
          <Setting
            units={units}
            setUnits={setUnits}
            budgets={budgets}
            setBudgets={setBudgets}
            budgetForm={budgetForm}
            setBudgetForm={setBudgetForm}
            saveBudget={saveBudget}
            useTypes={useTypes}
            setUseTypes={setUseTypes}
            useTypeForm={useTypeForm}
            setUseTypeForm={setUseTypeForm}
          />
        )}
        {!isReadOnly && tab === "entry" && (
          <Entry
            budgets={budgets}
            ledger={ledger}
            entries={entries}
            setEntries={setEntries}
            entryForm={entryForm}
            setEntryForm={setEntryForm}
            saveEntry={saveEntry}
            selectedBudget={selectedBudget}
          />
        )}
        {tab === "detail" && <Detail units={units} ledger={ledger} />}
        {tab === "warning" && <Warning ledger={ledger} />}
        {tab === "data" && (
          <DataPage
            office={office}
            entries={entries}
            budgets={budgets}
            exportSummaryCsv={exportSummaryCsv}
            exportDetailCsv={exportDetailCsv}
            exportJson={exportJson}
          />
        )}
      </div>
    </div>
  );
}

function Header({ tab, setTab, cloudStatus, lastSavedAt, isReadOnly }) {
  const tabs = isReadOnly
    ? [
        ["home", "首頁"],
        ["detail", "明細"],
        ["warning", "經費預警"],
        ["data", "資料下載"],
      ]
    : [
        ["home", "首頁"],
        ["entry", "登帳"],
        ["detail", "明細"],
        ["setting", "設定經費"],
        ["warning", "經費預警"],
        ["data", "資料下載"],
      ];
  return (
    <header className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200 md:flex md:items-center md:justify-between">
      <div>
        <div className="text-sm font-semibold tracking-widest text-slate-500">BUDGET CONTROL</div>
        <h1 className="mt-1 text-3xl font-bold">預算控帳系統{isReadOnly ? "｜檢視模式" : ""}</h1>
        <p className="mt-2 text-sm text-slate-500">{isReadOnly ? "僅供檢視與下載，不能新增、修改或刪除資料。" : "首頁統計、設定經費、登帳扣預算、明細、預警與資料下載。"}</p>
        <p className="mt-2 text-xs text-slate-500">
          雲端狀態：{cloudStatus}
          {lastSavedAt ? `｜最後儲存：${lastSavedAt}` : ""}
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 md:mt-0">
        {tabs.map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} className={tab === key ? activeBtn : normalBtn}>
            {label}
          </button>
        ))}
      </div>
    </header>
  );
}

function Home({ office, byUnit, ledger }) {
  return (
    <>
      <section className="rounded-3xl bg-slate-950 p-6 text-white">
        <div className="grid gap-4 md:grid-cols-4">
          <Card title="處預算金額" value={office.budget} dark />
          <Card title="處累計數" value={office.used} dark />
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/10">
            <div className="text-sm text-slate-300">處執行率</div>
            <div className="mt-2 text-2xl font-bold text-white">{pct(office.used, office.budget)}</div>
          </div>
          <Card title="處剩餘金額" value={office.remain} dark />
        </div>
      </section>

      <section className="card">
        <h2 className="title">各科總覽</h2>
        <Table heads={["科別", "預算金額", "累計數", "剩餘金額", "執行率"]}>
          {byUnit.map((u) => (
            <tr key={u.unit}>
              <Td strong>{u.unit}</Td>
              <TdR>{money(u.budget)}</TdR>
              <TdR>{money(u.used)}</TdR>
              <TdR warn={u.remain > 0 && u.budget > 0 && u.remain / u.budget <= 0.1} danger={u.remain <= 0}>
                {u.remain <= 0 ? "已用罄" : money(u.remain)}
              </TdR>
              <TdR>{pct(u.used, u.budget)}</TdR>
            </tr>
          ))}
        </Table>
      </section>

    </>
  );
}

function Setting({ units, setUnits, budgets, setBudgets, budgetForm, setBudgetForm, saveBudget, useTypes, setUseTypes, useTypeForm, setUseTypeForm }) {
  return (
    <section className="card">
      <h2 className="title">設定經費</h2>
      <p className="hint">層級：科別 → 歲出科目 → 歲出提要明細 → 歲出提要明細項下 → 門別 → 用途別 → 預算數。</p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const unit = budgetForm.newUnit?.trim();
          if (unit && !units.includes(unit)) setUnits([...units, unit]);
          setBudgetForm((f) => ({ ...f, unit: unit || f.unit, newUnit: "" }));
        }}
        className="mt-6 grid gap-4 md:grid-cols-2"
      >
        <Field label="新增科別">
          <input className={inputClass} value={budgetForm.newUnit || ""} onChange={(e) => setBudgetForm((f) => ({ ...f, newUnit: e.target.value }))} />
        </Field>
        <button className="btnDark">新增科別</button>
      </form>

      <form onSubmit={saveBudget} className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Field label="科別">
          <Select v={budgetForm.unit} set={(v) => setBudgetForm((f) => ({ ...f, unit: v }))} list={units} />
        </Field>
        <Field label="歲出科目">
          <input className={inputClass} value={budgetForm.subject} onChange={(e) => setBudgetForm((f) => ({ ...f, subject: e.target.value }))} />
        </Field>
        <Field label="歲出提要明細">
          <input className={inputClass} value={budgetForm.detail} onChange={(e) => setBudgetForm((f) => ({ ...f, detail: e.target.value }))} />
        </Field>
        <Field label="歲出提要明細項下">
          <input className={inputClass} value={budgetForm.subDetail} onChange={(e) => setBudgetForm((f) => ({ ...f, subDetail: e.target.value }))} placeholder="沒有則留空" />
        </Field>
        <Field label="門別">
          <Select v={budgetForm.fundType} set={(v) => setBudgetForm((f) => ({ ...f, fundType: v }))} list={FUND_TYPES} />
        </Field>
        <Field label="用途別">
          <input className={inputClass} value={budgetForm.useType} onChange={(e) => setBudgetForm((f) => ({ ...f, useType: e.target.value }))} list="use-types" />
          <datalist id="use-types">
            {useTypes.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </Field>
        <Field label="預算數">
          <input className={inputClass} type="number" value={budgetForm.budget} onChange={(e) => setBudgetForm((f) => ({ ...f, budget: e.target.value }))} />
        </Field>
        <button className="btnDark">{budgetForm.id ? "更新經費" : "新增經費"}</button>
      </form>


      <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="text-lg font-bold">用途別設定</h3>
        <p className="mt-1 text-sm text-slate-500">可新增、修改或刪除用途別；修改名稱會同步更新既有經費設定。</p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const name = useTypeForm.name.trim();
            if (!name) return alert("請輸入用途別名稱。");

            if (useTypeForm.oldName) {
              setUseTypes((xs) => xs.map((x) => (x === useTypeForm.oldName ? name : x)));
              setBudgets((xs) => xs.map((b) => ({ ...b, useType: b.useType === useTypeForm.oldName ? name : b.useType })));
            } else {
              setUseTypes((xs) => (xs.includes(name) ? xs : [...xs, name]));
            }

            setBudgetForm((f) => ({ ...f, useType: name }));
            setUseTypeForm({ oldName: "", name: "" });
          }}
          className="mt-4 grid gap-4 md:grid-cols-2"
        >
          <Field label={useTypeForm.oldName ? "修改用途別" : "新增用途別"}>
            <input
              className={inputClass}
              value={useTypeForm.name}
              onChange={(e) => setUseTypeForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="例：業務費－委辦費"
            />
          </Field>
          <button className="btnDark">{useTypeForm.oldName ? "更新用途別" : "新增用途別"}</button>
          {useTypeForm.oldName && (
            <button type="button" className="btnDanger" onClick={() => setUseTypeForm({ oldName: "", name: "" })}>
              取消修改
            </button>
          )}
        </form>

        <Table heads={["用途別", "操作"]}>
          {useTypes.map((name) => (
            <tr key={name}>
              <Td>{name}</Td>
              <Td>
                <button className="btnMini" onClick={() => setUseTypeForm({ oldName: name, name })}>
                  修改
                </button>
                <button
                  className="del ml-2"
                  onClick={() => {
                    if (budgets.some((b) => b.useType === name)) {
                      alert("此用途別已有經費使用，請先修改相關經費設定後再刪除。");
                      return;
                    }
                    if (confirm("確定刪除此用途別？")) setUseTypes((xs) => xs.filter((x) => x !== name));
                  }}
                >
                  刪除
                </button>
              </Td>
            </tr>
          ))}
        </Table>
      </div>

      <BudgetTable
        rows={buildLedger(budgets, [])}
        editable
        onEdit={(row) => setBudgetForm({ ...row, newUnit: "" })}
        onDelete={(row) => confirm("確定刪除此經費設定？") && setBudgets(budgets.filter((b) => b.id !== row.id))}
      />
    </section>
  );
}

function Entry({ budgets, ledger, entries, setEntries, entryForm, setEntryForm, saveEntry, selectedBudget }) {
  const selectedLedger = ledger.find((x) => x.id === entryForm.budgetId);
  const current = selectedBudget || budgets[0] || {};

  const chooseBudget = (criteria) => {
    const found = budgets.find((b) => Object.entries(criteria).every(([key, value]) => b[key] === value));
    setEntryForm((f) => ({ ...f, budgetId: found?.id || "" }));
  };

  const unitList = uniq(budgets.map((b) => b.unit));
  const subjectList = uniq(budgets.filter((b) => b.unit === current.unit).map((b) => b.subject));
  const detailList = uniq(budgets.filter((b) => b.unit === current.unit && b.subject === current.subject).map((b) => b.detail));
  const subDetailList = uniq(
    budgets
      .filter((b) => b.unit === current.unit && b.subject === current.subject && b.detail === current.detail)
      .map((b) => b.subDetail || "")
  );
  const fundTypeList = uniq(
    budgets
      .filter(
        (b) =>
          b.unit === current.unit &&
          b.subject === current.subject &&
          b.detail === current.detail &&
          (b.subDetail || "") === (current.subDetail || "")
      )
      .map((b) => b.fundType)
  );
  const useTypeList = uniq(
    budgets
      .filter(
        (b) =>
          b.unit === current.unit &&
          b.subject === current.subject &&
          b.detail === current.detail &&
          (b.subDetail || "") === (current.subDetail || "") &&
          b.fundType === current.fundType
      )
      .map((b) => b.useType)
  );

  return (
    <section className="card">
      <h2 className="title">登帳</h2>
      <p className="hint">先依序選擇科別、歲出科目、歲出提要明細、門別及用途別；不用再從一長串經費名稱裡找。累計數：有實支數時以實支數為準，沒有實支數時以簽證數為準。</p>

      <form onSubmit={saveEntry} className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Field label="科別">
          <Select v={current.unit || ""} set={(v) => chooseBudget({ unit: v })} list={unitList} />
        </Field>
        <Field label="歲出科目">
          <Select v={current.subject || ""} set={(v) => chooseBudget({ unit: current.unit, subject: v })} list={subjectList} />
        </Field>
        <Field label="歲出提要明細">
          <Select v={current.detail || ""} set={(v) => chooseBudget({ unit: current.unit, subject: current.subject, detail: v })} list={detailList} />
        </Field>
        <Field label="歲出提要明細項下">
          <select
            className={inputClass}
            value={current.subDetail || ""}
            onChange={(e) =>
              chooseBudget({
                unit: current.unit,
                subject: current.subject,
                detail: current.detail,
                subDetail: e.target.value,
              })
            }
          >
            {subDetailList.length === 0 && <option value="">尚無可選項目</option>}
            {subDetailList.map((x) => (
              <option key={x || "__blank"} value={x}>
                {x || "無"}
              </option>
            ))}
          </select>
        </Field>
        <Field label="門別">
          <Select
            v={current.fundType || ""}
            set={(v) =>
              chooseBudget({
                unit: current.unit,
                subject: current.subject,
                detail: current.detail,
                subDetail: current.subDetail || "",
                fundType: v,
              })
            }
            list={fundTypeList}
          />
        </Field>
        <Field label="用途別">
          <Select
            v={current.useType || ""}
            set={(v) =>
              chooseBudget({
                unit: current.unit,
                subject: current.subject,
                detail: current.detail,
                subDetail: current.subDetail || "",
                fundType: current.fundType,
                useType: v,
              })
            }
            list={useTypeList}
          />
          {selectedBudget && (
            <div className="mt-1 text-xs text-slate-500">
              預算：{money(selectedBudget.budget)}｜累計：{money(selectedLedger?.used || 0)}｜剩餘：
              {selectedLedger?.remain <= 0 ? "已用罄" : money(selectedLedger?.remain || 0)}
            </div>
          )}
        </Field>

        <Field label="日期">
          <input className={inputClass} type="date" value={entryForm.date} onChange={(e) => setEntryForm((f) => ({ ...f, date: e.target.value }))} />
        </Field>
        <Field label="文號">
          <input className={inputClass} value={entryForm.docNo} onChange={(e) => setEntryForm((f) => ({ ...f, docNo: e.target.value }))} />
        </Field>
        <Field label="承辦人">
          <input className={inputClass} value={entryForm.handler} onChange={(e) => setEntryForm((f) => ({ ...f, handler: e.target.value }))} />
        </Field>
        <Field label="簽證數">
          <input className={inputClass} type="number" value={entryForm.certAmount} onChange={(e) => setEntryForm((f) => ({ ...f, certAmount: e.target.value }))} />
        </Field>
        <Field label="預付數">
          <input className={inputClass} type="number" value={entryForm.advanceAmount} onChange={(e) => setEntryForm((f) => ({ ...f, advanceAmount: e.target.value }))} />
        </Field>
        <Field label="實支數">
          <input className={inputClass} type="number" value={entryForm.actualAmount} onChange={(e) => setEntryForm((f) => ({ ...f, actualAmount: e.target.value }))} />
        </Field>
        <div className="md:col-span-2 xl:col-span-3">
          <Field label="支出事由">
            <textarea className="min-h-24 w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm" value={entryForm.reason} onChange={(e) => setEntryForm((f) => ({ ...f, reason: e.target.value }))} />
          </Field>
        </div>
        <button className="btnDark">{entryForm.id ? "更新登帳" : "新增登帳"}</button>
        {entryForm.id && (
          <button
            type="button"
            className="btnDanger"
            onClick={() => setEntryForm({ id: "", budgetId: budgets[0]?.id || "", date: today(), docNo: "", handler: "", certAmount: "", advanceAmount: "", actualAmount: "", reason: "" })}
          >
            取消修改
          </button>
        )}
      </form>

      <EntryTable entries={entries} budgets={budgets} onEdit={(e) => setEntryForm({ ...e })} onDelete={(rowId) => confirm("確定刪除這筆登帳？") && setEntries(entries.filter((e) => e.id !== rowId))} />
    </section>
  );
}

function Detail({ units, ledger }) {
  const hierarchy = buildDetailHierarchy(ledger);

  return (
    <section className="card">
      <h2 className="title">明細</h2>
      <p className="hint">橘底為歲出科目，黃底為歲出提要明細；下方彙整經常門與資本門。</p>

      {units.map((unit) => {
        const subjects = hierarchy.filter((x) => x.unit === unit);
        if (subjects.length === 0) return null;

        return (
          <div key={unit} className="mt-6 space-y-5">
            <div className="text-lg font-bold">{unit}</div>

            {subjects.map((subject) => (
              <div key={`${subject.unit}-${subject.subject}`} className="overflow-hidden rounded-2xl border border-slate-300 bg-white">
                <div className="bg-orange-300 px-4 py-3 font-bold">
                  {subject.subject}
                  <span className="ml-4 text-sm font-medium text-slate-700">
                    預算 {money(subject.budget)}｜累計 {money(subject.used)}｜剩餘 {subject.remain <= 0 ? "已用罄" : money(subject.remain)}｜執行率 {pct(subject.used, subject.budget)}
                  </span>
                </div>

                {subject.details.map((detail) => {
                  const fund = summarizeFundRows(detail.rows);

                  return (
                    <div key={`${detail.unit}-${detail.subject}-${detail.detail}`} className="border-t border-slate-300">
                      <div className="bg-yellow-200 px-4 py-3 font-bold text-blue-800">
                        {detail.detail}
                        <span className="ml-4 text-sm font-medium text-slate-700">
                          預算 {money(detail.budget)}｜累計 {money(detail.used)}｜剩餘 {detail.remain <= 0 ? "已用罄" : money(detail.remain)}｜執行率 {pct(detail.used, detail.budget)}
                        </span>
                      </div>

                      <Table
                        heads={[
                          "門別",
                          "預算金額",
                          "累計數",
                          "剩餘金額",
                          "執行率",
                        ]}
                      >
                        <tr>
                          <Td strong>經常門</Td>
                          <TdR>{money(fund.current.budget)}</TdR>
                          <TdR>{money(fund.current.used)}</TdR>
                          <TdR
                            warn={fund.current.remain > 0 && fund.current.budget > 0 && fund.current.remain / fund.current.budget <= 0.1}
                            danger={fund.current.remain <= 0 && fund.current.budget > 0}
                          >
                            {fund.current.budget > 0 && fund.current.remain <= 0 ? "已用罄" : money(fund.current.remain)}
                          </TdR>
                          <TdR>{pct(fund.current.used, fund.current.budget)}</TdR>
                        </tr>
                        <tr>
                          <Td strong>資本門</Td>
                          <TdR>{money(fund.capital.budget)}</TdR>
                          <TdR>{money(fund.capital.used)}</TdR>
                          <TdR
                            warn={fund.capital.remain > 0 && fund.capital.budget > 0 && fund.capital.remain / fund.capital.budget <= 0.1}
                            danger={fund.capital.remain <= 0 && fund.capital.budget > 0}
                          >
                            {fund.capital.budget > 0 && fund.capital.remain <= 0 ? "已用罄" : money(fund.capital.remain)}
                          </TdR>
                          <TdR>{pct(fund.capital.used, fund.capital.budget)}</TdR>
                        </tr>
                        <tr>
                          <Td strong>合計</Td>
                          <TdR strong>{money(fund.total.budget)}</TdR>
                          <TdR strong>{money(fund.total.used)}</TdR>
                          <TdR
                            strong
                            warn={fund.total.remain > 0 && fund.total.budget > 0 && fund.total.remain / fund.total.budget <= 0.1}
                            danger={fund.total.remain <= 0 && fund.total.budget > 0}
                          >
                            {fund.total.budget > 0 && fund.total.remain <= 0 ? "已用罄" : money(fund.total.remain)}
                          </TdR>
                          <TdR strong>{pct(fund.total.used, fund.total.budget)}</TdR>
                        </tr>
                      </Table>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        );
      })}
    </section>
  );
}

function Warning({ ledger }) {
  const rows = ledger.filter((r) => r.status !== "正常");
  return (
    <section className="card">
      <h2 className="title">經費預警</h2>
      <p className="hint">剩餘低於 10% 預警；剩餘小於等於 0 顯示已用罄。</p>
      <BudgetTable rows={rows} />
    </section>
  );
}

function DataPage({ office, entries, budgets, exportSummaryCsv, exportDetailCsv, exportJson }) {
  return (
    <section className="card">
      <h2 className="title">資料下載</h2>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <button className="btnDark" onClick={exportSummaryCsv}>下載首頁統計 CSV</button>
        <button className="btnDark" onClick={exportDetailCsv}>下載明細支出 CSV</button>
        <button className="btnDark" onClick={exportJson}>下載完整 JSON 備份</button>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Card title="處預算金額" value={office.budget} />
        <Card title="處累計數" value={office.used} />
        <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
          <div className="text-sm text-slate-500">處執行率</div>
          <div className="mt-2 text-2xl font-bold">{pct(office.used, office.budget)}</div>
        </div>
      </div>
      <EntryTable entries={entries} budgets={budgets} />
    </section>
  );
}

function BudgetTable({ rows, editable, onEdit, onDelete }) {
  return (
    <Table heads={["科別", "歲出科目", "歲出提要明細", "歲出提要明細項下", "門別", "用途別", "預算數", "累計數", "執行率", "剩餘金額", "狀態", ...(editable ? ["操作"] : [])]}>
      {rows.map((r) => (
        <tr key={r.id}>
          <Td>{r.unit}</Td>
          <Td>{r.subject}</Td>
          <Td>{r.detail}</Td>
          <Td>{r.subDetail || "—"}</Td>
          <Td>{r.fundType}</Td>
          <Td>{r.useType}</Td>
          <TdR>{money(r.budget)}</TdR>
          <TdR>{money(r.used || 0)}</TdR>
          <TdR>{pct(r.used || 0, r.budget)}</TdR>
          <TdR warn={r.status === "低於10%"} danger={r.status === "已用罄"}>{r.status === "已用罄" ? "已用罄" : money(r.remain)}</TdR>
          <Td>{r.status}</Td>
          {editable && (
            <Td>
              <button className="btnMini" onClick={() => onEdit(r)}>修改</button>
              <button className="del ml-2" onClick={() => onDelete(r)}>刪除</button>
            </Td>
          )}
        </tr>
      ))}
    </Table>
  );
}

function EntryTable({ entries, budgets, onEdit, onDelete }) {
  return (
    <Table heads={["日期", "科別", "歲出科目", "歲出提要明細", "歲出提要明細項下", "門別", "用途別", "文號", "承辦人", "簽證數", "預付數", "實支數", "累計數", "支出事由", ...(onEdit ? ["操作"] : [])]}>
      {entries.map((e) => {
        const b = budgets.find((x) => x.id === e.budgetId) || {};
        return (
          <tr key={e.id}>
            <Td>{e.date}</Td>
            <Td>{b.unit}</Td>
            <Td>{b.subject}</Td>
            <Td>{b.detail}</Td>
            <Td>{b.subDetail || "—"}</Td>
            <Td>{b.fundType}</Td>
            <Td>{b.useType}</Td>
            <Td>{e.docNo}</Td>
            <Td>{e.handler}</Td>
            <TdR>{money(e.certAmount)}</TdR>
            <TdR>{money(e.advanceAmount)}</TdR>
            <TdR>{money(e.actualAmount)}</TdR>
            <TdR strong>{money(usedAmount(e))}</TdR>
            <Td>{e.reason}</Td>
            {onEdit && (
              <Td>
                <button className="btnMini" onClick={() => onEdit(e)}>修改</button>
                <button className="del ml-2" onClick={() => onDelete(e.id)}>刪除</button>
              </Td>
            )}
          </tr>
        );
      })}
    </Table>
  );
}

function Select({ v, set, list }) {
  const items = list || [];
  return (
    <select className={inputClass} value={v || ""} onChange={(e) => set(e.target.value)}>
      {items.length === 0 && <option value="">尚無可選項目</option>}
      {items.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
}

function Table({ heads, children }) {
  return (
    <div className="mt-4 w-full max-w-full overflow-x-auto rounded-2xl border border-slate-200">
      <table className="w-full table-fixed border-collapse text-xs md:text-sm">
        <thead>
          <tr className="bg-slate-100 text-left">
            {heads.map((h) => (
              <Th key={h}>{h}</Th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Card({ title, value, dark }) {
  return (
    <div className={dark ? "rounded-2xl bg-white/10 p-4 ring-1 ring-white/10" : "rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200"}>
      <div className={dark ? "text-sm text-slate-300" : "text-sm text-slate-500"}>{title}</div>
      <div className={dark ? "mt-2 text-2xl font-bold text-white" : "mt-2 text-2xl font-bold"}>{money(value)}</div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <div className="mb-1.5 text-sm font-semibold text-slate-600">{label}</div>
      {children}
    </label>
  );
}

function Th({ children }) {
  return <th className="break-words border border-slate-200 px-2 py-2 align-top font-semibold">{children}</th>;
}

function Td({ children, strong }) {
  return <td className={`break-words border border-slate-200 px-2 py-2 align-top leading-5 ${strong ? "font-bold" : ""}`}>{children}</td>;
}

function TdR({ children, strong, warn, danger }) {
  return (
    <td className={`break-words border border-slate-200 px-2 py-2 text-right align-top leading-5 ${strong ? "font-bold" : ""} ${danger ? "bg-rose-50 text-rose-700" : warn ? "bg-amber-50 text-amber-700" : ""}`}>
      {children}
    </td>
  );
}

const inputClass = "h-11 w-full rounded-2xl border border-slate-300 px-4 text-sm outline-none focus:border-slate-600";
const normalBtn = "rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50";
const activeBtn = "rounded-2xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white";
