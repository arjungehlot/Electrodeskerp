// One document model → screen preview / print (HTML) and PDF download (jsPDF).
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { amountInWords, fdate, inr, round2 } from "./format";
import { calcBill } from "./gst";
import { creditNotes, paidFor, repairBalance } from "./logic";
import type { DB, Order, Purchase, Repair, Sale } from "./types";

export interface Doc {
  file: string; title: string; business: DB["settings"]["business"]; meta: [string, string][]; parties: { title: string; lines: string[] }[];
  head: string[]; rows: string[][]; numeric: number[]; totals: [string, string][]; words?: string; taxHead?: string[]; taxRows?: string[][];
  notes: { title: string; text: string }[]; signature: string; footer: string; thermal?: boolean;
  items?: { name: string; sub: string; amount: string }[];
}
const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rs = (n: number) => inr(n, 2);
const lines = (...l: (string | false | undefined)[]) => l.filter(Boolean) as string[];
const base = (db: DB, file: string, title: string) => ({
  file, title, business: db.settings.business, signature: db.settings.invoice.signature, footer: db.settings.invoice.footer, notes: [] as Doc["notes"], totals: [] as Doc["totals"],
});

export function invoiceDoc(db: DB, s: Sale, thermal = false): Doc {
  const c = db.customers.find((x) => x.id === s.customerId);
  const bill = calcBill(s.items, { billDiscount: s.billDiscount, inclusive: s.inclusive, interState: s.interState });
  const paid = paidFor(db, "sale", s.id), credit = creditNotes(db, s.id);
  const methods = db.payments.filter((p) => p.refType === "sale" && p.refId === s.id).map((p) => `${p.kind === "refund" ? "Refund " : ""}${p.method} ${inr(p.amount)}`);
  const inter = s.interState;
  const gross = s.items.reduce((t, i) => t + i.price * i.qty, 0);
  const disc = round2(s.items.reduce((t, i) => t + i.discount, 0) + s.billDiscount);
  return {
    ...base(db, s.no.replace(/\//g, "-"), s.status === "Cancelled" ? "CANCELLED INVOICE" : "TAX INVOICE"), thermal,
    meta: [["Invoice No", s.no], ["Date", fdate(s.date)], ["Place of Supply", s.placeOfSupply], ["Pricing", s.inclusive ? "GST inclusive" : "GST exclusive"]],
    parties: [{ title: "Bill To", lines: lines(c?.name, c?.address, c?.state, c?.phone && `Ph: ${c.phone}`, c?.gstin && `GSTIN: ${c.gstin}`) }],
    head: ["#", "Item", "HSN", "Qty", "Rate", "Disc.", "Taxable", ...(inter ? ["IGST"] : ["CGST", "SGST"]), "Total"],
    numeric: inter ? [3, 4, 5, 6, 7, 8] : [3, 4, 5, 6, 7, 8, 9],
    rows: s.items.map((i, x) => {
      const r = bill.rows[x];
      return [String(x + 1), i.name + (i.serials.length ? `\nS/N: ${i.serials.join(", ")}` : ""), i.hsn, String(i.qty), money(i.price), money(round2(i.discount + r.billShare)), money(r.taxable),
        ...(inter ? [`${money(r.igst)}\n@${r.rate}%`] : [`${money(r.cgst)}\n@${r.rate / 2}%`, `${money(r.sgst)}\n@${r.rate / 2}%`]), money(r.total)];
    }),
    items: s.items.map((i, x) => ({ name: i.name, sub: `${i.qty} x ${money(i.price)}  HSN ${i.hsn}  GST ${i.gstRate}%${i.serials.length ? `\n${i.serials.join(", ")}` : ""}`, amount: money(bill.rows[x].total) })),
    totals: [
      ["Gross amount", rs(gross)], ...(disc ? [["Discount", "- " + rs(disc)] as [string, string]] : []), ["Taxable value", rs(s.taxable)],
      ...(inter ? [["IGST", rs(s.igst)] as [string, string]] : [["CGST", rs(s.cgst)], ["SGST", rs(s.sgst)]] as [string, string][]),
      ["Round off", rs(s.roundOff)], ["Grand Total", rs(s.total)], ...(credit ? [["Less: returns", "- " + rs(credit)] as [string, string]] : []),
      ["Paid", rs(paid)], ["Balance due", rs(s.status === "Cancelled" ? 0 : round2(s.total - credit - paid))],
    ],
    words: amountInWords(s.total),
    taxHead: ["GST Rate", "Taxable", "CGST", "SGST", "IGST"],
    taxRows: bill.breakdown.map((b) => [`${b.rate}%`, money(b.taxable), money(b.cgst), money(b.sgst), money(b.igst)]),
    notes: [{ title: "Payment Details", text: methods.join(", ") || "On credit" }, { title: "Terms & Conditions", text: db.settings.invoice.terms }],
  };
}

export function purchaseDoc(db: DB, p: Purchase, kind: "Purchase Order" | "Purchase Invoice"): Doc {
  const s = db.suppliers.find((x) => x.id === p.supplierId)!;
  const paid = paidFor(db, "purchase", p.id);
  return {
    ...base(db, `${p.no}-${kind.split(" ")[1]}`, kind.toUpperCase()),
    meta: [["PO No", p.no], ["Date", fdate(p.date)], ["Status", p.status], ...(p.supplierInvoice ? [["Supplier Inv.", p.supplierInvoice] as [string, string]] : [])],
    parties: [{ title: "Supplier", lines: lines(s?.company, s?.contact, s?.address, s?.state, s?.phone && `Ph: ${s.phone}`, s?.gstin && `GSTIN: ${s.gstin}`) }],
    head: ["#", "Item", "Ordered", "Received", "Rate", "Disc.", "GST %", "Amount"], numeric: [2, 3, 4, 5, 6, 7],
    rows: p.items.map((i, x) => [String(x + 1), i.name, String(i.qty), String(i.received), money(i.rate), money(i.discount), `${i.gstRate}%`, money((i.qty * i.rate - i.discount) * (1 + i.gstRate / 100))]),
    totals: [["Taxable value", rs(p.taxable)], ["GST", rs(p.gst)], ["Transport", rs(p.transport)], ["Other charges", rs(p.other)], ...(p.discount ? [["Discount", "- " + rs(p.discount)] as [string, string]] : []),
      ["Total", rs(p.total)], ...(kind === "Purchase Invoice" ? [["Paid", rs(paid)], ["Pending", rs(Math.max(p.total - creditNotes(db, p.id) - paid, 0))]] as [string, string][] : [])],
    words: amountInWords(p.total), notes: p.notes ? [{ title: "Notes", text: p.notes }] : [], footer: "",
  };
}

export function dispatchDoc(db: DB, o: Order, kind: "Delivery Challan" | "Dispatch Slip"): Doc {
  const c = db.customers.find((x) => x.id === o.customerId)!;
  const d = o.dispatch!;
  const sale = db.sales.find((s) => s.id === o.saleId);
  return {
    ...base(db, `${o.no}-${kind.split(" ")[1]}`, kind.toUpperCase()),
    meta: [["Order No", o.no], ["Invoice", sale?.no || "—"], ["Dispatch Date", fdate(d.date)], ["Expected", fdate(d.expected)]],
    parties: [{ title: "Ship To", lines: lines(c.name, d.address, `Ph: ${c.phone}`) }, { title: "Courier", lines: lines(d.courier, `Tracking: ${d.tracking || "—"}`, `Status: ${d.status}`) }],
    head: ["#", "Item", "Serial / IMEI", "Qty"], numeric: [3],
    rows: o.items.map((i, x) => [String(x + 1), i.name, i.serials.join(", ") || "—", String(i.qty)]),
    totals: [["Total packages / units", String(o.items.reduce((t, i) => t + i.qty, 0))], ...(kind === "Delivery Challan" ? [["Goods value", rs(o.total)] as [string, string]] : [])],
    notes: kind === "Delivery Challan" ? [{ title: "Receiver", text: "Received the above goods in good condition.\n\nName & Signature: ______________________" }] : [], footer: "",
  };
}

export function repairDoc(db: DB, r: Repair, kind: "Job Sheet" | "Service Receipt"): Doc {
  const c = db.customers.find((x) => x.id === r.customerId)!;
  const cost = r.finalCost || r.estimate;
  return {
    ...base(db, `${r.no}-${kind.split(" ")[1]}`, `REPAIR ${kind.toUpperCase()}`),
    meta: [["Job No", r.no], ["Received", fdate(r.date)], ["Status", r.status], ["Expected", fdate(r.expected)]],
    parties: [{ title: "Customer", lines: lines(c.name, `Ph: ${c.phone}`, c.address) }, { title: "Device", lines: lines(`${r.deviceType}: ${r.brand} ${r.model}`, `IMEI/Serial: ${r.serial || "—"}`, `Technician: ${r.technician || "Not assigned"}`) }],
    head: ["Particulars", "Details"], numeric: [],
    rows: [["Problem reported", r.problem], ["Device condition", r.condition || "—"], ["Accessories received", r.accessories || "None"]],
    totals: [[r.finalCost ? "Final cost" : "Estimated cost", rs(cost)], ["Advance / paid", rs(paidFor(db, "repair", r.id))], ["Balance", rs(repairBalance(db, r))]],
    words: kind === "Service Receipt" ? amountInWords(cost) : undefined,
    notes: [{ title: "Terms", text: kind === "Job Sheet" ? "Estimate may change after diagnosis. Please back up your data — the store is not responsible for data loss. Devices not collected within 30 days attract storage charges." : "Repaired parts carry a 30-day service warranty. Physical or liquid damage is not covered." }],
  };
}

export const reportDoc = (db: DB, title: string, period: string, head: string[], rows: string[][], numeric: number[], totals: [string, string][]): Doc => ({
  ...base(db, title.toLowerCase().replace(/\W+/g, "-"), title.toUpperCase()), meta: [["Period", period], ["Generated", fdate(new Date().toISOString())]], parties: [], head, rows, numeric, totals, signature: "", footer: "",
});

/* ---------- HTML ---------- */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\n/g, "<br>");
const logoHTML = (b: Doc["business"], size: number) =>
  b.logo.startsWith("data:image/") ? `<img src="${b.logo.replace(/"/g, "")}" style="height:${size}px;max-width:${size * 3}px;object-fit:contain">`
    : `<div style="width:${size}px;height:${size}px;border-radius:8px;background:#2563EB;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:${size / 2}px">${esc(b.name[0] || "E")}</div>`;

export function toHTML(d: Doc): string {
  const b = d.business;
  if (d.thermal) {
    return `<!doctype html><meta charset="utf-8"><style>@page{size:80mm auto;margin:0}*{box-sizing:border-box}body{font:11px/1.4 'Courier New',monospace;width:72mm;margin:0 auto;padding:4mm 0;color:#000;background:#fff}
.c{text-align:center}.r{display:flex;justify-content:space-between;gap:6px}hr{border:0;border-top:1px dashed #000;margin:5px 0}small{font-size:10px}</style>
<div class="c">${logoHTML(b, 34)}<br><b style="font-size:13px">${esc(b.name)}</b><br><small>${esc(b.address)}<br>Ph: ${esc(b.phone)}<br>GSTIN: ${esc(b.gstin)}</small><br><b>${esc(d.title)}</b></div><hr>
${d.meta.slice(0, 2).map(([k, v]) => `<div class="r"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join("")}<div>${esc(d.parties[0]?.lines[0] || "")}</div><hr>
${d.items!.map((i) => `<div class="r"><b>${esc(i.name)}</b><span>${i.amount}</span></div><small>${esc(i.sub)}</small>`).join("")}<hr>
${d.totals.map(([k, v]) => `<div class="r"${k === "Grand Total" ? ' style="font-weight:700;font-size:13px"' : ""}><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join("")}<hr>
<small>${esc(d.notes[0]?.text || "")}</small><div class="c">${esc(d.footer)}</div>`;
  }
  const table = (head: string[], rows: string[][], num: number[]) =>
    `<table><thead><tr>${head.map((h, i) => `<th class="${num.includes(i) ? "n" : ""}">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td class="${num.includes(i) ? "n" : ""}">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  return `<!doctype html><meta charset="utf-8"><style>@page{size:A4;margin:10mm}*{box-sizing:border-box}body{font:11.5px/1.45 Segoe UI,Arial,sans-serif;color:#0F172A;background:#fff;margin:0;padding:18px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:18px;margin:0}h2{font-size:15px;margin:0 0 4px;color:#2563EB;letter-spacing:.04em}table{width:100%;border-collapse:collapse;margin-top:10px}th{background:#F1F5F9;text-align:left;font-size:10.5px;text-transform:uppercase;color:#475569}
th,td{border:1px solid #E2E8F0;padding:5px 7px;vertical-align:top}.n{text-align:right;white-space:nowrap}.flex{display:flex;justify-content:space-between;gap:16px}.m{color:#64748B}tr{break-inside:avoid}</style>
<div class="flex" style="border-bottom:2px solid #2563EB;padding-bottom:10px"><div style="display:flex;gap:10px">${logoHTML(b, 46)}<div><h1>${esc(b.name)}</h1><div class="m">${esc(b.address)}<br>Ph: ${esc(b.phone)} · ${esc(b.email)}<br>GSTIN: <b>${esc(b.gstin)}</b> · State: ${esc(b.state)}</div></div></div>
<div style="text-align:right"><h2>${esc(d.title)}</h2>${d.meta.map(([k, v]) => `<div><span class="m">${esc(k)}:</span> <b>${esc(v)}</b></div>`).join("")}</div></div>
<div class="flex" style="margin-top:10px">${d.parties.map((p) => `<div style="flex:1"><div class="m" style="text-transform:uppercase;font-size:10px">${esc(p.title)}</div><b>${esc(p.lines[0] || "")}</b><br>${p.lines.slice(1).map(esc).join("<br>")}</div>`).join("")}</div>
${table(d.head, d.rows, d.numeric)}
<div class="flex" style="margin-top:10px;align-items:flex-start"><div style="flex:1.4">${d.words ? `<div><span class="m">Amount in words:</span><br><b>${esc(d.words)}</b></div>` : ""}${d.taxRows ? table(d.taxHead!, d.taxRows, [1, 2, 3, 4]) : ""}</div>
<div style="flex:1">${d.totals.map(([k, v]) => `<div class="flex" style="padding:2px 0;${/Grand Total|^Total$/.test(k) ? "border-top:1px solid #0F172A;border-bottom:1px solid #0F172A;font-weight:700;font-size:13.5px" : ""}"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join("")}</div></div>
${d.notes.map((n) => `<div style="margin-top:10px"><b>${esc(n.title)}</b><div class="m">${esc(n.text)}</div></div>`).join("")}
${d.signature ? `<div style="margin-top:36px;text-align:right"><div style="display:inline-block;border-top:1px solid #94A3B8;padding:4px 20px">${esc(d.signature)}<br><span class="m">For ${esc(b.name)}</span></div></div>` : ""}
<div class="m" style="text-align:center;margin-top:14px">${esc(d.footer)}</div>`;
}

/* ---------- PDF ---------- */
const ascii = (s: string) => s.replace(/₹\s?/g, "Rs. ").replace(/[·—–]/g, "-").replace(/×/g, "x").replace(/[^\x20-\x7E\n]/g, "?");

export function toPDF(d: Doc, paper = "A4"): jsPDF {
  const b = d.business;
  if (d.thermal) {
    const draw = (pdf: jsPDF) => {
      let y = 7;
      const center = (t: string, size = 8, bold = false) => { pdf.setFont("courier", bold ? "bold" : "normal").setFontSize(size); pdf.splitTextToSize(ascii(t), 72).forEach((l: string) => { pdf.text(l, 40, y, { align: "center" }); y += size * 0.42; }); };
      const row = (l: string, r: string, bold = false) => {
        pdf.setFont("courier", bold ? "bold" : "normal").setFontSize(8);
        const w = pdf.splitTextToSize(ascii(l), 70 - pdf.getTextWidth(ascii(r)));
        pdf.text(ascii(r), 76, y, { align: "right" }); w.forEach((x: string) => { pdf.text(x, 4, y); y += 3.5; });
      };
      const rule = () => { pdf.setLineDashPattern([1, 1], 0).line(4, y - 1.5, 76, y - 1.5); y += 2.5; };
      center(b.name, 11, true); center(b.address, 7); center(`Ph: ${b.phone}`, 7); center(`GSTIN: ${b.gstin}`, 7); center(d.title, 9, true); y += 2; rule();
      d.meta.slice(0, 2).forEach(([k, v]) => row(k, v)); row(d.parties[0]?.lines[0] || "", ""); rule();
      d.items!.forEach((i) => { row(i.name, i.amount, true); pdf.setFont("courier", "normal").setFontSize(7); pdf.splitTextToSize(ascii(i.sub), 72).forEach((x: string) => { pdf.text(x, 4, y); y += 3; }); y += 1; });
      rule(); d.totals.forEach(([k, v]) => row(k, v, k === "Grand Total")); rule(); center(d.notes[0]?.text || "", 7); center(d.footer, 8);
      return y + 4;
    };
    const height = draw(new jsPDF({ unit: "mm", format: [80, 1000] }));
    const pdf = new jsPDF({ unit: "mm", format: [80, Math.max(height, 85)] });
    draw(pdf);
    return pdf;
  }
  const pdf = new jsPDF({ unit: "mm", format: paper === "A5" ? "a5" : paper === "Letter" ? "letter" : "a4" });
  const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), M = 10;
  const text = (t: string | string[], x: number, y: number, size = 9, bold = false, align: "left" | "right" | "center" = "left") =>
    pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).text(Array.isArray(t) ? t.map(ascii) : ascii(t), x, y, { align });
  let x = M;
  if (b.logo.startsWith("data:image/png") || b.logo.startsWith("data:image/jpeg")) {
    try { const p = pdf.getImageProperties(b.logo); const h = 14, w = Math.min((h * p.width) / p.height, 40); pdf.addImage(b.logo, M, M, w, h); x = M + w + 3; } catch { /* unreadable logo */ }
  }
  text(b.name, x, M + 5, 14, true);
  const addr = pdf.setFontSize(8).splitTextToSize(ascii(b.address), W / 2 - x + 5) as string[];
  text([...addr, `Ph: ${b.phone}  ${b.email}`, `GSTIN: ${b.gstin}  State: ${b.state}`], x, M + 9.5, 8);
  text(d.title, W - M, M + 5, 13, true, "right");
  d.meta.forEach(([k, v], i) => text(`${k}: ${v}`, W - M, M + 10.5 + i * 4, 8.5, false, "right"));
  let y = M + Math.max(12 + (addr.length + 2) * 3.6, 12 + d.meta.length * 4);
  pdf.setDrawColor(37, 99, 235).setLineWidth(0.5).line(M, y, W - M, y);
  y += 5;
  if (d.parties.length) {
    const col = (W - 2 * M) / d.parties.length;
    let max = 0;
    d.parties.forEach((p, i) => {
      const px = M + i * col;
      text(p.title.toUpperCase(), px, y, 7.5);
      const body = pdf.setFontSize(8.5).splitTextToSize(ascii(p.lines.join("\n")), col - 4) as string[];
      text(body, px, y + 4, 8.5);
      max = Math.max(max, body.length * 3.8 + 6);
    });
    y += max;
  }
  const style = { fontSize: d.head.length > 8 ? 7 : 8.5, cellPadding: 1.6, lineColor: [226, 232, 240] as [number, number, number], lineWidth: 0.1 };
  const table = (head: string[], rows: string[][], num: number[], startY: number, right = M) =>
    autoTable(pdf, {
      head: [head.map(ascii)], body: rows.map((r) => r.map(ascii)), startY, margin: { left: M, right }, theme: "grid", styles: style,
      headStyles: { fillColor: [241, 245, 249], textColor: [71, 85, 105] },
      didParseCell: (h) => { if (num.includes(h.column.index)) h.cell.styles.halign = "right"; },
    });
  table(d.head, d.rows, d.numeric, y);
  y = (pdf as any).lastAutoTable.finalY + 6;
  const room = (need: number) => { if (y + need > H - M) { pdf.addPage(); y = M + 6; } };
  room(Math.max(d.totals.length * 4.6, (d.taxRows?.length || 0) * 6 + 18));
  const top = y, tx = W * 0.6;
  d.totals.forEach(([k, v]) => { const big = /Grand Total|^Total$/.test(k); text(k, tx, y, big ? 10.5 : 8.5, big); text(v, W - M, y, big ? 10.5 : 8.5, big, "right"); y += big ? 5.6 : 4.4; });
  let ly = top;
  if (d.words) { const w = pdf.setFontSize(8.5).splitTextToSize(ascii(d.words), tx - M - 8) as string[]; text("Amount in words:", M, ly, 7.5); text(w, M, ly + 4, 8.5, true); ly += w.length * 3.8 + 6; }
  if (d.taxRows) { table(d.taxHead!, d.taxRows, [1, 2, 3, 4], ly, W - tx + 6); ly = (pdf as any).lastAutoTable.finalY + 4; }
  y = Math.max(y, ly) + 4;
  d.notes.forEach((n) => {
    const body = pdf.setFontSize(8).splitTextToSize(ascii(n.text), W - 2 * M) as string[];
    room(body.length * 3.5 + 8);
    text(n.title, M, y, 9, true); text(body, M, y + 4, 8); y += body.length * 3.5 + 7;
  });
  if (d.signature) { room(24); y += 14; pdf.setDrawColor(148, 163, 184).setLineWidth(0.2).line(W - M - 55, y, W - M, y); text(d.signature, W - M, y + 4, 8.5, false, "right"); text(`For ${b.name}`, W - M, y + 8, 7.5, false, "right"); y += 12; }
  if (d.footer) { room(8); text(d.footer, W / 2, y + 4, 8.5, false, "center"); }
  return pdf;
}
