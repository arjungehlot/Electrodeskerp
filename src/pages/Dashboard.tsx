import { ReactNode, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Boxes, ClipboardList, IndianRupee, Package, ShoppingCart, TrendingUp, Users, Wallet, ReceiptText, Wrench } from "lucide-react";
import { useStore } from "../store/store";
import { addDays, fdate, inr, inrShort, today } from "../lib/format";
import { balances, buckets, finance, groupSales, inventoryAsOf, liveSales, pendingOrdersAsOf, within } from "../lib/metrics";
import { salePayStatus } from "../lib/logic";
import { Badge, cx, Empty, PageHeader, tints } from "../components/ui";

const COLORS = ["#2563EB", "#16A34A", "#F59E0B", "#7C3AED", "#0891B2", "#DC2626", "#64748B"];
const RANGES: Record<string, number> = { "Last 7 days": 7, "Last 30 days": 30, "Last 90 days": 90, "Last 12 months": 365 };
const axis = { fontSize: 10, fill: "#64748B" };
const tip = { fontSize: 12, borderRadius: 10, border: "1px solid #E2E8F0", boxShadow: "0 8px 24px -10px rgba(15,23,42,.25)" };

function Kpi({ label, value, now, prev, icon: Icon, to, goodWhenDown, vs, tint }: { label: string; value: string; now: number; prev: number; series?: number[]; icon: typeof Users; to: string; goodWhenDown?: boolean; vs: string; tint: number }) {
  const pct = prev ? ((now - prev) / Math.abs(prev)) * 100 : now ? 100 : 0;
  const up = pct >= 0, good = pct === 0 ? null : up !== !!goodWhenDown;
  const t = tints[tint];
  return (
    <Link to={to} title={`${label}: ${value}`} className={cx("group flex min-w-0 items-center gap-3 rounded-xl border bg-gradient-to-br to-white px-3 py-2 shadow-card transition hover:-translate-y-0.5 hover:shadow-md", t.box, "!border-slate-300")}>
      <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm", t.icon)}><Icon size={17} strokeWidth={1.9} /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11.5px] text-slate-500">{label}</p>
        <p className="truncate text-[18px] font-normal leading-tight tracking-tight text-slate-800 tabular-nums">{value}</p>
        <p className="flex items-center gap-1 text-[10.5px] leading-tight text-slate-400">
          <span className={cx("inline-flex items-center rounded-full px-1.5 font-medium", good === null ? "bg-slate-100 text-slate-500" : good ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600")}>{up ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}{Math.abs(pct) > 999 ? "999+" : Math.abs(pct).toFixed(0)}%</span>
          <span className="truncate">{vs.replace("vs ", "")}</span>
        </p>
      </div>
    </Link>
  );
}

const Panel = ({ title, right, children, className }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cx("flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-card", className)}>
    <div className="flex h-8 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-gradient-to-r from-[#F1F6FF] to-white px-3">
      <h2 className="flex min-w-0 items-center gap-2 text-[12.5px] font-medium text-slate-700"><span className="h-3.5 w-1 shrink-0 rounded-full bg-gradient-to-b from-primary to-violet-500" /><span className="truncate">{title}</span></h2>{right}
    </div>
    <div className="min-h-0 flex-1 px-2.5 py-2">{children}</div>
  </section>
);
const short = (s: string) => s.replace("Ready for Dispatch", "Ready").replace("Partially Received", "Partial").replace("Out for Delivery", "In transit");
const Tbl = ({ head, rows, right = [] }: { head: string[]; rows: ReactNode[][]; right?: number[] }) => rows.length ? (
  <div className="scroll-thin -mx-2.5 -my-2 overflow-auto">
    <table className="w-full">
      <thead className="thead"><tr>{head.map((h, i) => <th key={h} className={cx("th !px-3 !py-1.5 !text-[10px]", right.includes(i) && "text-right")}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="row">{r.map((c, j) => <td key={j} className={cx("td !px-3 !py-[7px] !text-[12px]", right.includes(j) && "whitespace-nowrap text-right font-medium tabular-nums")}>{c}</td>)}</tr>)}</tbody>
    </table>
  </div>
) : <Empty />;
const ViewAll = ({ to }: { to: string }) => <Link to={to} className="shrink-0 rounded-md bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary hover:text-white">View all</Link>;
const Two = ({ a, b }: { a: string; b: string }) => <div className="min-w-0 leading-tight"><p className="max-w-[108px] truncate font-normal text-slate-700">{a}</p><p className="text-[10.5px] text-muted">{b}</p></div>;

export default function Dashboard() {
  const { db } = useStore();
  const [range, setRange] = useState("Last 30 days");
  const [custom, setCustom] = useState({ from: addDays(today(), -29), to: today() });
  const [unit, setUnit] = useState<"Daily" | "Weekly" | "Monthly">("Daily");
  const from = range === "Custom" ? custom.from : addDays(today(), 1 - RANGES[range]);
  const to = range === "Custom" ? custom.to : today();

  const kpis = useMemo(() => {
    const t = today(), y = addDays(t, -1);
    const mStart = t.slice(0, 7) + "-01", pmEnd = addDays(mStart, -1), pmStart = pmEnd.slice(0, 7) + "-01";
    const dom = +t.slice(8), sameDayPrev = addDays(pmStart, Math.min(dom, +pmEnd.slice(8)) - 1);
    const month = finance(db, mStart, t), prev = finance(db, pmStart, sameDayPrev);
    const week = Array.from({ length: 8 }, (_, i) => addDays(t, (i - 7) * 4));
    const days = Array.from({ length: 10 }, (_, i) => addDays(t, i - 9));
    const months = buckets(addDays(t, -170), t, "Monthly").map((b) => finance(db, b.from, b.to));
    const inv = inventoryAsOf(db), inv30 = inventoryAsOf(db, addDays(t, -30));
    const bal = balances(db), bal30 = balances(db, addDays(t, -30));
    const invSeries = week.map((d) => inventoryAsOf(db, d));
    const custAt = (d: string) => db.customers.filter((c) => c.createdAt <= d).length;
    const pend = pendingOrdersAsOf(db, t);
    const vm = "vs last month", v30 = "vs 30 days ago";
    return [
      { label: "Today's Sales", value: inr(finance(db, t, t).billed), now: finance(db, t, t).billed, prev: finance(db, y, y).billed, series: days.map((d) => finance(db, d, d).billed), icon: IndianRupee, to: "/invoices", vs: "vs yesterday" },
      { label: "Monthly Sales", value: inr(month.billed), now: month.billed, prev: prev.billed, series: months.map((m) => m.billed), icon: TrendingUp, to: "/reports", vs: vm },
      { label: "Purchases (MTD)", value: inr(month.purchases), now: month.purchases, prev: prev.purchases, series: months.map((m) => m.purchases), icon: ShoppingCart, to: "/purchases", goodWhenDown: true, vs: vm },
      { label: "Gross Profit", value: inr(month.grossProfit), now: month.grossProfit, prev: prev.grossProfit, series: months.map((m) => m.grossProfit), icon: Wallet, to: "/reports", vs: vm },
      { label: "Stock Value", value: inr(inv.value), now: inv.value, prev: inv30.value, series: invSeries.map((x) => x.value), icon: Boxes, to: "/stock", vs: v30 },
      { label: "Products", value: String(db.products.length), now: inv.list.length, prev: inv30.list.length, series: invSeries.map((x) => x.list.length), icon: Package, to: "/products", vs: v30 },
      { label: "Low Stock", value: String(inv.low), now: inv.low, prev: inv30.low, series: invSeries.map((x) => x.low), icon: AlertTriangle, to: "/stock", goodWhenDown: true, vs: v30 },
      { label: "Pending Orders", value: String(pend), now: pend, prev: pendingOrdersAsOf(db, addDays(t, -7)), series: days.map((d) => pendingOrdersAsOf(db, d)), icon: ClipboardList, to: "/orders/pending", goodWhenDown: true, vs: "vs last week" },
      { label: "Customers", value: String(db.customers.length), now: db.customers.length, prev: custAt(addDays(t, -30)), series: week.map(custAt), icon: Users, to: "/customers", vs: v30 },
      { label: "Receivables", value: inr(bal.receivable), now: bal.receivable, prev: bal30.receivable, series: week.map((d) => balances(db, d).receivable), icon: IndianRupee, to: "/outstanding", goodWhenDown: true, vs: v30 },
    ];
  }, [db]);

  const data = useMemo(() => {
    const sales = liveSales(db, from, to);
    const series = buckets(from, to, unit).map((b) => { const f = finance(db, b.from, b.to); return { name: b.label, Sales: f.billed, Purchase: f.purchases, Revenue: f.revenue, "Gross Profit": f.grossProfit }; });
    const product = (id: string) => db.products.find((p) => p.id === id);
    const methods = new Map<string, number>();
    db.payments.filter((p) => p.direction === "in" && p.kind === "payment" && p.method !== "Exchange Credit" && within(p.date, from, to)).forEach((p) => methods.set(p.method, (methods.get(p.method) || 0) + p.amount));
    return {
      series,
      category: groupSales(db, sales, (id) => db.categories.find((c) => c.id === product(id)?.categoryId)?.name || "Other"),
      condition: groupSales(db, sales, (id) => product(id)?.condition || "Other"),
      top: groupSales(db, sales, (id) => product(id)?.name || "Removed product").slice(0, 6),
      methods: [...methods.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    };
  }, [db, from, to, unit]);

  const name = (id: string) => db.customers.find((c) => c.id === id)?.name || "—";
  const low = inventoryAsOf(db).list.filter((x) => x.p.status === "Active" && x.qty <= x.p.minStock).sort((a, b) => a.qty - b.qty);
  const money = (v: number) => inr(v);
  const pie = (rows: { name: string; value: number }[]) => rows.length ? (
    <div className="flex h-full items-center gap-2">
      <div className="h-28 w-28 shrink-0">
        <ResponsiveContainer><PieChart><Pie data={rows} dataKey="value" innerRadius={34} outerRadius={54} paddingAngle={2} cornerRadius={3} isAnimationActive={false}>{rows.map((_, i) => <Cell key={i} fill={COLORS[i % 7]} />)}</Pie><Tooltip formatter={money} contentStyle={tip} /></PieChart></ResponsiveContainer>
      </div>
      <ul className="min-w-0 flex-1 space-y-0.5">{rows.map((r, i) => (
        <li key={r.name} className="flex items-center gap-1.5 text-[11px]" title={`${r.name}: ${inr(r.value)}`}><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: COLORS[i % 7] }} /><span className="flex-1 truncate text-slate-500">{r.name}</span><b className="tabular-nums">{inrShort(r.value)}</b></li>
      ))}</ul>
    </div>
  ) : <Empty title="No sales in this period" hint="Pick a wider date range." />;
  const chart = (el: React.ReactElement) => <div className="h-[132px]"><ResponsiveContainer>{el}</ResponsiveContainer></div>;
  const axes = <><CartesianGrid stroke="#EEF2F7" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={axis} tickLine={false} axisLine={false} minTickGap={14} height={18} /><YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={inrShort} width={46} /><Tooltip formatter={money} contentStyle={tip} /></>;
  const key = (items: [string, string][]) => <div className="flex shrink-0 gap-2 text-[10.5px] font-medium text-slate-500">{items.map(([l, c]) => <span key={l} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span>)}</div>;
  const span = range === "Custom" ? "Custom" : range;

  return (
    <>
      <PageHeader compact title="Dashboard" sub={`${db.settings.business.name} · ${fdate(from)} – ${fdate(to)}`}>
        <div className="flex gap-0.5 rounded-xl border border-line bg-white p-1 shadow-card">
          {[...Object.keys(RANGES), "Custom"].map((r) => (
            <button key={r} onClick={() => setRange(r)} className={cx("rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition", span === r ? "bg-gradient-to-b from-[#3B76F6] to-[#1D4FD7] text-white shadow-btn" : "text-muted hover:bg-slate-100")}>{({ "Last 7 days": "7D", "Last 30 days": "30D", "Last 90 days": "90D", "Last 12 months": "12M" } as Record<string, string>)[r] || r}</button>
          ))}
        </div>
        {range === "Custom" && <>
          <input type="date" className="input !w-36" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} aria-label="From" />
          <input type="date" className="input !w-36" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} aria-label="To" />
        </>}
        <Link to="/pos" className="btn-outline"><ReceiptText size={14} /> Bill</Link>
        <Link to="/purchases/new" className="btn-outline"><ShoppingCart size={14} /> Purchase</Link>
        <Link to="/repairs/new" className="btn-outline"><Wrench size={14} /> Repair</Link>
      </PageHeader>
      <div className="mb-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">{kpis.map((k, i) => <Kpi key={k.label} {...k} tint={[0, 1, 3, 1, 2, 4, 5, 3, 4, 5][i]} />)}</div>
      <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-12">
        <Panel title="Sales Overview" className="xl:col-span-5" right={
          <div className="inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5">{(["Daily", "Weekly", "Monthly"] as const).map((u) => <button key={u} onClick={() => setUnit(u)} className={cx("rounded-md px-2 py-0.5 text-[10.5px] font-semibold", unit === u ? "bg-white text-primary shadow-sm" : "text-muted")}>{u}</button>)}</div>}>
          {chart(<AreaChart data={data.series} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563EB" stopOpacity={0.35} /><stop offset="100%" stopColor="#2563EB" stopOpacity={0} /></linearGradient></defs>{axes}<Area type="monotone" isAnimationActive={false} dataKey="Sales" stroke="#2563EB" strokeWidth={2.2} fill="url(#g)" /></AreaChart>)}
        </Panel>
        <Panel title="Sales vs Purchase" className="xl:col-span-4" right={key([["Sales", "#2563EB"], ["Purchase", "#F59E0B"]])}>
          {chart(<BarChart data={data.series} barGap={0} barCategoryGap="12%" margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>{axes}<Bar isAnimationActive={false} dataKey="Sales" fill="#2563EB" radius={[4, 4, 0, 0]} /><Bar isAnimationActive={false} dataKey="Purchase" fill="#F59E0B" radius={[4, 4, 0, 0]} /></BarChart>)}
        </Panel>
        <Panel title="Category-wise Sales" className="xl:col-span-3">{pie(data.category)}</Panel>
        <Panel title="Revenue Trends" className="xl:col-span-3" right={key([["Revenue", "#7C3AED"], ["Profit", "#059669"]])}>
          {chart(<LineChart data={data.series} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>{axes}<Line type="monotone" isAnimationActive={false} dataKey="Revenue" stroke="#7C3AED" strokeWidth={2} dot={false} /><Line type="monotone" isAnimationActive={false} dataKey="Gross Profit" stroke="#059669" strokeWidth={2} dot={false} /></LineChart>)}
        </Panel>
        <Panel title="Product Condition" className="xl:col-span-3">{pie(data.condition)}</Panel>
        <Panel title="Payment Methods" className="xl:col-span-3">{pie(data.methods)}</Panel>
        <Panel title="Top Selling Products" className="xl:col-span-3">
          {data.top.length ? data.top.map((p, i) => (
            <div key={p.name} className="mb-1 last:mb-0" title={`${p.qty} sold`}>
              <div className="flex justify-between gap-2 text-[11px]"><span className="truncate font-medium">{p.name}</span><b className="shrink-0 tabular-nums">{inrShort(p.value)}</b></div>
              <div className="mt-0.5 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${(p.value / data.top[0].value) * 100}%`, background: COLORS[i % 7] }} /></div>
            </div>
          )) : <Empty />}
        </Panel>
        <Panel title="Recent Sales" className="xl:col-span-6" right={<ViewAll to="/invoices" />}>
          <Tbl head={["Invoice", "Customer", "Date", "Amount", "Status"]} right={[3]} rows={[...db.sales].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map((s) => [<span className="text-primary">{s.no}</span>, name(s.customerId), <span className="text-muted">{fdate(s.date)}</span>, inr(s.total), <Badge>{salePayStatus(db, s)}</Badge>])} />
        </Panel>
        <Panel title="Recent Orders" className="xl:col-span-6" right={<ViewAll to="/orders" />}>
          <Tbl head={["Order", "Customer", "Date", "Amount", "Status"]} right={[3]} rows={[...db.orders].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map((o) => [<span className="text-primary">{o.no}</span>, name(o.customerId), <span className="text-muted">{fdate(o.date)}</span>, inr(o.total), <Badge>{o.status}</Badge>])} />
        </Panel>
        <Panel title="Recent Purchases" className="xl:col-span-6" right={<ViewAll to="/purchases" />}>
          <Tbl head={["PO No.", "Supplier", "Date", "Amount", "Status"]} right={[3]} rows={[...db.purchases].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map((p) => [<span className="text-primary">{p.no}</span>, db.suppliers.find((s) => s.id === p.supplierId)?.company || "—", <span className="text-muted">{fdate(p.date)}</span>, inr(p.total), <Badge>{p.status}</Badge>])} />
        </Panel>
        <Panel title="Low Stock Alerts" className="xl:col-span-6" right={<ViewAll to="/stock" />}>
          <Tbl head={["Product", "Condition", "Min", "In stock", "Level"]} right={[2, 3]} rows={low.slice(0, 5).map(({ p, qty }) => [p.name, <span className="text-muted">{p.condition}</span>, p.minStock, <b className={qty ? "font-medium text-warning" : "font-medium text-danger"}>{qty}</b>, <Badge>{qty ? "Low Stock" : "Out of Stock"}</Badge>])} />
        </Panel>
        <Panel title="Recent Payments" className="xl:col-span-7" right={<ViewAll to="/payments" />}>
          <Tbl head={["Date", "Party", "Method", "Type", "Amount"]} right={[4]} rows={[...db.payments].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map((p) => [fdate(p.date), <span className="font-normal text-slate-700">{(p.partyType === "customer" ? name(p.partyId) : db.suppliers.find((s) => s.id === p.partyId)?.company) || "—"}</span>, p.method, <Badge>{p.direction === "in" ? "Received" : "Paid"}</Badge>, <span className={p.direction === "in" ? "text-success" : "text-danger"}>{p.direction === "in" ? "+" : "−"}{inr(p.amount)}</span>])} />
        </Panel>
        <Panel title="Recent Activities" className="md:col-span-2 xl:col-span-5">
          <Tbl head={["Date", "Activity"]} rows={db.activities.slice(0, 5).map((a) => [<span className="whitespace-nowrap text-muted">{fdate(a.date)}</span>, <span className="font-normal text-slate-700">{a.text}</span>])} />
        </Panel>
      </div>
    </>
  );
}
