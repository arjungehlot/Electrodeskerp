import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Ban, CheckCheck, Eye, FileText, IndianRupee, PackageCheck, Pencil, Plus, Send, Trash2, Undo2 } from "lucide-react";
import { useStore } from "../store/store";
import { creditNotes, isTracked, paidFor, payStatus, purchaseBalance, receivePurchase, savePurchase, setPurchaseStatus } from "../lib/logic";
import { fdate, inr, today } from "../lib/format";
import { calcPurchase } from "../lib/gst";
import { purchaseDoc } from "../lib/docs";
import type { Purchase, PurchaseItem } from "../lib/types";
import { Badge, DataTable, Drawer, Field, IconBtn, Info, MiniTable, PageHeader, Select, Tiles, Section, Stats } from "../components/ui";
import { NameCell, PaymentDrawer, PayTarget, SupplierForm } from "../components/shared";
import { DocDrawer } from "../components/DocDrawer";

export default function Purchases() {
  const { db, run, confirm } = useStore();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [receive, setReceive] = useState("");
  const [pay, setPay] = useState<PayTarget | null>(null);
  const [doc, setDoc] = useState<{ id: string; kind: "Purchase Order" | "Purchase Invoice" } | null>(null);
  const supplier = (p: Purchase) => db.suppliers.find((s) => s.id === p.supplierId)?.company || "—";
  const open = db.purchases.find((p) => p.id === params.get("open"));
  const due = (p: Purchase) => (p.status === "Cancelled" ? 0 : Math.max(p.total - creditNotes(db, p.id) - paidFor(db, "purchase", p.id), 0));
  const paySt = (p: Purchase) => payStatus(p.total - creditNotes(db, p.id), paidFor(db, "purchase", p.id));
  const status = (p: Purchase, s: "Ordered" | "Completed" | "Cancelled") => {
    const go = () => run((x) => setPurchaseStatus(x, p.id, s), `${p.no} marked ${s}`);
    if (s === "Cancelled") confirm({ title: `Cancel ${p.no}?`, message: "Any advance paid will be recorded as refunded. Inventory is not affected.", danger: true, confirmText: "Cancel purchase", onConfirm: go });
    else go();
  };
  const doP = () => setPay({ refType: "purchase", refId: open!.id, title: open!.no, due: due(open!) });
  const rows = [...db.purchases].sort((a, b) => b.date.localeCompare(a.date));
  const dp = doc && db.purchases.find((p) => p.id === doc.id);
  return (
    <>
      <PageHeader title="Purchases" sub="Draft → Ordered → Partially Received → Received → Completed"><button className="btn-primary" onClick={() => nav("/purchases/new")}><Plus size={15} /> New Purchase</button></PageHeader>
      <Tiles items={[{ label: "Purchases", value: String(db.purchases.length) }, { label: "Ordered value", value: inr(rows.filter((p) => !["Draft", "Cancelled"].includes(p.status)).reduce((t, p) => t + p.total, 0)) },
        { label: "Payable on received goods", value: inr(rows.reduce((t, p) => t + Math.max(purchaseBalance(db, p), 0), 0)), tone: "text-danger" }, { label: "Awaiting goods", value: String(rows.filter((p) => ["Ordered", "Partially Received"].includes(p.status)).length), tone: "text-warning" }]} />
      <DataTable rows={rows} csv="purchases" search="Search PO, supplier, invoice…" dateOf={(p) => p.date} onRowClick={(p) => setParams({ open: p.id })}
        filters={[{ label: "Status", options: ["Draft", "Ordered", "Partially Received", "Received", "Completed", "Cancelled"], get: (p) => p.status }, { label: "Supplier", options: db.suppliers.map((s) => s.company), get: supplier }]}
        actions={(p) => <>
          <IconBtn icon={Eye} label="View" onClick={() => setParams({ open: p.id })} />
          {["Ordered", "Partially Received"].includes(p.status) && <IconBtn icon={PackageCheck} label="Receive goods" onClick={() => setReceive(p.id)} />}
          {["Draft", "Ordered"].includes(p.status) && <IconBtn icon={Pencil} label="Edit" onClick={() => nav(`/purchases/${p.id}/edit`)} />}
          <IconBtn icon={FileText} label="PDF" onClick={() => setDoc({ id: p.id, kind: ["Draft", "Ordered"].includes(p.status) ? "Purchase Order" : "Purchase Invoice" })} />
        </>}
        columns={[
          { header: "Purchase", value: (p) => p.no, render: (p) => p.no },
          { header: "Date", value: (p) => p.date, render: (p) => <span className="whitespace-nowrap text-slate-600">{fdate(p.date)}</span> },
          { header: "Supplier", value: supplier },
          { header: "Supplier inv.", value: (p) => p.supplierInvoice || "—", hide: "xl" },
          { header: "Received", value: (p) => p.items.reduce((t, i) => t + i.received, 0), render: (p) => `${p.items.reduce((t, i) => t + i.received, 0)} / ${p.items.reduce((t, i) => t + i.qty, 0)}`, right: true, hide: "lg" },
          { header: "Total", value: (p) => p.total, render: (p) => <b>{inr(p.total)}</b>, right: true },
          { header: "Pending", value: due, render: (p) => (due(p) ? inr(due(p)) : "—"), right: true, hide: "md" },
          { header: "Payment", value: paySt, render: (p) => <Badge>{p.status === "Cancelled" ? "Cancelled" : paySt(p)}</Badge>, hide: "sm" },
          { header: "Status", value: (p) => p.status, render: (p) => <Badge>{p.status}</Badge> },
        ]} />
      <Drawer open={!!open} onClose={() => setParams({})} title={open?.no || ""} sub={open && `${supplier(open)} · ${fdate(open.date)}`} size="lg"
        footer={open && <>
          {["Draft", "Ordered"].includes(open.status) && <button className="btn-outline" onClick={() => status(open, "Cancelled")}><Ban size={14} /> Cancel</button>}
          {["Draft", "Ordered"].includes(open.status) && <button className="btn-outline" onClick={() => nav(`/purchases/${open.id}/edit`)}><Pencil size={14} /> Edit</button>}
          {open.items.some((i) => i.received) && <button className="btn-outline" onClick={() => nav(`/returns?purchase=${open.id}`)}><Undo2 size={14} /> Return</button>}
          {open.status !== "Cancelled" && due(open) > 0 && <button className="btn-outline" onClick={doP}><IndianRupee size={14} /> Pay</button>}
          <button className="btn-outline" onClick={() => setDoc({ id: open.id, kind: "Purchase Order" })}><FileText size={14} /> PO</button>
          {open.items.some((i) => i.received) && <button className="btn-outline" onClick={() => setDoc({ id: open.id, kind: "Purchase Invoice" })}><FileText size={14} /> Invoice</button>}
          {open.status === "Draft" && <button className="btn-primary" onClick={() => status(open, "Ordered")}><Send size={14} /> Confirm order</button>}
          {["Ordered", "Partially Received"].includes(open.status) && <button className="btn-primary" onClick={() => setReceive(open.id)}><PackageCheck size={14} /> Receive goods</button>}
          {open.status === "Received" && <button className="btn-primary" onClick={() => status(open, "Completed")}><CheckCheck size={14} /> Mark completed</button>}
        </>}>
        {open && <div className="space-y-2.5">
          <Stats items={[["Purchase total", inr(open.total), "blue"], ["Paid", inr(paidFor(db, "purchase", open.id)), "green"], ["Pending", inr(due(open)), due(open) ? "red" : "slate"]]} />
          <Info rows={[["Status", <Badge>{open.status}</Badge>], ["Payment", <Badge>{paySt(open)}</Badge>], ["Supplier invoice", open.supplierInvoice]]} />
          <MiniTable head={["Product", "Ordered", "Received", "Pending", "Rate", "GST"]} right={[1, 2, 3, 4, 5]} rows={open.items.map((i) => [i.name, i.qty, i.received, i.qty - i.received, inr(i.rate), `${i.gstRate}%`])} />
          <Info rows={[["Taxable", inr(open.taxable)], ["GST", inr(open.gst)], ["Transport", inr(open.transport)], ["Other charges", inr(open.other)], ["Discount", inr(open.discount)], ["Notes", open.notes]]} />
          <Section title="Payment history">
            <MiniTable head={["Date", "Receipt", "Method", "Amount"]} right={[3]} rows={db.payments.filter((p) => p.refType === "purchase" && p.refId === open.id).map((p) => [fdate(p.date), p.no, `${p.method}${p.kind === "refund" ? " (refund)" : ""}`, inr(p.amount)])} />
          </Section>
        </div>}
      </Drawer>
      {receive && <Receive id={receive} onClose={() => setReceive("")} />}
      <PaymentDrawer target={pay} onClose={() => setPay(null)} />
      {doc && dp && <DocDrawer make={() => purchaseDoc(db, dp, doc.kind)} onClose={() => setDoc(null)} />}
    </>
  );
}

