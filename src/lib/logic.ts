// Central business rules. Every function mutates a draft copy of the DB and throws Error on invalid actions,
// so the store can commit a change completely or not at all.
import { calcBill, calcPurchase } from "./gst";
import { addMonths, inr, nowStamp, round2, today } from "./format";
import type { DB, Line, Payment, Product, Purchase, Repair, Return, Sale, Unit, Order } from "./types";

export const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const fail = (m: string): never => { throw new Error(m); };
const must = <T,>(v: T | undefined, what: string): T => v ?? fail(`${what} not found`);

export function nextNo(db: DB, key: string, existing: string[], make: (n: number) => string) {
  const max = existing.reduce((m, s) => Math.max(m, Number(/(\d+)(?!.*\d)/.exec(s)?.[1] || 0)), 0);
  const n = Math.max(max, db.counters[key] || 0) + 1;
  db.counters[key] = n;
  let no = make(n);
  for (let i = n + 1; existing.includes(no); i++) { db.counters[key] = i; no = make(i); }
  return no;
}
const seq = (p: string) => (n: number) => `${p}-${String(n).padStart(4, "0")}`;
export const fyOf = (d: string) => { const y = +d.slice(0, 4) - (+d.slice(5, 7) < 4 ? 1 : 0); return `${String(y).slice(2)}-${String(y + 1).slice(2)}`; };
export const invoiceNo = (db: DB, date: string) => {
  const { prefix, format } = db.settings.invoice;
  return nextNo(db, "invoice", db.sales.map((s) => s.no), (n) =>
    (format.includes("{SEQ}") ? format : format + "{SEQ}")
      .replace("{PREFIX}", prefix).replace("{FY}", fyOf(date)).replace("{YYYY}", date.slice(0, 4)).replace("{SEQ}", String(n).padStart(4, "0")));
};
export const log = (db: DB, type: string, text: string) => {
  db.activities.unshift({ id: uid("act"), date: nowStamp(), type, text });
  db.activities.length = Math.min(db.activities.length, 100);
};
const move = (db: DB, productId: string, type: string, qty: number, ref: string, note = "") =>
  db.movements.push({ id: uid("mov"), date: nowStamp(), productId, type, qty, ref, note });

/* ---------- lookups ---------- */
export const isTracked = (db: DB, p: Product) => !!db.categories.find((c) => c.id === p.categoryId)?.tracked;
export const stockOf = (db: DB, p: Product) =>
  isTracked(db, p) ? db.units.filter((u) => u.productId === p.id && u.status === "In Stock").length : p.qty;
export const stockMap = (db: DB) => {
  const units = new Map<string, number>();
  db.units.forEach((u) => u.status === "In Stock" && units.set(u.productId, (units.get(u.productId) || 0) + 1));
  return new Map(db.products.map((p) => [p.id, isTracked(db, p) ? units.get(p.id) || 0 : p.qty]));
};
export const stockState = (p: Product, q: number) => (q <= 0 ? "Out of Stock" : q <= p.minStock ? "Low Stock" : "In Stock");
export const serialExists = (db: DB, serial: string, exceptId?: string) =>
  db.units.some((u) => u.id !== exceptId && u.serial.trim().toLowerCase() === serial.trim().toLowerCase());

/* ---------- money ---------- */
const signed = (p: Payment) => (p.kind === "refund" ? -p.amount : p.amount);
export const paidFor = (db: DB, refType: Payment["refType"], refId: string) =>
  round2(db.payments.filter((p) => p.refType === refType && p.refId === refId).reduce((t, p) => t + signed(p), 0));
export const creditNotes = (db: DB, refId: string) =>
  db.returns.filter((r) => r.refId === refId && r.status === "Approved" && r.resolution !== "Replacement").reduce((t, r) => t + r.amount, 0);
export const saleBalance = (db: DB, s: Sale) => (s.status === "Cancelled" ? 0 : round2(s.total - creditNotes(db, s.id) - paidFor(db, "sale", s.id)));
export const payStatus = (total: number, paid: number) => (paid >= total - 0.5 ? "Paid" : paid > 0 ? "Partial" : "Unpaid");
export const salePayStatus = (db: DB, s: Sale) =>
  s.status === "Cancelled" ? "Cancelled" : payStatus(s.total - creditNotes(db, s.id), paidFor(db, "sale", s.id));

