// Read-only aggregations shared by the dashboard, accounts and reports.
import { addDays, daysBetween, round2, today } from "./format";
import { creditNotes, ledger, stockMap } from "./logic";
import type { DB, Sale } from "./types";

export const within = (d: string, from: string, to: string) => d.slice(0, 10) >= from && d.slice(0, 10) <= to;
export const liveSales = (db: DB, from = "0000", to = "9999") => db.sales.filter((s) => s.status !== "Cancelled" && within(s.date, from, to));
export const approvedSaleReturns = (db: DB, from: string, to: string) =>
  db.returns.filter((r) => r.type === "sale" && r.status === "Approved" && r.resolution !== "Replacement" && within(r.date, from, to));

/** Revenue is net of GST; GST, cost and expenses are reported separately. */
export function finance(db: DB, from: string, to: string) {
  const sales = liveSales(db, from, to), rets = approvedSaleReturns(db, from, to);
  const sum = <T,>(a: T[], f: (x: T) => number) => round2(a.reduce((t, x) => t + f(x), 0));
  const billed = sum(sales, (s) => s.total) - sum(rets, (r) => r.amount);
  const revenue = round2(sum(sales, (s) => s.taxable) - sum(rets, (r) => sum(r.items, (i) => i.taxable)));
  const outputGst = round2(sum(sales, (s) => s.cgst + s.sgst + s.igst) - sum(rets, (r) => r.amount - sum(r.items, (i) => i.taxable)));
  // purchase prices include GST; strip it so margin compares like with like
  const exGst = (s: { items: { cost: number; qty: number; gstRate: number }[] }) => sum(s.items, (i) => (i.cost * i.qty * 100) / (100 + i.gstRate));
  const returnedCost = sum(rets.filter((r) => r.restock === "Resalable"), (r) => sum(r.items, (i) => (i.cost * 100) / (100 + (db.products.find((p) => p.id === i.productId)?.gstRate || 0))));
  const cogs = round2(sum(sales, exGst) - returnedCost);
  const repair = sum(db.repairs.filter((r) => r.status === "Delivered" && within(r.completedAt, from, to)), (r) => r.finalCost || r.estimate);
  const expenses = sum(db.expenses.filter((e) => within(e.date, from, to)), (e) => e.amount);
  const purchases = db.purchases.filter((p) => !["Draft", "Cancelled"].includes(p.status) && within(p.date, from, to));
  const cash = db.payments.filter((p) => p.method !== "Exchange Credit" && within(p.date, from, to));
  const flow = (dir: "in" | "out") => sum(cash.filter((p) => p.direction === dir), (p) => p.amount);
  const grossProfit = round2(revenue - cogs);
  return { billed, revenue, outputGst, cogs, grossProfit, repair, expenses, netProfit: round2(grossProfit + repair - expenses),
    purchases: sum(purchases, (p) => p.total), purchaseGst: sum(purchases, (p) => p.gst), collections: flow("in"), outflow: flow("out") };
}

export function balances(db: DB, asOf = today()) {
  const cut: DB = asOf >= today() ? db : {
    ...db,
    sales: db.sales.filter((s) => s.date.slice(0, 10) <= asOf), payments: db.payments.filter((p) => p.date.slice(0, 10) <= asOf),
    purchases: db.purchases.filter((p) => p.date <= asOf), returns: db.returns.filter((r) => r.date.slice(0, 10) <= asOf),
    repairs: db.repairs.filter((r) => (r.completedAt || r.date).slice(0, 10) <= asOf),
  };
  const last = (t: "customer" | "supplier", id: string) => { const l = ledger(cut, t, id); return l.length ? l[l.length - 1].balance : 0; };
  const customers = db.customers.map((c) => ({ id: c.id, party: c, balance: last("customer", c.id) }));
  const suppliers = db.suppliers.map((c) => ({ id: c.id, party: c, balance: last("supplier", c.id) }));
  return { customers, suppliers,
    receivable: customers.reduce((t, x) => t + Math.max(x.balance, 0), 0),
    payable: suppliers.reduce((t, x) => t + Math.max(x.balance, 0), 0) };
}

/** Stock quantity and cost value, optionally rewound to an earlier date using stock movements. */
export function inventoryAsOf(db: DB, asOf = today()) {
  const now = stockMap(db);
  db.movements.forEach((m) => { if (m.date.slice(0, 10) > asOf) now.set(m.productId, (now.get(m.productId) || 0) - m.qty); });
  const list = db.products.filter((p) => p.createdAt <= asOf).map((p) => ({ p, qty: Math.max(now.get(p.id) || 0, 0) }));
  return { list, value: list.reduce((t, x) => t + x.qty * x.p.purchasePrice, 0), low: list.filter((x) => x.p.status === "Active" && x.qty <= x.p.minStock).length };
}

export const pendingOrdersAsOf = (db: DB, asOf: string) =>
  db.orders.filter((o) => {
    const last = [...o.history].reverse().find((h) => h.date.slice(0, 10) <= asOf);
    return last && !["Dispatched", "Delivered", "Cancelled"].includes(last.status);
  }).length;

export function buckets(from: string, to: string, unit: "Daily" | "Weekly" | "Monthly") {
  const out: { label: string; from: string; to: string }[] = [];
  const label = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", o);
  if (unit === "Monthly") {
    let m = from.slice(0, 7);
    while (m <= to.slice(0, 7)) {
      const [y, mo] = m.split("-").map(Number);
      const next = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
      out.push({ label: label(m + "-01", { month: "short", year: "2-digit" }), from: m + "-01" < from ? from : m + "-01", to: addDays(next + "-01", -1) > to ? to : addDays(next + "-01", -1) });
      m = next;
    }
  } else {
    const step = unit === "Weekly" ? 7 : 1;
    for (let end = to; end >= from && daysBetween(from, end) >= 0; end = addDays(end, -step)) {
      const start = addDays(end, 1 - step);
      out.unshift({ label: label(start < from ? from : start, { day: "2-digit", month: "short" }), from: start < from ? from : start, to: end });
    }
  }
  return out;
}

export function groupSales(db: DB, sales: Sale[], key: (productId: string) => string) {
  const m = new Map<string, { qty: number; value: number }>();
  sales.forEach((s) => {
    const share = s.items.reduce((t, i) => t + i.price * i.qty - i.discount, 0) || 1;
    s.items.forEach((i) => {
      const k = key(i.productId), e = m.get(k) || { qty: 0, value: 0 };
      e.qty += i.qty; e.value += ((i.price * i.qty - i.discount) / share) * s.total;
      m.set(k, e);
    });
  });
  return [...m.entries()].map(([name, v]) => ({ name, qty: v.qty, value: Math.round(v.value) })).sort((a, b) => b.value - a.value);
}
export { creditNotes };