function Receive({ id, onClose }: { id: string; onClose: () => void }) {
  const { db, run } = useStore();
  const p = db.purchases.find((x) => x.id === id)!;
  const [invoice, setInvoice] = useState(p.supplierInvoice);
  const [date, setDate] = useState(today());
  const [rows, setRows] = useState(() => p.items.map((i) => ({ qty: i.qty - i.received, text: "" })));
  const save = () => run((x) => receivePurchase(x, id, rows.map((r) => ({ qty: r.qty, serials: r.text.split(/[\n,]+/) })), invoice, date), "Goods received, inventory updated") && onClose();
  const set = (i: number, patch: Partial<{ qty: number; text: string }>) => setRows(rows.map((r, x) => (x === i ? { ...r, ...patch } : r)));
  return (
    <Drawer open top onClose={onClose} title={`Receive goods · ${p.no}`} sub="Stock increases only for the quantities received here" size="md"
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Mark as received</button></>}>
      <div className="card space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Supplier invoice number"><input className="input" value={invoice} onChange={(e) => setInvoice(e.target.value)} /></Field>
          <Field label="Purchase date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        {p.items.map((it, i) => {
          const prod = db.products.find((x) => x.id === it.productId);
          const pending = it.qty - it.received;
          if (!prod || !pending) return null;
          const count = rows[i].text.split(/[\n,]+/).filter((s) => s.trim()).length;
          return (
            <div key={it.productId} className="rounded border border-line p-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium">{it.name}<span className="block text-[11px] text-muted">Ordered {it.qty} · received {it.received} · pending {pending}</span></p>
                <label className="text-[11px] text-muted">Receiving<input type="number" min={0} max={pending} className="input !w-20" value={rows[i].qty} onChange={(e) => set(i, { qty: Math.min(pending, Math.max(0, Math.floor(+e.target.value))) })} /></label>
              </div>
              {isTracked(db, prod) && rows[i].qty > 0 && <Field className="mt-2" label={`IMEI / serial numbers (${count} of ${rows[i].qty})`} hint="One per line — scan each device"><textarea className="input font-mono" rows={Math.min(rows[i].qty, 5)} value={rows[i].text} onChange={(e) => set(i, { text: e.target.value })} /></Field>}
            </div>
          );
        })}
      </div>
    </Drawer>
  );
}