export function purchasePayable(db: DB, p: Purchase) {
  if (["Draft", "Ordered", "Cancelled"].includes(p.status)) return 0;
  const ordered = p.items.reduce((t, i) => t + i.qty * i.rate, 0);
  const received = p.items.reduce((t, i) => t + i.received * i.rate, 0);
  const value = p.status === "Partially Received" && ordered ? Math.round((p.total * received) / ordered) : p.total;
  return value - creditNotes(db, p.id);
}
export const purchaseBalance = (db: DB, p: Purchase) => round2(purchasePayable(db, p) - paidFor(db, "purchase", p.id));
export const repairCharge = (r: Repair) => (["Ready for Delivery", "Delivered"].includes(r.status) ? r.finalCost || r.estimate : 0);
export const repairBalance = (db: DB, r: Repair) => round2((r.finalCost || r.estimate) - paidFor(db, "repair", r.id));

export interface LedgerRow { date: string; ref: string; particulars: string; debit: number; credit: number; balance: number }
export function ledger(db: DB, type: "customer" | "supplier", id: string): LedgerRow[] {
  const rows: Omit<LedgerRow, "balance">[] = [];
  const add = (date: string, ref: string, particulars: string, debit: number, credit: number) => rows.push({ date, ref, particulars, debit, credit });
  // debit raises what is outstanding with this party, credit lowers it
  const party = must((type === "customer" ? db.customers : db.suppliers).find((x) => x.id === id), "Party");
  if (party.openingBalance) add(party.createdAt, "OPENING", "Opening balance", party.openingBalance, 0);
  if (type === "customer") {
    db.sales.filter((s) => s.customerId === id && s.status !== "Cancelled").forEach((s) => add(s.date, s.no, "Sales invoice", s.total, 0));
    db.repairs.filter((r) => r.customerId === id && repairCharge(r)).forEach((r) => add(r.completedAt || r.history[r.history.length - 1].date, r.no, "Repair service", repairCharge(r), 0));
  } else {
    db.purchases.filter((p) => p.supplierId === id && purchasePayable(db, p) + creditNotes(db, p.id) > 0)
      .forEach((p) => add(p.date, p.no, "Purchase", purchasePayable(db, p) + creditNotes(db, p.id), 0));
  }
  db.returns.filter((r) => r.partyId === id && r.status === "Approved" && r.resolution !== "Replacement")
    .forEach((r) => add(r.date, r.no, `${r.resolution} against ${r.refNo}`, 0, r.amount));
  db.payments.filter((p) => p.partyType === type && p.partyId === id).forEach((p) =>
    add(p.date, p.no, `${p.kind === "refund" ? "Refund" : "Payment"} · ${p.method}`, p.kind === "refund" ? p.amount : 0, p.kind === "refund" ? 0 : p.amount));
  let bal = 0;
  return rows.sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ ...r, balance: (bal = round2(bal + r.debit - r.credit)) }));
}
/** Positive = party owes us (customer) / we owe them (supplier). Negative = advance. */
export const partyBalance = (db: DB, type: "customer" | "supplier", id: string) => {
  const l = ledger(db, type, id);
  return l.length ? l[l.length - 1].balance : 0;
};

export function addPayment(db: DB, p: Omit<Payment, "id" | "no" | "date" | "kind" | "note"> & { date?: string; kind?: Payment["kind"]; note?: string }) {
  if (!(p.amount > 0)) fail("Payment amount must be greater than zero");
  const no = nextNo(db, "payment", db.payments.map((x) => x.no), seq("RCPT"));
  const pay: Payment = { id: uid("pay"), no, date: nowStamp(), kind: "payment", note: "", ...p, amount: round2(p.amount) };
  db.payments.push(pay);
  log(db, "payment", `${pay.kind === "refund" ? "Refund" : pay.direction === "in" ? "Received" : "Paid"} ${inr(pay.amount)} via ${pay.method} (${no})`);
  return pay;
}

/** Records money against a specific bill/job, never more than what is pending. */
export function settle(db: DB, refType: "sale" | "purchase" | "repair" | "opening", refId: string, amount: number, method: string, note = "") {
  if (refType === "sale") {
    const s = must(db.sales.find((x) => x.id === refId), "Invoice");
    if (amount > saleBalance(db, s) + 0.5) fail(`Only ${inr(saleBalance(db, s))} is pending on ${s.no}`);
    return addPayment(db, { direction: "in", partyType: "customer", partyId: s.customerId, refType, refId, method, amount, note });
  }
  if (refType === "purchase") {
    const p = must(db.purchases.find((x) => x.id === refId), "Purchase");
    const limit = Math.max(p.total - creditNotes(db, p.id) - paidFor(db, "purchase", p.id), 0);
    if (p.status === "Cancelled") fail("Purchase is cancelled");
    if (amount > limit + 0.5) fail(`Only ${inr(limit)} can be paid on ${p.no}`);
    return addPayment(db, { direction: "out", partyType: "supplier", partyId: p.supplierId, refType, refId, method, amount, note });
  }
  if (refType === "repair") {
    const r = must(db.repairs.find((x) => x.id === refId), "Repair job");
    if (amount > repairBalance(db, r) + 0.5) fail(`Only ${inr(repairBalance(db, r))} is pending on ${r.no}`);
    return addPayment(db, { direction: "in", partyType: "customer", partyId: r.customerId, refType, refId, method, amount, note });
  }
  const isSup = db.suppliers.some((s) => s.id === refId);
  return addPayment(db, { direction: isSup ? "out" : "in", partyType: isSup ? "supplier" : "customer", partyId: refId, refType: "opening", refId, method, amount, note });
}

