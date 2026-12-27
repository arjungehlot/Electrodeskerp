import { useState } from "react";
import { Download, RotateCcw, Trash2, Upload } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useStore } from "../store/store";
import { downloadFile, today } from "../lib/format";
import { CONDITIONS, STATES, type Settings as S } from "../lib/types";
import { Field, PageHeader, Select, Tabs } from "../components/ui";
import { readImage } from "./Products";

const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

export default function Settings() {
  const { db, run, confirm, toast, resetDemo, clearAll, restore } = useStore();
  const nav = useNavigate();
  const [tab, setTab] = useState("Business Profile");
  const [s, setS] = useState<S>(() => structuredClone(db.settings));
  const [text, setText] = useState(() => ({ rates: db.settings.tax.rates.join(", "), hsn: db.settings.tax.hsnCodes.join(", "), brands: db.settings.inventory.brands.join(", "), technicians: db.settings.technicians.join(", "), couriers: db.settings.couriers.join(", ") }));
  const set = <K extends "business" | "tax" | "invoice" | "inventory">(k: K, patch: Partial<S[K]>) => setS({ ...s, [k]: { ...s[k], ...patch } });
  const reload = () => setTimeout(() => window.location.reload(), 300);

  const save = () => {
    const r = run((x) => {
      const rates = list(text.rates).map(Number).sort((a, b) => a - b);
      if (!s.business.name.trim()) throw new Error("Store name is required");
      if (s.business.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(s.business.gstin)) throw new Error("GSTIN is not valid");
      if (!rates.length || rates.some((n) => !(n >= 0 && n <= 100))) throw new Error("GST rates must be numbers between 0 and 100");
      if (!rates.includes(s.tax.defaultRate)) throw new Error("Default GST rate must be one of the configured rates");
      if (!s.invoice.prefix.trim()) throw new Error("Invoice prefix is required");
      x.settings = { ...s, tax: { ...s.tax, rates, hsnCodes: list(text.hsn) }, inventory: { ...s.inventory, brands: list(text.brands) }, technicians: list(text.technicians), couriers: list(text.couriers) };
    }, "Settings saved");
    return r;
  };
  const input = (label: string, value: string, on: (v: string) => void, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <Field label={label}><input className="input" value={value} onChange={(e) => on(e.target.value)} {...props} /></Field>;
  const image = (label: string, value: string, on: (v: string) => void) => (
    <Field label={label}>
      <div className="flex items-center gap-2">
        {value && <img src={value} alt="" className="h-9 max-w-[90px] rounded border border-line object-contain" />}
        <input type="file" accept="image/*" className="text-xs" onChange={(e) => e.target.files?.[0] && readImage(e.target.files[0], 300, on, () => toast("Could not read that image", "error"))} />
        {value && <button type="button" className="text-xs text-danger" onClick={() => on("")}>Remove</button>}
      </div>
    </Field>
  );
  const danger = (title: string, message: string, action: () => void, confirmText: string) => confirm({ title, message, confirmText, danger: true, onConfirm: () => { action(); reload(); } });

  return (
    <>
      <PageHeader title="Settings" sub="Business profile, tax, invoice, inventory and demo data">{tab !== "Demo Data" && <button className="btn-primary" onClick={save}>Save changes</button>}</PageHeader>
      <Tabs tabs={["Business Profile", "Tax Settings", "Invoice Settings", "Inventory Settings", "Demo Data"]} value={tab} onChange={setTab} />
      <div className="card max-w-3xl p-4">
        {tab === "Business Profile" && <div className="grid gap-3 sm:grid-cols-2">
          {input("Store name", s.business.name, (v) => set("business", { name: v }))}
          {image("Logo", s.business.logo, (v) => set("business", { logo: v }))}
          <Field label="Address" className="sm:col-span-2"><textarea className="input" rows={2} value={s.business.address} onChange={(e) => set("business", { address: e.target.value })} /></Field>
          {input("Phone", s.business.phone, (v) => set("business", { phone: v }))}
          {input("Email", s.business.email, (v) => set("business", { email: v }))}
          {input("GSTIN", s.business.gstin, (v) => set("business", { gstin: v.toUpperCase() }))}
          <Field label="State (decides CGST/SGST vs IGST)"><Select value={s.business.state} onChange={(v) => set("business", { state: v })} options={STATES} /></Field>
        </div>}
        {tab === "Tax Settings" && <div className="grid gap-3 sm:grid-cols-2">
          {input("GST rates (comma separated)", text.rates, (v) => setText({ ...text, rates: v }))}
          <Field label="Default GST rate"><Select value={String(s.tax.defaultRate)} onChange={(v) => set("tax", { defaultRate: +v })} options={list(text.rates)} /></Field>
          {input("HSN codes (comma separated)", text.hsn, (v) => setText({ ...text, hsn: v }))}
          <Field label="Default pricing"><Select value={s.tax.inclusive ? "GST inclusive" : "GST exclusive"} onChange={(v) => set("tax", { inclusive: v === "GST inclusive" })} options={["GST inclusive", "GST exclusive"]} /></Field>
          <p className="text-xs text-muted sm:col-span-2">Product GST and HSN are set per product; category defaults are under Inventory → Categories.</p>
        </div>}
        {tab === "Invoice Settings" && <div className="grid gap-3 sm:grid-cols-2">
          {input("Invoice prefix", s.invoice.prefix, (v) => set("invoice", { prefix: v }))}
          <Field label="Number format" hint="Use {PREFIX}, {FY}, {YYYY}, {SEQ}"><input className="input" value={s.invoice.format} onChange={(e) => set("invoice", { format: e.target.value })} /></Field>
          <Field label="Terms & conditions" className="sm:col-span-2"><textarea className="input" rows={5} value={s.invoice.terms} onChange={(e) => set("invoice", { terms: e.target.value })} /></Field>
          {input("Signature label", s.invoice.signature, (v) => set("invoice", { signature: v }))}
          {input("Footer text", s.invoice.footer, (v) => set("invoice", { footer: v }))}
          <Field label="PDF paper size"><Select value={s.invoice.paper} onChange={(v) => set("invoice", { paper: v })} options={["A4", "A5", "Letter"]} /></Field>
        </div>}
        {tab === "Inventory Settings" && <div className="grid gap-3 sm:grid-cols-2">
          {input("Low stock threshold (new products)", String(s.inventory.lowStock), (v) => set("inventory", { lowStock: Math.max(0, Math.floor(+v)) }), { type: "number", min: 0 })}
          <Field label="Categories"><button className="btn-outline" onClick={() => nav("/categories")}>Manage {db.categories.length} categories</button></Field>
          <Field label="Brands (comma separated)" className="sm:col-span-2"><textarea className="input" rows={2} value={text.brands} onChange={(e) => setText({ ...text, brands: e.target.value })} /></Field>
          {CONDITIONS.map((c) => <div key={c}>{input(`${c} warranty (months)`, String(s.inventory.warranty[c]), (v) => set("inventory", { warranty: { ...s.inventory.warranty, [c]: Math.max(0, Math.floor(+v)) } }), { type: "number", min: 0 })}</div>)}
          {input("Repair technicians", text.technicians, (v) => setText({ ...text, technicians: v }))}
          {input("Courier partners", text.couriers, (v) => setText({ ...text, couriers: v }))}
        </div>}
        {tab === "Demo Data" && <div className="divide-y divide-line">
          {[
            { t: "Reset demo data", d: "Replace everything with the original JSON demo records, with dates moved to today.", b: <button className="btn-outline" onClick={() => danger("Reset demo data?", "All your changes will be replaced by the original demo records.", resetDemo, "Reset")}><RotateCcw size={14} /> Reset</button> },
            { t: "Start with empty records", d: "Remove products, bills, customers and suppliers. Categories and settings are restored to defaults.", b: <button className="btn-outline" onClick={() => danger("Clear all records?", "Every business record will be removed from this browser.", clearAll, "Clear records")}><Trash2 size={14} /> Clear records</button> },
            { t: "Clear LocalStorage", d: "Delete the saved copy in this browser; the app reloads from the JSON files.", b: <button className="btn-outline" onClick={() => danger("Clear LocalStorage?", "Saved data in this browser is deleted and the demo reloads.", () => localStorage.removeItem("electrodesk:v1"), "Clear")}><Trash2 size={14} /> Clear storage</button> },
            { t: "Backup", d: "Download all current data as a JSON file.", b: <button className="btn-outline" onClick={() => downloadFile(`electrodesk-backup-${today()}.json`, JSON.stringify(db, null, 1), "application/json")}><Download size={14} /> Export</button> },
            { t: "Restore backup", d: "Load a previously exported JSON file.", b: <label className="btn-outline cursor-pointer"><Upload size={14} /> Import<input type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) f.text().then((t) => confirm({ title: "Restore this backup?", message: "Current data will be replaced.", confirmText: "Restore", danger: true, onConfirm: () => { restore(t); reload(); } })); }} /></label> },
          ].map((x) => <div key={x.t} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-[13px] font-semibold">{x.t}</p><p className="text-xs text-muted">{x.d}</p></div>{x.b}</div>)}
        </div>}
      </div>
    </>
  );
}