export function PurchaseEditor() {
  const { id } = useParams();
  const { db } = useStore();
  const existing = db.purchases.find((p) => p.id === id);
  return <Editor key={id || "new"} existing={existing} />;
}

function Editor({ existing }: { existing?: Purchase }) {
  const { db, run } = useStore();
  const nav = useNavigate();
  const [f, setF] = useState({ supplierId: existing?.supplierId || "", supplierInvoice: existing?.supplierInvoice || "", date: existing?.date || today(), transport: existing?.transport || 0, other: existing?.other || 0, discount: existing?.discount || 0, notes: existing?.notes || "" });
  const [items, setItems] = useState<PurchaseItem[]>(existing?.items || []);
  const [adding, setAdding] = useState(false);
  const t = calcPurchase(items, f.transport, f.other, f.discount);
  const add = (pid: string) => {
    const p = db.products.find((x) => x.id === pid);
    if (p && !items.some((i) => i.productId === pid)) setItems([...items, { productId: pid, name: p.name, qty: 1, received: 0, rate: Math.round((p.purchasePrice * 100) / (100 + p.gstRate)), discount: 0, gstRate: p.gstRate }]);
  };
  const set = (i: number, patch: Partial<PurchaseItem>) => setItems(items.map((l, x) => (x === i ? { ...l, ...patch } : l)));
  const save = (status: "Draft" | "Ordered") => {
    const r = run((x) => savePurchase(x, { ...f, items }, status, existing?.id), status === "Draft" ? "Draft saved" : "Purchase order confirmed");
    if (r) nav(`/purchases?open=${r.value.id}`);
  };
  const num = (k: "transport" | "other" | "discount", label: string) => (
    <Field label={label}><input type="number" min={0} className="input" value={f[k] || ""} onChange={(e) => setF({ ...f, [k]: Math.max(0, +e.target.value) })} /></Field>
  );
  if (existing && !["Draft", "Ordered"].includes(existing.status)) return <PageHeader title={existing.no} sub="Goods have been received, so this purchase can no longer be edited."><button className="btn-outline" onClick={() => nav("/purchases")}>Back</button></PageHeader>;
  return (
    <>
      <PageHeader title={existing ? `Edit ${existing.no}` : "New Purchase"} sub="Inventory is not changed until goods are received"><button className="btn-outline" onClick={() => nav("/purchases")}>Back to list</button></PageHeader>
      <div className="grid gap-3 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-3">
          <div className="card grid gap-3 p-3 sm:grid-cols-3">
            <Field label="Supplier">
              <div className="flex gap-1.5"><Select value={f.supplierId} placeholder="Select supplier…" onChange={(v) => setF({ ...f, supplierId: v })} options={db.suppliers.map((s) => ({ value: s.id, label: s.company }))} />
                <button type="button" className="btn-outline !px-2.5" onClick={(e) => { e.preventDefault(); setAdding(true); }} aria-label="Add supplier" title="Add supplier"><Plus size={15} /></button></div>
            </Field>
            <Field label="Purchase date"><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
            <Field label="Supplier invoice no. (optional)"><input className="input" value={f.supplierInvoice} onChange={(e) => setF({ ...f, supplierInvoice: e.target.value })} /></Field>
          </div>
          <div className="card overflow-hidden">
            <div className="border-b border-line p-2"><Select value="" placeholder="+ Add product to purchase…" onChange={add} options={db.products.map((p) => ({ value: p.id, label: `${p.name} · ${p.condition} · ${p.sku}` }))} /></div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50"><tr>{["Product", "Qty", "Rate (ex GST)", "Discount", "GST %", "Amount", ""].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
                <tbody>
                  {items.map((l, i) => (
                    <tr key={l.productId} className="border-t border-line">
                      <td className="td min-w-[160px] font-medium">{l.name}</td>
                      {(["qty", "rate", "discount"] as const).map((k) => <td key={k} className="td"><input type="number" min={0} className={`input !h-7 ${k === "qty" ? "!w-16" : "!w-24"}`} aria-label={k} value={l[k]} onChange={(e) => set(i, { [k]: Math.max(0, k === "qty" ? Math.floor(+e.target.value) : +e.target.value) })} /></td>)}
                      <td className="td"><Select className="!h-7 !w-20" value={String(l.gstRate)} onChange={(v) => set(i, { gstRate: +v })} options={db.settings.tax.rates.map(String)} /></td>
                      <td className="td text-right font-medium tabular-nums">{inr((l.qty * l.rate - l.discount) * (1 + l.gstRate / 100))}</td>
                      <td className="td"><IconBtn icon={Trash2} label="Remove" danger onClick={() => setItems(items.filter((_, x) => x !== i))} /></td>
                    </tr>
                  ))}
                  {!items.length && <tr><td colSpan={7} className="td py-8 text-center text-muted">Add products using the selector above</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="card h-fit space-y-3 p-3">
          {num("transport", "Transport charges ₹")}{num("other", "Additional charges ₹")}{num("discount", "Bill discount ₹")}
          <Field label="Notes"><textarea className="input" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          <div className="space-y-1 border-t border-line pt-2 text-[13px]">
            <div className="flex justify-between text-muted"><span>Taxable</span><span>{inr(t.taxable)}</span></div>
            <div className="flex justify-between text-muted"><span>GST</span><span>{inr(t.gst)}</span></div>
            <div className="flex justify-between text-lg font-bold"><span>Total</span><span className="text-primary">{inr(t.total)}</span></div>
          </div>
          {existing?.status !== "Ordered" && <button className="btn-outline w-full" onClick={() => save("Draft")}>Save as draft</button>}
          <button className="btn-primary w-full" onClick={() => save("Ordered")}>{existing?.status === "Ordered" ? "Update order" : "Confirm purchase order"}</button>
        </div>
      </div>
      <SupplierForm open={adding} onClose={() => setAdding(false)} onSaved={(sid) => setF((x) => ({ ...x, supplierId: sid }))} />
    </>
  );
}