/* ---------- sales ---------- */
export interface SaleInput {
  customerId: string; items: Line[]; billDiscount: number; inclusive: boolean; placeOfSupply: string;
  method: string; paid: number; orderId?: string; notes?: string; allowCredit?: boolean;
}
export function createSale(db: DB, input: SaleInput): Sale {
  const customer = must(db.customers.find((c) => c.id === input.customerId), "Customer");
  if (!input.items.length) fail("Add at least one product");
  const need = new Map<string, number>();
  input.items.forEach((l) => {
    if (!(l.qty > 0) || !Number.isInteger(l.qty)) fail(`Invalid quantity for ${l.name}`);
    if (l.price < 0 || l.discount < 0 || l.discount > l.price * l.qty) fail(`Invalid price or discount for ${l.name}`);
    need.set(l.productId, (need.get(l.productId) || 0) + l.qty);
  });
  need.forEach((q, pid) => {
    const p = must(db.products.find((x) => x.id === pid), "Product");
    if (q > stockOf(db, p)) fail(`Insufficient stock for ${p.name} — only ${stockOf(db, p)} available`);
  });
  const date = nowStamp();
  const id = uid("sal");
  const no = invoiceNo(db, date);
  const used = new Set<string>();
  const items = input.items.map((l) => {
    const p = db.products.find((x) => x.id === l.productId)!;
    if (!isTracked(db, p)) { p.qty -= l.qty; move(db, p.id, "Sale", -l.qty, no); return { ...l, serials: [], cost: p.purchasePrice }; }
    const free = db.units.filter((u) => u.productId === p.id && u.status === "In Stock" && !used.has(u.id));
    const chosen: Unit[] = l.serials.filter(Boolean).map((sn) => must(free.find((u) => u.serial === sn), `Unit ${sn} in stock`));
    for (const u of free) { if (chosen.length >= l.qty) break; if (!chosen.includes(u)) chosen.push(u); }
    if (chosen.length !== l.qty) fail(`Select ${l.qty} device(s) for ${p.name}`);
    chosen.forEach((u) => { used.add(u.id); u.status = "Sold"; u.saleId = id; });
    move(db, p.id, "Sale", -l.qty, no);
    return { ...l, serials: chosen.map((u) => u.serial), cost: round2(chosen.reduce((t, u) => t + u.cost, 0) / l.qty) };
  });
  const interState = input.placeOfSupply !== db.settings.business.state;
  const bill = calcBill(items, { billDiscount: input.billDiscount, inclusive: input.inclusive, interState });
  const sale: Sale = {
    id, no, date, customerId: customer.id, items, billDiscount: bill.billDiscount, inclusive: input.inclusive, interState,
    placeOfSupply: input.placeOfSupply, ...bill.totals, status: "Completed", orderId: input.orderId, notes: input.notes || "",
  };
  const paid = input.method === "Credit Sale" ? 0 : input.paid;
  if (paid < 0 || paid > sale.total + 0.5) fail("Paid amount cannot exceed the bill total");
  if (!input.allowCredit && customer.name === "Walk-in Customer" && paid + (input.orderId ? paidFor(db, "order", input.orderId) : 0) < sale.total - 0.5)
    fail("Select a named customer for credit or partial payment");
  db.sales.push(sale);
  if (paid > 0) addPayment(db, { direction: "in", partyType: "customer", partyId: customer.id, refType: "sale", refId: id, method: input.method, amount: paid });
  log(db, "sale", `Invoice ${no} · ${customer.name} · ${inr(sale.total)}`);
  return sale;
}

