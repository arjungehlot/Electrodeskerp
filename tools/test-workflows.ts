import assert from "node:assert/strict";
import { buildSeed, emptyDB } from "../src/store/seed";
import * as L from "../src/lib/logic";
import { balances, finance } from "../src/lib/metrics";
import { invoiceDoc, toHTML, toPDF, purchaseDoc } from "../src/lib/docs";
import { today } from "../src/lib/format";
import type { DB, Line } from "../src/lib/types";

let n = 0;
const test = (name: string, f: () => void) => { f(); n++; console.log("ok", name); };
const db: DB = buildSeed();
const prod = (name: string) => db.products.find((p) => p.name.startsWith(name))!;
const line = (name: string, qty = 1): Line => { const p = prod(name); return { productId: p.id, name: p.name, hsn: p.hsn, qty, price: p.sellingPrice, discount: 0, gstRate: p.gstRate, cost: p.purchasePrice, serials: [] }; };
const cust = db.customers[1];
const stock = (name: string) => L.stockOf(db, prod(name));
const bal = () => L.partyBalance(db, "customer", cust.id);
const sell = (over = {}) => L.createSale(db, { customerId: cust.id, items: [line("Logitech", 2), line("Apple iPhone 15")], billDiscount: 100, inclusive: true, placeOfSupply: "Maharashtra", method: "UPI", paid: 10000, ...over });

