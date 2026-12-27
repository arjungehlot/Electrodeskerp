import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowDownToLine, ArrowUpFromLine, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { z } from "zod";
import { useStore } from "../store/store";
import { addUnit, adjustStock, isTracked, serialExists, stockMap, stockState, uid } from "../lib/logic";
import { fdate, inr } from "../lib/format";
import { CONDITIONS, type Category, type Product, type Unit } from "../lib/types";
import { Badge, DataTable, Drawer, Field, IconBtn, Info, MiniTable, PageHeader, Select, Tabs, Tiles, Section } from "../components/ui";
import { FormDrawer, v } from "../components/FormDrawer";
import { NameCell, Thumb } from "../components/shared";

export function Categories() {
  const { db, run, confirm } = useStore();
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const stock = stockMap(db);
  const stats = (c: Category) => {
    const list = db.products.filter((p) => p.categoryId === c.id);
    return { count: list.length, qty: list.reduce((t, p) => t + (stock.get(p.id) || 0), 0), value: list.reduce((t, p) => t + (stock.get(p.id) || 0) * p.purchasePrice, 0) };
  };
  const cur = db.categories.find((c) => c.id === form?.id);
  return (
    <>
      <PageHeader title="Categories" sub="HSN, GST defaults and serial tracking per category"><button className="btn-primary" onClick={() => setForm({})}><Plus size={15} /> Add Category</button></PageHeader>
      <DataTable rows={db.categories} csv="categories" search="Search category…"
        actions={(c) => <>
          <IconBtn icon={Pencil} label="Edit" onClick={() => setForm({ id: c.id })} />
          <IconBtn icon={Trash2} label="Delete" danger onClick={() => confirm({ title: `Delete ${c.name}?`, message: "Only categories without products can be deleted.", danger: true, confirmText: "Delete", onConfirm: () => run((x) => { if (x.products.some((p) => p.categoryId === c.id)) throw new Error("Move or delete its products first"); x.categories = x.categories.filter((y) => y.id !== c.id); }, "Category deleted") })} />
        </>}
        columns={[
          { header: "Category", value: (c) => c.name, render: (c) => <b className="font-medium">{c.name}</b> },
          { header: "HSN", value: (c) => c.hsn, hide: "sm" }, { header: "GST %", value: (c) => c.gstRate, right: true, hide: "sm" },
          { header: "Tracking", value: (c) => (c.tracked ? "IMEI / Serial" : "Quantity"), hide: "md" },
          { header: "Products", value: (c) => stats(c).count, right: true }, { header: "Units", value: (c) => stats(c).qty, right: true },
          { header: "Stock value", value: (c) => stats(c).value, render: (c) => <b>{inr(stats(c).value)}</b>, right: true },
        ]} />
      {form && <FormDrawer open size="sm" onClose={() => setForm(null)} title={cur ? "Edit Category" : "Add Category"} values={cur ? { ...cur, gstRate: String(cur.gstRate) } : { name: "", hsn: "", gstRate: String(db.settings.tax.defaultRate), tracked: false }}
        schema={z.object({ name: v.req, hsn: v.req, gstRate: v.num, tracked: z.boolean() })}
        fields={[{ name: "name", label: "Name", full: true }, { name: "hsn", label: "Default HSN" }, { name: "gstRate", label: "Default GST %", type: "select", options: db.settings.tax.rates.map(String) }, { name: "tracked", label: "Track each unit by IMEI / serial number", type: "checkbox" }]}
        onSubmit={(d) => !!run((x) => {
          if (x.categories.some((c) => c.name.toLowerCase() === d.name.toLowerCase() && c.id !== cur?.id)) throw new Error("Category already exists");
          if (cur) {
            if (cur.tracked !== d.tracked && x.products.some((p) => p.categoryId === cur.id)) throw new Error("Tracking type cannot change while the category has products");
            Object.assign(x.categories.find((c) => c.id === cur.id)!, d);
          } else x.categories.push({ ...d, id: uid("cat") });
        }, "Category saved")} />}
    </>
  );
}