export function cancelSale(db: DB, id: string) {
  const s = must(db.sales.find((x) => x.id === id), "Invoice");
  if (s.status === "Cancelled") fail("Invoice is already cancelled");
  if (db.returns.some((r) => r.refId === id && r.status !== "Rejected")) fail("Invoice has a return — it cannot be cancelled");
  const order = db.orders.find((o) => o.saleId === id);
  if (order && ["Dispatched", "Delivered"].includes(order.status)) fail(`Order ${order.no} is already ${order.status.toLowerCase()} — use Sales Return`);
  s.items.forEach((l) => {
    const p = db.products.find((x) => x.id === l.productId);
    if (!p) return;
    if (isTracked(db, p)) db.units.filter((u) => u.saleId === id && u.productId === p.id).forEach((u) => { u.status = "In Stock"; delete u.saleId; });
    else p.qty += l.qty;
    move(db, p.id, "Sale Cancelled", l.qty, s.no);
  });
  const paid = paidFor(db, "sale", id);
  if (paid > 0) addPayment(db, { direction: "out", partyType: "customer", partyId: s.customerId, refType: "sale", refId: id, method: "Cash", amount: paid, kind: "refund", note: "Invoice cancelled" });
  s.status = "Cancelled";
  if (order) { delete order.saleId; setStatus(order, "Cancelled"); }
  log(db, "sale", `Invoice ${s.no} cancelled, stock restored`);
}

/* ---------- returns ---------- */
export function returnableQty(db: DB, refId: string, productId: string, type: "sale" | "purchase") {
  const bought = type === "sale"
    ? db.sales.find((s) => s.id === refId)?.items.filter((i) => i.productId === productId).reduce((t, i) => t + i.qty, 0) || 0
    : db.purchases.find((p) => p.id === refId)?.items.filter((i) => i.productId === productId).reduce((t, i) => t + i.received, 0) || 0;
  const done = db.returns.filter((r) => r.refId === refId && r.status !== "Rejected")
    .reduce((t, r) => t + r.items.filter((i) => i.productId === productId).reduce((a, i) => a + i.qty, 0), 0);
  return bought - done;
}

export interface ReturnInput {
  type: "sale" | "purchase"; refId: string; lines: { productId: string; qty: number; serials: string[] }[]; reason: string;
  resolution: Return["resolution"]; restock: Return["restock"]; refundMethod: string; exchangeProductId?: string;
}
export function createReturn(db: DB, input: ReturnInput) {
  const sale = input.type === "sale" ? must(db.sales.find((s) => s.id === input.refId), "Invoice") : undefined;
  const pur = input.type === "purchase" ? must(db.purchases.find((s) => s.id === input.refId), "Purchase") : undefined;
  if (sale?.status === "Cancelled") fail("Cancelled invoices cannot be returned");
  const lines = input.lines.filter((l) => l.qty > 0);
  if (!lines.length) fail("Enter a return quantity");
  const bill = sale && calcBill(sale.items, { billDiscount: sale.billDiscount, inclusive: sale.inclusive, interState: sale.interState });
  const items = lines.map((l) => {
    const p = must(db.products.find((x) => x.id === l.productId), "Product");
    if (l.qty > returnableQty(db, input.refId, l.productId, input.type)) fail(`Return quantity too high for ${p.name}`);
    if (isTracked(db, p) && l.serials.length !== l.qty) fail(`Select ${l.qty} serial/IMEI for ${p.name}`);
    if (sale) {
      const i = sale.items.findIndex((x) => x.productId === l.productId);
      const it = sale.items[i], r = bill!.rows[i];
      return { productId: p.id, name: it.name, qty: l.qty, serials: l.serials, amount: Math.round((r.total / it.qty) * l.qty), taxable: round2((r.taxable / it.qty) * l.qty), cost: it.cost * l.qty };
    }
    const it = pur!.items.find((x) => x.productId === l.productId)!;
    const net = ((it.qty * it.rate - it.discount) / it.qty) * l.qty;
    return { productId: p.id, name: it.name, qty: l.qty, serials: l.serials, amount: Math.round(net * (1 + it.gstRate / 100)), taxable: round2(net), cost: net };
  });
  const ret: Return = {
    id: uid("ret"), no: nextNo(db, "return", db.returns.map((r) => r.no), seq(input.type === "sale" ? "SR" : "PR")), date: nowStamp(),
    type: input.type, refId: input.refId, refNo: sale?.no || pur!.no, partyId: sale?.customerId || pur!.supplierId, items,
    amount: items.reduce((t, i) => t + i.amount, 0), reason: input.reason, resolution: input.resolution, restock: input.restock,
    refundMethod: input.refundMethod, exchangeProductId: input.exchangeProductId, status: "Pending", refunded: 0,
  };
  db.returns.push(ret);
  log(db, "return", `Return ${ret.no} raised against ${ret.refNo}`);
  return ret;
}

