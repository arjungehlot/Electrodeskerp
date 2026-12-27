import { useState } from "react";
import { Laptop, Smartphone, Monitor, Tablet, Headphones, Cpu, Box, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { useStore } from "../store/store";
import { FormDrawer, v } from "./FormDrawer";
import { cx, initials, Select } from "./ui";
import { settle, stockOf, uid, saleBalance, repairBalance, paidFor, purchaseBalance } from "../lib/logic";
import { inr } from "../lib/format";
import { METHODS, STATES, type Product, type Line } from "../lib/types";

const icons: Record<string, typeof Box> = { "cat-lap": Laptop, "cat-mob": Smartphone, "cat-des": Monitor, "cat-tab": Tablet, "cat-acc": Headphones, "cat-com": Cpu };
const thumbTones: Record<string, string> = { "cat-lap": "border-blue-100 bg-blue-50 text-blue-600", "cat-mob": "border-violet-100 bg-violet-50 text-violet-600", "cat-des": "border-cyan-100 bg-cyan-50 text-cyan-600", "cat-tab": "border-emerald-100 bg-emerald-50 text-emerald-600", "cat-acc": "border-amber-100 bg-amber-50 text-amber-600", "cat-com": "border-rose-100 bg-rose-50 text-rose-600" };
export function Thumb({ p, size = 32 }: { p: Pick<Product, "image" | "categoryId">; size?: number }) {
  const Icon = icons[p.categoryId] || Box;
  return p.image ? <img src={p.image} alt="" className="shrink-0 rounded border border-line object-cover" style={{ width: size, height: size }} />
    : <span className={cx("flex shrink-0 items-center justify-center rounded-lg border", thumbTones[p.categoryId] || "border-slate-200 bg-slate-50 text-slate-500")} style={{ width: size, height: size }}><Icon size={size * 0.52} strokeWidth={1.6} /></span>;
}

export const NameCell = ({ title, sub }: { title: string; sub?: string }) => (
  <div className="min-w-[130px]"><p className="font-medium leading-tight">{title}</p>{sub && <p className="text-[11px] leading-tight text-muted">{sub}</p>}</div>
);

const avatarTones = ["bg-blue-100 text-blue-700", "bg-emerald-100 text-emerald-700", "bg-violet-100 text-violet-700", "bg-amber-100 text-amber-700", "bg-rose-100 text-rose-700", "bg-cyan-100 text-cyan-700"];
export const Person = ({ name, sub }: { name: string; sub?: string }) => (
  <div className="flex items-center gap-2">
    <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold", avatarTones[[...name].reduce((t, c) => t + c.charCodeAt(0), 0) % 6])}>{initials(name)}</span>
    <div className="min-w-0"><p className="whitespace-nowrap font-semibold leading-tight text-ink">{name}</p>{sub && <p className="text-[11px] leading-tight text-muted">{sub}</p>}</div>
  </div>
);

export interface PayTarget { refType: "sale" | "purchase" | "repair" | "opening"; refId: string; title: string; due: number }
export function PaymentDrawer({ target, onClose }: { target: PayTarget | null; onClose: () => void }) {
  const { run, db } = useStore();
  if (!target) return null;
  const out = target.refType === "purchase" || db.suppliers.some((s) => s.id === target.refId);
  return (
    <FormDrawer open onClose={onClose} size="sm" title={out ? "Pay Supplier" : "Receive Payment"} sub={`${target.title} · Pending ${inr(target.due)}`} submitText={out ? "Record payment" : "Record receipt"}
      values={{ amount: target.due, method: "UPI", note: "" }} schema={z.object({ amount: v.pos, method: v.req, note: v.opt })}
      fields={[{ name: "amount", label: "Amount (₹)", type: "number", full: true, hint: "Enter a smaller amount for a partial payment" }, { name: "method", label: "Payment method", type: "select", options: METHODS, full: true }, { name: "note", label: "Reference / note", full: true }]}
      onSubmit={(d) => !!run((x) => {
        if (target.refType === "opening" && d.amount > target.due + 0.5) throw new Error(`Only ${inr(target.due)} is pending`);
        settle(x, target.refType, target.refId, d.amount, d.method, d.note);
      }, "Payment recorded")} />
  );
}

/** Breaks a party's outstanding amount into individual bills that can be settled. */
export function openItems(db: ReturnType<typeof useStore>["db"], type: "customer" | "supplier", id: string): PayTarget[] {
  const out: PayTarget[] = [];
  const party = (type === "customer" ? db.customers : db.suppliers).find((x) => x.id === id);
  if (!party) return out;
  const openingDue = party.openingBalance - paidFor(db, "opening", id);
  if (openingDue > 0.5) out.push({ refType: "opening", refId: id, title: "Opening balance", due: openingDue });
  if (type === "customer") {
    db.sales.filter((s) => s.customerId === id && saleBalance(db, s) > 0.5).forEach((s) => out.push({ refType: "sale", refId: s.id, title: s.no, due: saleBalance(db, s) }));
    db.repairs.filter((r) => r.customerId === id && ["Ready for Delivery", "Delivered"].includes(r.status) && repairBalance(db, r) > 0.5)
      .forEach((r) => out.push({ refType: "repair", refId: r.id, title: r.no, due: repairBalance(db, r) }));
  } else {
    db.purchases.filter((p) => p.supplierId === id && purchaseBalance(db, p) > 0.5)
      .forEach((p) => out.push({ refType: "purchase", refId: p.id, title: p.no, due: purchaseBalance(db, p) }));
  }
  return out;
}
export function CustomerForm({ open, onClose, id, onSaved }: { open: boolean; onClose: () => void; id?: string; onSaved?: (id: string) => void }) {
  const { db, run } = useStore();
  const c = db.customers.find((x) => x.id === id);
  return (
    <FormDrawer open={open} onClose={onClose} title={c ? "Edit Customer" : "Add Customer"}
      values={c || { name: "", phone: "", email: "", address: "", state: db.settings.business.state, gstin: "", type: "Retail", openingBalance: 0 }}
      schema={z.object({ name: v.req, phone: v.phone, email: v.email, address: v.opt, state: v.req, gstin: v.gstin, type: v.req, openingBalance: v.num })}
      fields={[{ name: "name", label: "Customer name" }, { name: "phone", label: "Mobile number" }, { name: "email", label: "Email" }, { name: "type", label: "Customer type", type: "select", options: ["Retail", "Wholesale", "Business"] },
        { name: "address", label: "Address", type: "textarea" }, { name: "state", label: "State (place of supply)", type: "select", options: STATES }, { name: "gstin", label: "GSTIN (optional)" }, { name: "openingBalance", label: "Opening balance (₹)", type: "number" }]}
      onSubmit={(d) => {
        const r = run((x) => {
          if (x.customers.some((o) => o.phone === d.phone && o.id !== id)) throw new Error("A customer with this mobile number already exists");
          if (id) { Object.assign(x.customers.find((o) => o.id === id)!, d); return id; }
          const nid = uid("cus");
          x.customers.push({ ...d, id: nid, createdAt: new Date().toISOString().slice(0, 10) });
          return nid;
        }, c ? "Customer updated" : "Customer added");
        if (r) onSaved?.(r.value);
        return !!r;
      }} />
  );
}

export function SupplierForm({ open, onClose, id, onSaved }: { open: boolean; onClose: () => void; id?: string; onSaved?: (id: string) => void }) {
  const { db, run } = useStore();
  const s = db.suppliers.find((x) => x.id === id);
  return (
    <FormDrawer open={open} onClose={onClose} title={s ? "Edit Supplier" : "Add Supplier"}
      values={s || { name: "", company: "", contact: "", phone: "", email: "", gstin: "", address: "", state: db.settings.business.state, openingBalance: 0 }}
      schema={z.object({ name: v.req, company: v.req, contact: v.opt, phone: v.phone, email: v.email, gstin: v.gstin, address: v.opt, state: v.req, openingBalance: v.num })}
      fields={[{ name: "name", label: "Supplier name" }, { name: "company", label: "Company name" }, { name: "contact", label: "Contact person" }, { name: "phone", label: "Phone" }, { name: "email", label: "Email" }, { name: "gstin", label: "GSTIN" },
        { name: "address", label: "Address", type: "textarea" }, { name: "state", label: "State", type: "select", options: STATES }, { name: "openingBalance", label: "Opening balance (₹)", type: "number", hint: "Amount you already owed them" }]}
      onSubmit={(d) => {
        const r = run((x) => {
          if (id) { Object.assign(x.suppliers.find((o) => o.id === id)!, d); return id; }
          const nid = uid("sup");
          x.suppliers.push({ ...d, id: nid, createdAt: new Date().toISOString().slice(0, 10) });
          return nid;
        }, s ? "Supplier updated" : "Supplier added");
        if (r) onSaved?.(r.value);
        return !!r;
      }} />
  );
}

/** Product picker + editable rows, used by orders. */
export function LineEditor({ lines, onChange }: { lines: Line[]; onChange: (l: Line[]) => void }) {
  const { db } = useStore();
  const [pid, setPid] = useState("");
  const add = (id: string) => {
    const p = db.products.find((x) => x.id === id);
    setPid("");
    if (!p) return;
    const i = lines.findIndex((l) => l.productId === id);
    if (i >= 0) onChange(lines.map((l, x) => (x === i ? { ...l, qty: l.qty + 1 } : l)));
    else onChange([...lines, { productId: id, name: p.name, hsn: p.hsn, qty: 1, price: p.sellingPrice, discount: 0, gstRate: p.gstRate, cost: p.purchasePrice, serials: [] }]);
  };
  const set = (i: number, patch: Partial<Line>) => onChange(lines.map((l, x) => (x === i ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-2">
      <Select value={pid} onChange={add} placeholder="+ Add product…" options={db.products.filter((p) => p.status === "Active").map((p) => ({ value: p.id, label: `${p.name} · ${p.condition} · ${inr(p.sellingPrice)} (stock ${stockOf(db, p)})` }))} />
      {lines.map((l, i) => (
        <div key={l.productId} className="flex flex-wrap items-center gap-2 rounded border border-line p-2">
          <p className="min-w-[140px] flex-1 text-[13px] font-medium">{l.name}</p>
          <label className="text-[11px] text-muted">Qty <input type="number" min={1} className="input !h-7 !w-16" value={l.qty} onChange={(e) => set(i, { qty: Math.max(0, Math.floor(+e.target.value)) })} /></label>
          <label className="text-[11px] text-muted">Price <input type="number" min={0} className="input !h-7 !w-24" value={l.price} onChange={(e) => set(i, { price: Math.max(0, +e.target.value) })} /></label>
          <button className={cx("p-1 text-muted hover:text-danger")} aria-label="Remove" onClick={() => onChange(lines.filter((_, x) => x !== i))}><Trash2 size={14} /></button>
        </div>
      ))}
      {!lines.length && <p className="flex items-center gap-1 text-xs text-muted"><Plus size={12} /> No products added yet</p>}
    </div>
  );
}