export function Stock() {
  const { db } = useStore();
  const [tab, setTab] = useState("Stock Levels");
  const [adj, setAdj] = useState<{ p: Product; mode: "Stock In" | "Stock Out" | "Adjustment" } | null>(null);
  const stock = stockMap(db);
  const q = (p: Product) => stock.get(p.id) || 0;
  const value = db.products.reduce((t, p) => t + q(p) * p.purchasePrice, 0);
  const retail = db.products.reduce((t, p) => t + q(p) * p.sellingPrice, 0);
  const group = (keys: { id: string; name: string }[], match: (p: Product, id: string) => boolean) => keys.map((k) => {
    const list = db.products.filter((p) => match(p, k.id));
    const cost = list.reduce((t, p) => t + q(p) * p.purchasePrice, 0);
    return [k.name, list.length, list.reduce((t, p) => t + q(p), 0), inr(cost), inr(list.reduce((t, p) => t + q(p) * p.sellingPrice, 0))];
  });
  return (
    <>
      <PageHeader title="Stock Management" sub="Stock in, stock out, adjustments, history and valuation" />
      <Tiles items={[{ label: "Value at cost", value: inr(value) }, { label: "Value at selling price", value: inr(retail) }, { label: "Potential margin", value: inr(retail - value), tone: "text-success" },
        { label: "Low stock", value: String(db.products.filter((p) => q(p) > 0 && q(p) <= p.minStock).length), tone: "text-warning" }, { label: "Out of stock", value: String(db.products.filter((p) => q(p) <= 0).length), tone: "text-danger" }]} />
      <Tabs tabs={["Stock Levels", "Stock History", "Valuation"]} value={tab} onChange={setTab} />
      {tab === "Stock Levels" && <DataTable rows={db.products} csv="stock" initialSort={{ col: 1, dir: 1 }}
        filters={[{ label: "Alert", options: ["In Stock", "Low Stock", "Out of Stock"], get: (p) => stockState(p, q(p)) }, { label: "Condition", options: CONDITIONS, get: (p) => p.condition }]}
        actions={(p) => <>
          <IconBtn icon={ArrowDownToLine} label="Stock in" onClick={() => setAdj({ p, mode: "Stock In" })} />
          <IconBtn icon={ArrowUpFromLine} label="Stock out" onClick={() => setAdj({ p, mode: "Stock Out" })} />
          {!isTracked(db, p) && <IconBtn icon={SlidersHorizontal} label="Adjust to counted quantity" onClick={() => setAdj({ p, mode: "Adjustment" })} />}
        </>}
        columns={[
          { header: "Product", value: (p) => `${p.name} ${p.sku}`, render: (p) => <div className="flex items-center gap-2"><Thumb p={p} /><NameCell title={p.name} sub={p.sku} /></div> },
          { header: "Available", value: q, render: (p) => <b>{q(p)}</b>, right: true },
          { header: "Minimum", value: (p) => p.minStock, right: true, hide: "sm" },
          { header: "Value (cost)", value: (p) => q(p) * p.purchasePrice, render: (p) => inr(q(p) * p.purchasePrice), right: true, hide: "md" },
          { header: "Alert", value: (p) => stockState(p, q(p)), render: (p) => <Badge>{stockState(p, q(p))}</Badge> },
        ]} />}
      {tab === "Stock History" && <DataTable rows={[...db.movements].sort((a, b) => b.date.localeCompare(a.date))} csv="stock-history" dateOf={(m) => m.date}
        filters={[{ label: "Type", options: [...new Set(db.movements.map((m) => m.type))], get: (m) => m.type }]}
        columns={[
          { header: "Date", value: (m) => m.date, render: (m) => fdate(m.date) },
          { header: "Product", value: (m) => db.products.find((p) => p.id === m.productId)?.name || "Removed product" },
          { header: "Type", value: (m) => m.type, render: (m) => <Badge color={m.qty > 0 ? "green" : m.qty < 0 ? "blue" : "slate"}>{m.type}</Badge> },
          { header: "Reference", value: (m) => m.ref, hide: "sm" }, { header: "Note", value: (m) => m.note, hide: "lg" },
          { header: "Qty", value: (m) => m.qty, render: (m) => <b className={m.qty > 0 ? "text-success" : "text-ink"}>{m.qty > 0 ? `+${m.qty}` : m.qty}</b>, right: true },
        ]} />}
      {tab === "Valuation" && <div className="grid gap-3 lg:grid-cols-2">
        {([["Category-wise inventory", group(db.categories, (p, id) => p.categoryId === id)], ["Condition-wise inventory", group(CONDITIONS.map((c) => ({ id: c, name: c })), (p, id) => p.condition === id)]] as const).map(([title, rows]) => (
          <Section key={title} title={title}><MiniTable head={["Group", "Products", "Units", "At cost", "At price"]} right={[1, 2, 3, 4]} rows={rows} /></Section>
        ))}
      </div>}
      {adj && <AdjustDrawer {...adj} onClose={() => setAdj(null)} />}
    </>
  );
}