export function approveReturn(db: DB, id: string) {
  const r = must(db.returns.find((x) => x.id === id), "Return");
  if (r.status !== "Pending") fail("Return is already processed");
  r.status = "Approved";
  if (r.type === "purchase") {
    r.items.forEach((i) => {
      const p = must(db.products.find((x) => x.id === i.productId), "Product");
      if (isTracked(db, p)) i.serials.forEach((sn) => (must(db.units.find((u) => u.serial === sn && u.status !== "Sold"), `Unit ${sn} in stock`).status = "Removed"));
      else { if (p.qty < i.qty) fail(`Not enough stock of ${p.name} to return`); p.qty -= i.qty; }
      move(db, p.id, "Purchase Return", -i.qty, r.no);
    });
    const pur = db.purchases.find((p) => p.id === r.refId)!;
    const excess = Math.max(paidFor(db, "purchase", pur.id) - purchasePayable(db, pur), 0);
    if (r.resolution === "Refund" && excess > 0) {
      r.refunded = excess;
      addPayment(db, { direction: "in", partyType: "supplier", partyId: r.partyId, refType: "purchase", refId: pur.id, method: r.refundMethod, amount: excess, kind: "refund", note: r.no });
    }
    log(db, "return", `Purchase return ${r.no} approved`);
    return;
  }
  const sale = db.sales.find((s) => s.id === r.refId)!;
  r.items.forEach((i) => {
    const p = must(db.products.find((x) => x.id === i.productId), "Product");
    const ok = r.restock === "Resalable";
    if (isTracked(db, p)) i.serials.forEach((sn) => {
      const u = must(db.units.find((x) => x.serial === sn), `Unit ${sn}`);
      u.status = ok ? "In Stock" : "Damaged"; delete u.saleId;
      if (ok && p.condition === "Brand New") u.physicalCondition = "Returned - checked";
    });
    else if (ok) p.qty += i.qty;
    move(db, p.id, ok ? "Sales Return" : "Return (Damaged)", ok ? i.qty : 0, r.no, ok ? "" : `${i.qty} unit(s) kept out of saleable stock`);
    if (r.resolution === "Replacement") {
      if (stockOf(db, p) < i.qty) fail(`No replacement stock for ${p.name}`);
      if (isTracked(db, p)) {
        const spare = db.units.filter((u) => u.productId === p.id && u.status === "In Stock" && !i.serials.includes(u.serial)).slice(0, i.qty);
        if (spare.length < i.qty) fail(`No replacement device for ${p.name}`);
        spare.forEach((u) => { u.status = "Sold"; u.saleId = sale.id; });
      } else p.qty -= i.qty;
      move(db, p.id, "Replacement Issued", -i.qty, r.no);
    }
  });
  if (r.resolution !== "Replacement") {
    // money already received beyond the revised bill value goes back to the customer
    const excess = round2(Math.max(paidFor(db, "sale", sale.id) - (sale.total - creditNotes(db, sale.id)), 0));
    const exchange = r.resolution === "Exchange";
    r.refunded = excess;
    const giveBack = (amount: number, method: string, note: string) =>
      amount > 0 && addPayment(db, { direction: "out", partyType: "customer", partyId: r.partyId, refType: "sale", refId: sale.id, method, amount, kind: "refund", note });
    if (!exchange) giveBack(excess, r.refundMethod, r.no);
    else {
      const p = must(db.products.find((x) => x.id === r.exchangeProductId), "Exchange product");
      const s = createSale(db, {
        customerId: sale.customerId, billDiscount: 0, inclusive: sale.inclusive, placeOfSupply: sale.placeOfSupply, method: "Credit Sale", paid: 0,
        allowCredit: true, notes: `Exchange against ${sale.no}`,
        items: [{ productId: p.id, name: p.name, hsn: p.hsn, qty: 1, price: p.sellingPrice, discount: 0, gstRate: p.gstRate, cost: p.purchasePrice, serials: [] }],
      });
      // old-bill credit is carried to the new invoice; anything left over is refunded
      const credit = Math.min(excess, s.total);
      giveBack(credit, "Exchange Credit", r.no);
      if (credit > 0) addPayment(db, { direction: "in", partyType: "customer", partyId: r.partyId, refType: "sale", refId: s.id, method: "Exchange Credit", amount: credit, note: r.no });
      giveBack(excess - credit, r.refundMethod, r.no);
    }
  }
  log(db, "return", `Return ${r.no} approved (${r.resolution})`);
}
export function rejectReturn(db: DB, id: string) {
  const r = must(db.returns.find((x) => x.id === id), "Return");
  if (r.status !== "Pending") fail("Return is already processed");
  r.status = "Rejected";
  log(db, "return", `Return ${r.no} rejected`);
}

