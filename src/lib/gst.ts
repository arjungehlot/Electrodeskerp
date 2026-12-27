// Central GST engine — every bill, order and purchase total is calculated here.
import { round2 } from "./format";
import type { Totals } from "./types";

export interface TaxableLine { qty: number; price: number; discount: number; gstRate: number }
export interface LineResult { gross: number; billShare: number; taxable: number; tax: number; cgst: number; sgst: number; igst: number; total: number; rate: number }

export function calcBill(lines: TaxableLine[], opts: { billDiscount?: number; inclusive: boolean; interState: boolean }) {
  const grossAll = lines.reduce((t, l) => t + Math.max(l.price * l.qty - l.discount, 0), 0);
  const billDiscount = Math.min(Math.max(opts.billDiscount || 0, 0), grossAll);
  const rows: LineResult[] = lines.map((l) => {
    const gross = Math.max(l.price * l.qty - l.discount, 0);
    const billShare = grossAll ? (billDiscount * gross) / grossAll : 0;
    const net = gross - billShare;
    const taxable = round2(opts.inclusive ? (net * 100) / (100 + l.gstRate) : net);
    const tax = round2(opts.inclusive ? net - taxable : (taxable * l.gstRate) / 100);
    const cgst = opts.interState ? 0 : round2(tax / 2);
    const sgst = opts.interState ? 0 : round2(tax - cgst);
    return { gross, billShare: round2(billShare), taxable, tax, cgst, sgst, igst: opts.interState ? tax : 0, total: round2(taxable + tax), rate: l.gstRate };
  });
  const sum = (k: keyof LineResult) => round2(rows.reduce((t, r) => t + r[k], 0));
  const exact = sum("total");
  const total = Math.round(exact);
  const totals: Totals = { taxable: sum("taxable"), cgst: sum("cgst"), sgst: sum("sgst"), igst: sum("igst"), roundOff: round2(total - exact), total };
  const byRate = new Map<number, { rate: number; taxable: number; cgst: number; sgst: number; igst: number }>();
  rows.forEach((r) => {
    const b = byRate.get(r.rate) ?? { rate: r.rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    b.taxable = round2(b.taxable + r.taxable); b.cgst = round2(b.cgst + r.cgst); b.sgst = round2(b.sgst + r.sgst); b.igst = round2(b.igst + r.igst);
    byRate.set(r.rate, b);
  });
  return { rows, totals, billDiscount, breakdown: [...byRate.values()].sort((a, b) => a.rate - b.rate) };
}

export function calcPurchase(items: { qty: number; rate: number; discount: number; gstRate: number }[], transport: number, other: number, discount: number) {
  const lines = items.map((i) => Math.max(i.qty * i.rate - i.discount, 0));
  const taxable = round2(lines.reduce((a, b) => a + b, 0));
  const gst = round2(items.reduce((t, i, x) => t + (lines[x] * i.gstRate) / 100, 0));
  return { taxable, gst, total: Math.max(Math.round(taxable + gst + transport + other - discount), 0) };
}