function AdjustDrawer({ p, mode, onClose }: { p: Product; mode: "Stock In" | "Stock Out" | "Adjustment"; onClose: () => void }) {
  const { db, run } = useStore();
  const tracked = isTracked(db, p);
  const [qty, setQty] = useState("");
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const save = () => {
    const serials = mode === "Stock In" ? text.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean) : picked;
    if (run((x) => {
      if (!reason.trim()) throw new Error("Enter a reason");
      if (!tracked && qty === "") throw new Error("Enter a quantity");
      adjustStock(x, p.id, mode, +qty, serials, reason);
    }, "Stock updated")) onClose();
  };
  return (
    <Drawer open onClose={onClose} title={mode} sub={`${p.name} · available ${stockMap(db).get(p.id)}`} size="sm"
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save</button></>}>
      <div className="card space-y-3 p-4">
        {!tracked && <Field label={mode === "Adjustment" ? "Counted quantity" : "Quantity"}><input type="number" min={0} className="input" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>}
        {tracked && mode === "Stock In" && <Field label="IMEI / serial numbers" hint="One per line"><textarea rows={5} className="input font-mono" value={text} onChange={(e) => setText(e.target.value)} /></Field>}
        {tracked && mode === "Stock Out" && <div className="space-y-1">{db.units.filter((u) => u.productId === p.id && u.status === "In Stock").map((u) => (
          <label key={u.id} className="flex items-center gap-2 font-mono text-xs"><input type="checkbox" className="accent-primary" checked={picked.includes(u.serial)} onChange={(e) => setPicked(e.target.checked ? [...picked, u.serial] : picked.filter((s) => s !== u.serial))} />{u.serial}</label>
        ))}</div>}
        <Field label="Reason"><Select value={reason} placeholder="Select reason…" onChange={setReason} options={mode === "Stock In" ? ["Purchase without PO", "Customer buy-back", "Found in audit", "Other"] : ["Damaged", "Lost / theft", "Store use", "Audit correction", "Other"]} /></Field>
      </div>
    </Drawer>
  );
}