/* ---------- purchases ---------- */
export type PurchaseInput = Pick<Purchase, "supplierId" | "supplierInvoice" | "date" | "items" | "transport" | "other" | "discount" | "notes">;
export function savePurchase(db: DB, input: PurchaseInput, status: "Draft" | "Ordered", id?: string) {
  if (!db.suppliers.some((s) => s.id === input.supplierId)) fail("Select a supplier");
  if (!input.items.length) fail("Add at least one product");
  if (input.items.some((i) => !(i.qty > 0) || !(i.rate >= 0))) fail("Check quantity and rate of every item");
  const totals = calcPurchase(input.items, input.transport, input.other, input.discount);
  if (id) {
    const p = must(db.purchases.find((x) => x.id === id), "Purchase");
    if (!["Draft", "Ordered"].includes(p.status)) fail("Only Draft or Ordered purchases can be edited");
    if (totals.total < paidFor(db, "purchase", id)) fail("Total cannot be less than the amount already paid");
    if (p.supplierId !== input.supplierId && paidFor(db, "purchase", id)) fail("Supplier cannot change after a payment");
    Object.assign(p, input, totals, { status });
    log(db, "purchase", `${p.no} updated`);
    return p;
  }
  const p: Purchase = { ...input, ...totals, id: uid("pur"), no: nextNo(db, "purchase", db.purchases.map((x) => x.no), seq("PO")), status };
  db.purchases.push(p);
  log(db, "purchase", `${p.no} ${status === "Draft" ? "saved as draft" : "ordered"} · ${inr(p.total)}`);
  return p;
}

export function receivePurchase(db: DB, id: string, receipts: { qty: number; serials: string[] }[], supplierInvoice: string, date: string) {
  const p = must(db.purchases.find((x) => x.id === id), "Purchase");
  if (!["Ordered", "Partially Received"].includes(p.status)) fail("Confirm the order before receiving goods");
  if (!supplierInvoice.trim()) fail("Supplier invoice number is required");
  if (!receipts.some((r) => r.qty > 0)) fail("Enter a received quantity");
  const incoming = new Set<string>();
  p.items.forEach((it, idx) => {
    const r = receipts[idx];
    if (!r || !r.qty) return;
    if (r.qty < 0 || r.qty > it.qty - it.received) fail(`Only ${it.qty - it.received} pending for ${it.name}`);
    const prod = must(db.products.find((x) => x.id === it.productId), "Product");
    if (isTracked(db, prod)) {
      const serials = r.serials.map((s) => s.trim()).filter(Boolean);
      if (serials.length !== r.qty) fail(`Enter ${r.qty} IMEI/serial number(s) for ${it.name}`);
      serials.forEach((sn) => {
        if (serialExists(db, sn) || incoming.has(sn.toLowerCase())) fail(`Duplicate IMEI/serial: ${sn}`);
        incoming.add(sn.toLowerCase());
        db.units.push({
          id: uid("unit"), productId: prod.id, serial: sn, status: "In Stock", cost: it.rate, addedOn: date, purchaseId: p.id,
          batteryHealth: ["cat-mob", "cat-lap"].includes(prod.categoryId) ? (prod.condition === "Brand New" ? 100 : null) : null,
          physicalCondition: prod.condition === "Brand New" ? "Sealed" : "To be graded", color: prod.specs.color || "", notes: "",
        });
      });
    } else prod.qty += r.qty;
    it.received += r.qty;
    prod.purchasePrice = Math.round(it.rate * (1 + it.gstRate / 100));
    move(db, prod.id, "Purchase", r.qty, p.no, supplierInvoice);
  });
  p.supplierInvoice = supplierInvoice.trim();
  p.date = date || p.date;
  p.status = p.items.every((i) => i.received >= i.qty) ? "Received" : "Partially Received";
  log(db, "purchase", `Goods received against ${p.no} (${p.status})`);
}
export function setPurchaseStatus(db: DB, id: string, status: "Ordered" | "Completed" | "Cancelled") {
  const p = must(db.purchases.find((x) => x.id === id), "Purchase");
  if (status === "Ordered" && p.status !== "Draft") fail("Only drafts can be confirmed");
  if (status === "Completed" && p.status !== "Received") fail("Receive all goods before completing");
  if (status === "Cancelled") {
    if (!["Draft", "Ordered"].includes(p.status)) fail("Goods already received — raise a purchase return instead");
    const paid = paidFor(db, "purchase", id);
    if (paid > 0) addPayment(db, { direction: "in", partyType: "supplier", partyId: p.supplierId, refType: "purchase", refId: id, method: "Bank Transfer", amount: paid, kind: "refund", note: "Purchase cancelled" });
  }
  p.status = status;
  log(db, "purchase", `${p.no} marked ${status}`);
}

