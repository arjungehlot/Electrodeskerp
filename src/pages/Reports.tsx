import { useState } from "react";
import { Download, FileText, Search } from "lucide-react";
import { useStore } from "../store/store";
import { addDays, fdate, inr, toCSV, today } from "../lib/format";
import { balances, buckets, finance, groupSales, liveSales, within } from "../lib/metrics";
import { stockMap } from "../lib/logic";
import { calcBill } from "../lib/gst";
import { reportDoc, toPDF } from "../lib/docs";
import { cx, DataTable, PageHeader, Select } from "../components/ui";
import type { DB } from "../lib/types";

type Cell = string | number;
interface Report { head: string[]; rows: Cell[][]; money: number[]; total?: number[]; noDate?: boolean; noCategory?: boolean }

const NAMES = ["Daily Sales", "Monthly Sales", "Purchase", "GST Summary", "Stock", "Inventory Valuation", "Profit & Loss", "Product-wise Sales", "Category-wise Sales", "Brand-wise Sales", "Supplier-wise Purchase", "Customer-wise Sales", "Outstanding", "Payment Collection", "Returns", "Repair Revenue"];
const BY_CATEGORY = ["Daily Sales", "Monthly Sales", "Stock", "Inventory Valuation", "Product-wise Sales", "Category-wise Sales", "Brand-wise Sales", "Customer-wise Sales"];