test("seed: serials unique, invoice numbers unique, no negative stock or overpaid bill", () => {
  assert.equal(new Set(db.units.map((u) => u.serial)).size, db.units.length);
  assert.equal(new Set(db.sales.map((s) => s.no)).size, db.sales.length);
  db.products.forEach((p) => assert.ok(L.stockOf(db, p) >= 0));
  db.sales.forEach((s) => assert.ok(L.saleBalance(db, s) >= -0.5, s.no));
});
let saleId = "";
test("sale: GST split, stock down, partial payment raises outstanding", () => {
  const [a, b, before] = [stock("Logitech"), stock("Apple iPhone 15"), bal()];
  const s = sell(); saleId = s.id;
  assert.equal(stock("Logitech"), a - 2); assert.equal(stock("Apple iPhone 15"), b - 1);
  assert.ok(s.cgst > 0 && Math.abs(s.cgst - s.sgst) < 0.05 && s.igst === 0);
  assert.equal(s.total, Math.round(749 * 2 + 64900 - 100));
  assert.ok(Math.abs(s.taxable + s.cgst + s.sgst + s.roundOff - s.total) < 0.01);
  assert.equal(Math.round(bal() - before), s.total - 10000);
});
test("payment closes balance, over-payment rejected", () => {
  const s = db.sales.find((x) => x.id === saleId)!;
  assert.throws(() => L.settle(db, "sale", saleId, s.total, "Cash"));
  L.settle(db, "sale", saleId, L.saleBalance(db, s), "Cash");
  assert.equal(L.saleBalance(db, s), 0); assert.equal(L.salePayStatus(db, s), "Paid");
});
test("inter-state uses IGST; exclusive pricing adds tax", () => {
  const s = sell({ placeOfSupply: "Gujarat", inclusive: false, billDiscount: 0, paid: 0, method: "Credit Sale" });
  assert.ok(s.igst > 0 && s.cgst === 0); assert.equal(s.total, Math.round((1498 + 64900) * 1.18));
  L.cancelSale(db, s.id);
});
test("insufficient stock and walk-in credit blocked", () => {
  assert.throws(() => sell({ items: [line("Seagate")] }), /Insufficient/);
  assert.throws(() => sell({ customerId: db.customers[0].id, paid: 0, method: "Credit Sale" }));
});
test("cancel restores stock and refunds", () => {
  const [a, before] = [stock("Logitech"), bal()];
  const s = sell(); L.cancelSale(db, s.id);
  assert.equal(stock("Logitech"), a); assert.equal(Math.round(bal()), Math.round(before));
});
test("return: refund, stock back, ledger exact", () => {
  const s = db.sales.find((x) => x.id === saleId)!;
  const [a, before] = [stock("Logitech"), bal()];
  const r = L.createReturn(db, { type: "sale", refId: saleId, lines: [{ productId: prod("Logitech").id, qty: 1, serials: [] }], reason: "x", resolution: "Refund", restock: "Resalable", refundMethod: "Cash" });
  assert.equal(stock("Logitech"), a);
  L.approveReturn(db, r.id);
  assert.equal(stock("Logitech"), a + 1); assert.equal(r.refunded, r.amount);
  assert.equal(L.saleBalance(db, s), 0); assert.equal(Math.round(bal()), Math.round(before));
  assert.throws(() => L.createReturn(db, { type: "sale", refId: saleId, lines: [{ productId: prod("Logitech").id, qty: 2, serials: [] }], reason: "x", resolution: "Refund", restock: "Resalable", refundMethod: "Cash" }));
});
test("exchange moves credit to a new invoice; replacement issues a new device", () => {
  const s = db.sales.find((x) => x.id === saleId)!;
  const sn = s.items[1].serials[0];
  const rep = L.createReturn(db, { type: "sale", refId: saleId, lines: [{ productId: prod("Apple iPhone 15").id, qty: 1, serials: [sn] }], reason: "x", resolution: "Replacement", restock: "Damaged", refundMethod: "Cash" });
  const a = stock("Apple iPhone 15"); L.approveReturn(db, rep.id);
  assert.equal(stock("Apple iPhone 15"), a - 1); assert.equal(db.units.find((u) => u.serial === sn)!.status, "Damaged");
  const before = bal(), count = db.sales.length;
  const ex = L.createReturn(db, { type: "sale", refId: saleId, lines: [{ productId: prod("Logitech").id, qty: 1, serials: [] }], reason: "x", resolution: "Exchange", restock: "Resalable", refundMethod: "Cash", exchangeProductId: prod("SanDisk").id });
  L.approveReturn(db, ex.id);
  assert.equal(db.sales.length, count + 1);
  const ns = db.sales[db.sales.length - 1];
  assert.equal(Math.round(bal() - before), Math.round(L.saleBalance(db, ns)));
});
test("purchase: no stock until received, partial then full, duplicate IMEI blocked, payable reduces", () => {
  const p0 = prod("Apple iPhone 13"), m = prod("Logitech");
  const [a, b] = [L.stockOf(db, p0), L.stockOf(db, m)];
  const item = (p: typeof p0, qty: number, rate: number) => ({ productId: p.id, name: p.name, qty, received: 0, rate, discount: 0, gstRate: 18 });
  const sup = db.suppliers[0].id, owed = L.partyBalance(db, "supplier", sup);
  const po = L.savePurchase(db, { supplierId: sup, supplierInvoice: "", date: today(), items: [item(p0, 2, 20000), item(m, 10, 400)], transport: 500, other: 0, discount: 0, notes: "" }, "Ordered");
  assert.equal(L.stockOf(db, p0), a); assert.equal(L.partyBalance(db, "supplier", sup), owed);
  const dup = db.units[0].serial;
  const copy = structuredClone(db);
  assert.throws(() => L.receivePurchase(copy, po.id, [{ qty: 1, serials: [dup] }, { qty: 0, serials: [] }], "INV1", today()), /Duplicate/);
  L.receivePurchase(db, po.id, [{ qty: 1, serials: ["356000000000001"] }, { qty: 4, serials: [] }], "INV1", today());
  assert.equal(po.status, "Partially Received"); assert.equal(L.stockOf(db, p0), a + 1); assert.equal(m.qty, b + 4);
  L.receivePurchase(db, po.id, [{ qty: 1, serials: ["356000000000002"] }, { qty: 6, serials: [] }], "INV1", today());
  assert.equal(po.status, "Received"); assert.equal(L.partyBalance(db, "supplier", sup), owed + po.total);
  L.settle(db, "purchase", po.id, 10000, "Cash");
  assert.equal(L.partyBalance(db, "supplier", sup), owed + po.total - 10000);
  L.setPurchaseStatus(db, po.id, "Completed");
  const pr = L.createReturn(db, { type: "purchase", refId: po.id, lines: [{ productId: m.id, qty: 2, serials: [] }], reason: "x", resolution: "Refund", restock: "Resalable", refundMethod: "Cash" });
  L.approveReturn(db, pr.id);
  assert.equal(m.qty, b + 8); assert.equal(L.partyBalance(db, "supplier", sup), owed + po.total - 10000 - pr.amount);
});
test("order to delivery: stock moves once, statuses sync, advance carried to invoice", () => {
  const a = stock("Dell KM");
  const o = L.createOrder(db, { customerId: cust.id, items: [line("Dell KM", 2)], address: "x", advance: 500, method: "UPI" });
  assert.equal(stock("Dell KM"), a);
  assert.throws(() => L.createDispatch(db, o.id, { courier: "DTDC", tracking: "", date: today(), expected: today(), address: "x" }));
  ["Confirmed", "Processing", "Ready for Dispatch"].forEach((s) => L.updateOrderStatus(db, o.id, s));
  L.createDispatch(db, o.id, { courier: "DTDC", tracking: "T1", date: today(), expected: today(), address: "x" });
  assert.equal(o.status, "Dispatched"); assert.equal(stock("Dell KM"), a - 2); assert.equal(L.orderPaid(db, o), 500);
  L.updateDispatch(db, o.id, { courier: "DTDC", tracking: "T1", expected: today(), status: "Delivered" });
  assert.equal(o.status, "Delivered");
  const o2 = L.createOrder(db, { customerId: cust.id, items: [line("Dell KM", 1)], address: "x", advance: 100, method: "UPI" });
  const before = bal(); L.updateOrderStatus(db, o2.id, "Cancelled");
  assert.equal(stock("Dell KM"), a - 2); assert.equal(bal(), before + 100);
});
test("repair lifecycle", () => {
  const before = bal();
  const r = L.createRepair(db, { customerId: cust.id, deviceType: "Laptop", brand: "HP", model: "x", serial: "", problem: "x", condition: "", accessories: "", technician: "Ravi", estimate: 2000, expected: today() }, 500, "Cash");
  assert.equal(bal(), before - 500);
  L.updateRepair(db, r.id, { status: "Ready for Delivery" }); assert.equal(bal(), before + 1500);
  L.settle(db, "repair", r.id, 1500, "UPI"); L.updateRepair(db, r.id, { status: "Delivered" });
  assert.equal(bal(), before); assert.ok(r.completedAt);
});
test("finance, balances, documents, empty DB", () => {
  const f = finance(db, "0000", "9999");
  assert.ok(f.revenue > 0 && f.grossProfit > 0 && f.grossProfit < f.revenue);
  assert.ok(balances(db).receivable >= 0);
  const s = db.sales[db.sales.length - 1];
  for (const t of [false, true]) { assert.ok(toHTML(invoiceDoc(db, s, t)).includes(s.no)); assert.ok(toPDF(invoiceDoc(db, s, t)).output().length > 1000); }
  toPDF(purchaseDoc(db, db.purchases[0], "Purchase Invoice"));
  assert.equal(emptyDB().sales.length, 0);
});
console.log(`${n} workflow tests passed`);