/* ---------- orders & dispatch ---------- */
function setStatus(o: Order, status: string) { o.status = status; o.history.push({ status, date: nowStamp() }); }
export function createOrder(db: DB, input: { customerId: string; items: Line[]; address: string; advance: number; method: string }) {
  const c = must(db.customers.find((x) => x.id === input.customerId), "Customer");
  if (!input.items.length) fail("Add at least one product");
  if (input.items.some((i) => !(i.qty > 0))) fail("Check item quantities");
  if (!input.address.trim()) fail("Delivery address is required");
  const t = calcBill(input.items, { inclusive: db.settings.tax.inclusive, interState: c.state !== db.settings.business.state }).totals;
  const o: Order = {
    id: uid("ord"), no: nextNo(db, "order", db.orders.map((x) => x.no), seq("ORD")), date: nowStamp(), customerId: c.id, items: input.items,
    total: t.total, status: "Pending", address: input.address, history: [{ status: "Pending", date: nowStamp() }],
  };
  if (input.advance > t.total) fail("Advance cannot exceed order total");
  db.orders.push(o);
  if (input.advance > 0) addPayment(db, { direction: "in", partyType: "customer", partyId: c.id, refType: "order", refId: o.id, method: input.method, amount: input.advance, note: `Advance for ${o.no}` });
  log(db, "order", `Order ${o.no} created for ${c.name}`);
  return o;
}
export const orderPaid = (db: DB, o: Order) => (o.saleId ? paidFor(db, "sale", o.saleId) : paidFor(db, "order", o.id));

/** Converts an order into a GST invoice — this is the moment stock is deducted. */
export function invoiceOrder(db: DB, id: string) {
  const o = must(db.orders.find((x) => x.id === id), "Order");
  if (o.saleId) fail("Order is already invoiced");
  if (o.status === "Cancelled") fail("Order is cancelled");
  const c = db.customers.find((x) => x.id === o.customerId)!;
  const advance = paidFor(db, "order", o.id);
  const sale = createSale(db, { customerId: c.id, items: o.items, billDiscount: 0, inclusive: db.settings.tax.inclusive, placeOfSupply: c.state, method: "Credit Sale", paid: 0, orderId: o.id, allowCredit: true });
  db.payments.forEach((p) => { if (p.refType === "order" && p.refId === o.id && advance) { p.refType = "sale"; p.refId = sale.id; } });
  o.saleId = sale.id;
  o.items = sale.items;
  return sale;
}
export function updateOrderStatus(db: DB, id: string, status: string) {
  const o = must(db.orders.find((x) => x.id === id), "Order");
  if (o.status === status) return;
  if (["Delivered", "Cancelled"].includes(o.status)) fail(`${o.status} orders cannot be changed`);
  if (status === "Dispatched") fail("Use Create Dispatch to dispatch this order");
  if (status === "Delivered" && o.status !== "Dispatched") fail("Only dispatched orders can be delivered");
  if (o.status === "Dispatched" && status !== "Delivered") fail("A dispatched order can only move to Delivered");
  if (status === "Cancelled") {
    if (o.saleId) { cancelSale(db, o.saleId); return; }
    const adv = paidFor(db, "order", o.id);
    if (adv > 0) addPayment(db, { direction: "out", partyType: "customer", partyId: o.customerId, refType: "order", refId: o.id, method: "Cash", amount: adv, kind: "refund", note: "Order cancelled" });
  }
  if (status === "Delivered" && o.dispatch) { o.dispatch.status = "Delivered"; o.dispatch.deliveredOn = today(); }
  setStatus(o, status);
  log(db, "order", `${o.no} → ${status}`);
}
export function createDispatch(db: DB, id: string, d: { courier: string; tracking: string; date: string; expected: string; address: string }) {
  const o = must(db.orders.find((x) => x.id === id), "Order");
  if (o.status !== "Ready for Dispatch") fail("Order must be Ready for Dispatch");
  if (!d.courier) fail("Assign a courier");
  if (!o.saleId) invoiceOrder(db, id);
  o.dispatch = { ...d, status: "Dispatched", deliveredOn: "" };
  setStatus(o, "Dispatched");
  log(db, "dispatch", `${o.no} dispatched via ${d.courier}`);
}
export function updateDispatch(db: DB, id: string, patch: { courier: string; tracking: string; expected: string; status: string }) {
  const o = must(db.orders.find((x) => x.id === id && x.dispatch), "Dispatch");
  const was = o.dispatch!.status;
  if (was === "Delivered" && patch.status !== "Delivered") fail("Delivered shipments cannot be reopened");
  Object.assign(o.dispatch!, patch);
  if (patch.status === "Delivered" && o.status !== "Delivered") { o.dispatch!.deliveredOn = today(); setStatus(o, "Delivered"); }
  log(db, "dispatch", `${o.no} shipment: ${patch.status}`);
}