export function Serials() {
  const { db, run, confirm } = useStore();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const prod = (u: Unit) => db.products.find((p) => p.id === u.productId);
  const open = db.units.find((u) => u.id === params.get("open"));
  const cur = db.units.find((u) => u.id === form?.id);
  const tracked = db.products.filter((p) => isTracked(db, p));
  return (
    <>
      <PageHeader title="IMEI / Serial Tracking" sub="Every device with its own condition and history"><button className="btn-primary" onClick={() => setForm({})}><Plus size={15} /> Add Device</button></PageHeader>
      <DataTable rows={db.units} csv="serials" search="Scan or search IMEI, serial, product…" onRowClick={(u) => setParams({ open: u.id })}
        filters={[{ label: "Status", options: ["In Stock", "Sold", "Damaged", "Removed"], get: (u) => u.status }, { label: "Product condition", options: CONDITIONS, get: (u) => prod(u)?.condition || "" }]}
        actions={(u) => <>
          <IconBtn icon={Pencil} label="Edit device" onClick={() => setForm({ id: u.id })} />
          {u.status !== "Sold" && <IconBtn icon={Trash2} label="Delete device" danger onClick={() => confirm({ title: `Delete ${u.serial}?`, message: "This device record will be removed from stock.", danger: true, confirmText: "Delete", onConfirm: () => run((x) => {
            if (x.sales.some((s) => s.items.some((i) => i.serials.includes(u.serial)))) throw new Error("This device appears on an invoice and cannot be deleted");
            if (u.status === "In Stock") adjustStock(x, u.productId, "Stock Out", 1, [u.serial], "Device deleted");
            x.units = x.units.filter((y) => y.id !== u.id);
          }, "Device removed") })} />}
        </>}
        columns={[
          { header: "IMEI / Serial", value: (u) => u.serial, render: (u) => <span className="font-mono text-xs font-medium">{u.serial}</span> },
          { header: "Product", value: (u) => prod(u)?.name || "—", render: (u) => <NameCell title={prod(u)?.name || "—"} sub={[prod(u)?.condition, u.color].filter(Boolean).join(" · ")} /> },
          { header: "Physical", value: (u) => u.physicalCondition, hide: "md" },
          { header: "Battery", value: (u) => u.batteryHealth ?? 0, render: (u) => (u.batteryHealth ? <span className={u.batteryHealth < 85 ? "text-warning" : ""}>{u.batteryHealth}%</span> : "—"), right: true, hide: "md" },
          { header: "Cost", value: (u) => u.cost, render: (u) => inr(u.cost), right: true, hide: "lg" },
          { header: "Status", value: (u) => u.status, render: (u) => <Badge>{u.status}</Badge> },
        ]} />
      <Drawer open={!!open} onClose={() => setParams({})} title={open?.serial || ""} sub={open && prod(open)?.name}
        footer={open && <button className="btn-primary" onClick={() => setForm({ id: open.id })}><Pencil size={14} /> Edit device</button>}>
        {open && <div className="space-y-2.5">
          <Info rows={[["Status", <Badge>{open.status}</Badge>], ["Condition", prod(open)?.condition], ["Physical", open.physicalCondition], ["Battery health", open.batteryHealth ? `${open.batteryHealth}%` : "—"], ["Color", open.color], ["Cost", inr(open.cost)], ["Added", fdate(open.addedOn)], ["Purchase", db.purchases.find((p) => p.id === open.purchaseId)?.no], ["Notes", open.notes]]} />
          <Section title="Sales history">
            <MiniTable head={["Invoice", "Date", "Customer", "Status"]} rows={db.sales.filter((s) => s.items.some((i) => i.serials.includes(open.serial))).map((s) => [s.no, fdate(s.date), db.customers.find((c) => c.id === s.customerId)?.name, s.status])} />
          </Section>
        </div>}
      </Drawer>
      {form && <FormDrawer open onClose={() => setForm(null)} title={cur ? "Edit Device" : "Add Device"}
        values={cur ? { ...cur, batteryHealth: cur.batteryHealth ?? "" } : { productId: "", serial: "", batteryHealth: "", physicalCondition: "Good", color: "", notes: "" }}
        schema={z.object({ productId: v.req, serial: v.req.min(5, "At least 5 characters"), batteryHealth: z.coerce.number().min(0).max(100, "0 to 100"), physicalCondition: v.req, color: v.opt, notes: v.opt })}
        fields={[...(cur ? [] : [{ name: "productId", label: "Product", type: "select" as const, full: true, options: tracked.map((p) => ({ value: p.id, label: `${p.name} · ${p.condition}` })) }]),
          { name: "serial", label: "IMEI / Serial number", full: true }, { name: "batteryHealth", label: "Battery health %", type: "number", hint: "Leave 0 if not applicable" },
          { name: "physicalCondition", label: "Physical condition", type: "select", options: [...new Set(["Sealed", "Excellent", "Very Good", "Good", "Fair", "To be graded", cur?.physicalCondition || "Good"])] }, { name: "color", label: "Color" }, { name: "notes", label: "Notes", type: "textarea" }]}
        onSubmit={(d) => !!run((x) => {
          const data = { serial: d.serial, batteryHealth: d.batteryHealth || null, physicalCondition: d.physicalCondition, color: d.color, notes: d.notes };
          if (!cur) return addUnit(x, d.productId, data);
          if (serialExists(x, d.serial, cur.id)) throw new Error("Duplicate IMEI / serial number");
          if (d.serial !== cur.serial && x.sales.some((s) => s.items.some((i) => i.serials.includes(cur.serial)))) throw new Error("Serial on an invoice cannot be changed");
          Object.assign(x.units.find((u) => u.id === cur.id)!, data);
        }, "Device saved")} />}
    </>
  );
}