function build(db: DB, name: string, from: string, to: string, cat: string): Report {
  const prod = (id: string) => db.products.find((p) => p.id === id);
  const inCat = (id: string) => !cat || prod(id)?.categoryId === cat;
  const cname = (id?: string) => db.categories.find((c) => c.id === id)?.name || "Other";
  // with a category filter, keep only that category's lines of each invoice
  const sales = liveSales(db, from, to).map((s) => {
    if (!cat) return s;
    const rows = calcBill(s.items, { billDiscount: s.billDiscount, inclusive: s.inclusive, interState: s.interState }).rows;
    const keep = s.items.map((i, x) => ({ i, r: rows[x] })).filter((x) => inCat(x.i.productId));
    const sum = (k: "taxable" | "cgst" | "sgst" | "igst" | "total") => keep.reduce((t, x) => t + x.r[k], 0);
    return { ...s, items: keep.map((x) => x.i), taxable: sum("taxable"), cgst: sum("cgst"), sgst: sum("sgst"), igst: sum("igst"), total: sum("total") };
  }).filter((s) => s.items.length);
  const party = (id: string) => db.customers.find((c) => c.id === id)?.name || db.suppliers.find((c) => c.id === id)?.company || "—";
  const agg = (list: typeof sales) => [list.length, list.reduce((t, s) => t + s.items.reduce((a, i) => a + i.qty, 0), 0), list.reduce((t, s) => t + s.taxable, 0), list.reduce((t, s) => t + s.cgst + s.sgst + s.igst, 0), list.reduce((t, s) => t + s.total, 0)];
  const byPeriod = (unit: "Daily" | "Monthly"): Report => {
    const start = from > "0000" ? from : sales.reduce((m, s) => (s.date < m ? s.date : m), today()).slice(0, 10);
    return { head: [unit === "Daily" ? "Date" : "Month", "Invoices", "Units", "Taxable", "GST", "Total"], money: [3, 4, 5], total: [1, 2, 3, 4, 5],
      rows: buckets(start, to < "9999" ? to : today(), unit).reverse().map((b) => [unit === "Daily" ? fdate(b.from) : b.label, ...agg(sales.filter((s) => within(s.date, b.from, b.to)))]).filter((r) => r[1]) };
  };
  const grouped = (label: string, key: (id: string) => string): Report => ({ head: [label, "Units sold", "Sales value"], money: [2], total: [1, 2], rows: groupSales(db, sales, key).map((g) => [g.name, g.qty, g.value]) });
  const stock = stockMap(db);
  const items = db.products.filter((p) => !cat || p.categoryId === cat);

  switch (name) {
    case "Daily Sales": return byPeriod("Daily");
    case "Monthly Sales": return byPeriod("Monthly");
    case "Purchase": return { head: ["PO", "Date", "Supplier", "Status", "Taxable", "GST", "Total"], money: [4, 5, 6], total: [4, 5, 6], noCategory: true,
      rows: db.purchases.filter((p) => !["Draft", "Cancelled"].includes(p.status) && within(p.date, from, to)).map((p) => [p.no, fdate(p.date), party(p.supplierId), p.status, p.taxable, p.gst, p.total]) };
    case "GST Summary": {
      const map = new Map<string, number[]>();
      liveSales(db, from, to).forEach((s) => calcBill(s.items, { billDiscount: s.billDiscount, inclusive: s.inclusive, interState: s.interState }).rows.forEach((r, x) => {
        const k = `Sales (output) ${s.items[x].gstRate}%`, e = map.get(k) || [0, 0, 0, 0];
        map.set(k, [e[0] + r.taxable, e[1] + r.cgst, e[2] + r.sgst, e[3] + r.igst]);
      }));
      db.returns.filter((r) => r.type === "sale" && r.status === "Approved" && r.resolution !== "Replacement" && within(r.date, from, to)).forEach((r) => {
        const s = db.sales.find((x) => x.id === r.refId)!;
        r.items.forEach((i) => {
          const k = `Less: sales returns ${s.items.find((x) => x.productId === i.productId)?.gstRate}%`, e = map.get(k) || [0, 0, 0, 0], tax = i.amount - i.taxable;
          map.set(k, [e[0] - i.taxable, e[1] - (s.interState ? 0 : tax / 2), e[2] - (s.interState ? 0 : tax / 2), e[3] - (s.interState ? tax : 0)]);
        });
      });
      db.purchases.filter((p) => ["Received", "Completed"].includes(p.status) && within(p.date, from, to)).forEach((p) => {
        const inter = db.suppliers.find((s) => s.id === p.supplierId)?.state !== db.settings.business.state;
        p.items.forEach((i) => {
          const k = `Purchases (input) ${i.gstRate}%`, t = i.qty * i.rate - i.discount, tax = (t * i.gstRate) / 100, e = map.get(k) || [0, 0, 0, 0];
          map.set(k, [e[0] + t, e[1] + (inter ? 0 : tax / 2), e[2] + (inter ? 0 : tax / 2), e[3] + (inter ? tax : 0)]);
        });
      });
      return { head: ["Particulars", "Taxable", "CGST", "SGST", "IGST", "Total GST"], money: [1, 2, 3, 4, 5], noCategory: true,
        rows: [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([k, e]) => [k, e[0], e[1], e[2], e[3], e[1] + e[2] + e[3]]) };
    }
    case "Stock": return { head: ["SKU", "Product", "Category", "Condition", "Available", "Minimum"], money: [], total: [4], noDate: true, rows: items.map((p) => [p.sku, p.name, cname(p.categoryId), p.condition, stock.get(p.id) || 0, p.minStock]) };
    case "Inventory Valuation": return { head: ["Product", "Category", "Qty", "Unit cost", "Cost value", "Selling value"], money: [3, 4, 5], total: [2, 4, 5], noDate: true,
      rows: items.filter((p) => stock.get(p.id)).map((p) => [p.name, cname(p.categoryId), stock.get(p.id)!, p.purchasePrice, stock.get(p.id)! * p.purchasePrice, stock.get(p.id)! * p.sellingPrice]) };
    case "Profit & Loss": {
      const f = finance(db, from, to);
      return { head: ["Particulars", "Amount"], money: [1], noCategory: true, rows: [["Sales revenue (excluding GST)", f.revenue], ["Less: cost of goods sold", -f.cogs], ["Gross profit", f.grossProfit], ["Add: repair service income", f.repair], ["Less: operating expenses", -f.expenses], ["Net profit", f.netProfit], ["Memo: GST collected (not income)", f.outputGst], ["Memo: purchases in period", f.purchases]] };
    }
    case "Product-wise Sales": return grouped("Product", (id) => prod(id)?.name || "Removed");
    case "Category-wise Sales": return grouped("Category", (id) => cname(prod(id)?.categoryId));
    case "Brand-wise Sales": return grouped("Brand", (id) => prod(id)?.brand || "Other");
    case "Supplier-wise Purchase": return { head: ["Supplier", "Orders", "Purchase value"], money: [2], total: [1, 2], noCategory: true,
      rows: db.suppliers.map((s) => { const l = db.purchases.filter((p) => p.supplierId === s.id && !["Draft", "Cancelled"].includes(p.status) && within(p.date, from, to)); return [s.company, l.length, l.reduce((t, p) => t + p.total, 0)]; }).filter((r) => r[1]) };
    case "Customer-wise Sales": return { head: ["Customer", "Invoices", "Units", "Sales value"], money: [3], total: [1, 2, 3],
      rows: db.customers.map((c) => { const a = agg(sales.filter((s) => s.customerId === c.id)); return [c.name, a[0], a[1], a[4]]; }).filter((r) => r[1]).sort((a, b) => (b[3] as number) - (a[3] as number)) };
    case "Outstanding": {
      const b = balances(db);
      return { head: ["Type", "Party", "Phone", "Outstanding"], money: [3], noDate: true, noCategory: true,
        rows: [...b.customers.filter((x) => x.balance > 0.5).map((x) => ["Receivable", x.party.name, x.party.phone, x.balance]), ...b.suppliers.filter((x) => x.balance > 0.5).map((x) => ["Payable", x.party.company, x.party.phone, x.balance])] };
    }
    case "Payment Collection": return { head: ["Receipt", "Date", "Customer", "Method", "Amount"], money: [4], total: [4], noCategory: true,
      rows: db.payments.filter((p) => p.partyType === "customer" && p.method !== "Exchange Credit" && within(p.date, from, to)).map((p) => [p.no, fdate(p.date), party(p.partyId), p.method, p.kind === "refund" ? -p.amount : p.amount]) };
    case "Returns": return { head: ["Return", "Date", "Type", "Against", "Party", "Status", "Value"], money: [6], total: [6], noCategory: true,
      rows: db.returns.filter((r) => within(r.date, from, to)).map((r) => [r.no, fdate(r.date), r.type === "sale" ? "Sales" : "Purchase", r.refNo, party(r.partyId), r.status, r.amount]) };
    default: return { head: ["Job", "Completed", "Customer", "Device", "Technician", "Revenue"], money: [5], total: [5], noCategory: true,
      rows: db.repairs.filter((r) => r.status === "Delivered" && within(r.completedAt, from, to)).map((r) => [r.no, fdate(r.completedAt), party(r.customerId), `${r.brand} ${r.model}`, r.technician, r.finalCost || r.estimate]) };
  }
}