/* ---------- stock ---------- */
export interface UnitInput { serial: string; batteryHealth: number | null; physicalCondition: string; color: string; notes: string }
export function addUnit(db: DB, productId: string, u: UnitInput, ref = "Manual", recordMove = true) {
  const p = must(db.products.find((x) => x.id === productId), "Product");
  if (!u.serial.trim()) fail("IMEI / serial is required");
  if (serialExists(db, u.serial)) fail(`Duplicate IMEI/serial: ${u.serial}`);
  db.units.push({ ...u, serial: u.serial.trim(), id: uid("unit"), productId, status: "In Stock", cost: p.purchasePrice, addedOn: today() });
  if (recordMove) move(db, productId, "Stock In", 1, ref, u.serial.trim());
}
export function adjustStock(db: DB, productId: string, mode: "Stock In" | "Stock Out" | "Adjustment", qty: number, serials: string[], reason: string) {
  const p = must(db.products.find((x) => x.id === productId), "Product");
  const current = stockOf(db, p);
  if (!Number.isInteger(qty) || qty < 0) fail("Enter a valid quantity");
  if (isTracked(db, p)) {
    const list = serials.map((s) => s.trim()).filter(Boolean);
    if (!list.length) fail("Enter or select IMEI / serial numbers");
    if (mode === "Stock In") list.forEach((sn) => addUnit(db, productId, { serial: sn, batteryHealth: p.condition === "Brand New" ? 100 : null, physicalCondition: p.condition === "Brand New" ? "Sealed" : "Good", color: p.specs.color || "", notes: reason }, "Manual"));
    else {
      list.forEach((sn) => (must(db.units.find((u) => u.serial === sn && u.productId === productId && u.status === "In Stock"), `Unit ${sn}`).status = "Removed"));
      move(db, productId, mode, -list.length, "Manual", reason);
    }
  } else {
    const delta = mode === "Stock In" ? qty : mode === "Stock Out" ? -qty : qty - current;
    if (current + delta < 0) fail(`Only ${current} in stock`);
    if (!delta) fail("Nothing to change");
    p.qty += delta;
    move(db, productId, mode, delta, "Manual", reason);
  }
  log(db, "stock", `${mode}: ${p.name}`);
}

/* ---------- repairs ---------- */
export function updateRepair(db: DB, id: string, patch: Partial<Pick<Repair, "status" | "technician" | "finalCost" | "estimate" | "expected">>) {
  const r = must(db.repairs.find((x) => x.id === id), "Repair job");
  if (r.status === "Delivered" && patch.status && patch.status !== "Delivered") fail("Delivered jobs cannot be reopened");
  const next = { ...r, ...patch };
  const paid = paidFor(db, "repair", id);
  if ((next.finalCost || next.estimate) < paid) fail(`Cost cannot be below the ${inr(paid)} already received`);
  if (patch.status && patch.status !== r.status) {
    r.history.push({ status: patch.status, date: nowStamp() });
    if (["Ready for Delivery", "Delivered"].includes(patch.status) && !next.finalCost) patch.finalCost = r.estimate;
    if (patch.status === "Delivered") r.completedAt = today();
    log(db, "repair", `${r.no} → ${patch.status}`);
  }
  Object.assign(r, patch);
}
export function createRepair(db: DB, input: Omit<Repair, "id" | "no" | "date" | "status" | "history" | "completedAt" | "finalCost">, advance: number, method: string) {
  if (advance > input.estimate) fail("Advance cannot exceed the estimate");
  const r: Repair = { ...input, id: uid("rep"), no: nextNo(db, "repair", db.repairs.map((x) => x.no), seq("JOB")), date: nowStamp(), status: "Received", history: [{ status: "Received", date: nowStamp() }], completedAt: "", finalCost: 0 };
  db.repairs.push(r);
  if (advance > 0) addPayment(db, { direction: "in", partyType: "customer", partyId: r.customerId, refType: "repair", refId: r.id, method, amount: advance, note: "Repair advance" });
  log(db, "repair", `Repair ${r.no} created · ${r.brand} ${r.model}`);
  return r;
}

export function warrantyList(db: DB) {
  const auto = db.sales.filter((s) => s.status !== "Cancelled").flatMap((s) =>
    s.items.flatMap((i) => {
      const months = db.products.find((p) => p.id === i.productId)?.warrantyMonths || 0;
      return i.serials.filter((sn) => db.units.some((u) => u.serial === sn && u.saleId === s.id))
        .map((sn) => ({ id: s.id + sn, serial: sn, productName: i.name, customerId: s.customerId, start: s.date.slice(0, 10), months, ref: s.no }));
    }));
  return [...auto, ...db.warranties.map((w) => ({ ...w, ref: "Registered" }))]
    .filter((w) => w.months > 0).map((w) => ({ ...w, expiry: addMonths(w.start, w.months) }));
}