export default function Reports() {
  const { db } = useStore();
  const [name, setName] = useState(NAMES[0]);
  const [from, setFrom] = useState(addDays(today(), -29));
  const [to, setTo] = useState(today());
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const catOn = BY_CATEGORY.includes(name);
  const r = build(db, name, from || "0000", to || "9999", catOn ? cat : "");
  const rows = r.rows.filter((row) => !q || row.some((c) => String(c).toLowerCase().includes(q.toLowerCase())));
  const show = (c: Cell, i: number) => (r.money.includes(i) ? inr(c as number, 2) : String(c));
  const totals = (r.total || []).map((i) => [r.head[i], (() => { const s = rows.reduce((t, row) => t + (row[i] as number), 0); return r.money.includes(i) ? inr(s, 2) : String(s); })()] as [string, string]);
  const period = r.noDate ? `As on ${fdate(today())}` : `${from ? fdate(from) : "Start"} to ${to ? fdate(to) : "Today"}`;
  const numeric = r.head.map((_, i) => i).filter((i) => rows.length && typeof rows[0][i] === "number");
  const pdf = () => toPDF(reportDoc(db, `${name} Report`, period, r.head, rows.map((row) => row.map(show)), numeric, totals)).save(`${name.toLowerCase().replace(/\W+/g, "-")}-report.pdf`);
  return (
    <>
      <PageHeader title="Reports & Analytics" sub={`${name} · ${period}`}>
        <button className="btn-outline" onClick={() => toCSV(`${name.toLowerCase().replace(/\W+/g, "-")}.csv`, r.head, rows.map((row) => row.map((c) => (typeof c === "number" ? +c.toFixed(2) : c))))}><Download size={14} /> CSV</button>
        <button className="btn-primary" onClick={pdf}><FileText size={14} /> PDF</button>
      </PageHeader>
      <div className="grid gap-3 lg:grid-cols-[200px_1fr]">
        <div className="card scroll-thin flex h-fit gap-1 overflow-x-auto p-1.5 lg:flex-col">
          {NAMES.map((n) => <button key={n} onClick={() => { setName(n); setQ(""); }} className={cx("whitespace-nowrap rounded px-2.5 py-1.5 text-left text-[13px] font-medium", name === n ? "bg-primary-soft text-primary" : "text-slate-600 hover:bg-slate-50")}>{n}</button>)}
        </div>
        <div className="min-w-0 [&_td]:whitespace-nowrap">
          <div className="card mb-3 flex flex-wrap items-center gap-2 p-2">
            {!r.noDate && <>
              <input type="date" className="input !w-36" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
              <input type="date" className="input !w-36" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
              <button className="btn-outline btn-sm" onClick={() => { setFrom(""); setTo(""); }}>All time</button>
              <button className="btn-outline btn-sm" onClick={() => { setFrom(today().slice(0, 7) + "-01"); setTo(today()); }}>This month</button>
            </>}
            {catOn && <Select className="!w-48" placeholder="All categories" value={cat} onChange={setCat} options={db.categories.map((c) => ({ value: c.id, label: c.name }))} />}
            <div className="relative min-w-[160px] flex-1"><Search size={14} className="absolute left-2.5 top-2.5 text-muted" /><input className="input !pl-8" placeholder="Search in report…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </div>
          {!!totals.length && <div className="mb-3 flex flex-wrap gap-2">{totals.map(([k, v]) => <div key={k} className="card px-3 py-2"><p className="text-[11px] text-muted">{k.startsWith("Total") ? "Grand total" : `Total ${k.toLowerCase()}`}</p><p className="text-base font-semibold tabular-nums">{v}</p></div>)}</div>}
          <DataTable key={name} pageSize={15} rows={rows.map((cells, i) => ({ id: String(i), cells }))} search="Filter rows…"
            columns={r.head.map((h, i) => ({ header: h, value: (x: { cells: Cell[] }) => x.cells[i], render: (x: { cells: Cell[] }) => show(x.cells[i], i), right: numeric.includes(i) }))} />
        </div>
      </div>
    </>
  );
}
