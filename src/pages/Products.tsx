import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Eye, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { useStore } from "../store/store";
import { adjustStock, isTracked, serialExists, stockMap, stockState, uid } from "../lib/logic";
import { fdate, inr, today } from "../lib/format";
import { CONDITIONS, type DB, type Product } from "../lib/types";
import { Badge, DataTable, Drawer, IconBtn, Info, MiniTable, PageHeader, Section, Stats } from "../components/ui";
import { FieldDef, FormDrawer, v } from "../components/FormDrawer";
import { NameCell, Thumb } from "../components/shared";

const SPECS: Record<string, [string, string][]> = {
  "cat-lap": [["processor", "Processor"], ["ram", "RAM"], ["storage", "Storage"], ["storageType", "SSD / HDD"], ["graphics", "Graphics card"], ["display", "Display size"], ["os", "Operating system"]],
  "cat-mob": [["storage", "Storage"], ["ram", "RAM"], ["color", "Color"], ["included", "Accessories included"]],
  "cat-des": [["processor", "Processor"], ["ram", "RAM"], ["storage", "Storage"], ["storageType", "SSD / HDD"], ["graphics", "Graphics card"], ["os", "Operating system"]],
  "cat-tab": [["storage", "Storage"], ["ram", "RAM"], ["display", "Display size"], ["os", "Operating system"]],
};
const specKeys = [...new Set(Object.values(SPECS).flat().map(([k]) => k))];

/** Downscale uploads so LocalStorage does not fill up. */
export const readImage = (file: File, max: number, done: (url: string) => void, fail: () => void) => {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = img.width * s; c.height = img.height * s;
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    done(c.toDataURL("image/png"));
  };
  img.onerror = fail;
  img.src = url;
};

export default function Products() {
  const { db, run, confirm } = useStore();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const stock = stockMap(db);
  const catName = (p: Product) => db.categories.find((c) => c.id === p.categoryId)?.name || "—";
  const open = db.products.find((p) => p.id === params.get("open"));

  const remove = (p: Product) => confirm({
    title: `Delete ${p.name}?`, message: "The product and its unsold stock will be removed. Products with bills or orders cannot be deleted — mark them Inactive instead.", confirmText: "Delete product", danger: true,
    onConfirm: () => run((x) => {
      const used = x.sales.some((s) => s.items.some((i) => i.productId === p.id)) || x.purchases.some((s) => s.items.some((i) => i.productId === p.id)) || x.orders.some((s) => s.items.some((i) => i.productId === p.id));
      if (used) throw new Error("This product has transaction history. Edit it and set status to Inactive.");
      x.products = x.products.filter((y) => y.id !== p.id);
      x.units = x.units.filter((y) => y.productId !== p.id);
      x.movements = x.movements.filter((y) => y.productId !== p.id);
      setParams({});
    }, "Product deleted"),
  });

  return (
    <>
      <PageHeader title="Products" sub={`${db.products.length} products across ${db.categories.length} categories`}><button className="btn-primary" onClick={() => setForm({})}><Plus size={15} /> Add Product</button></PageHeader>
      <DataTable rows={db.products} csv="products" search="Search name, SKU, brand, model…" onRowClick={(p) => setParams({ open: p.id })}
        filters={[
          { label: "Category", options: db.categories.map((c) => c.name), get: catName },
          { label: "Brand", options: [...new Set(db.products.map((p) => p.brand))].sort(), get: (p) => p.brand },
          { label: "Condition", options: CONDITIONS, get: (p) => p.condition },
          { label: "Stock", options: ["In Stock", "Low Stock", "Out of Stock"], get: (p) => stockState(p, stock.get(p.id) || 0) },
        ]}
        actions={(p) => <>
          <IconBtn icon={Eye} label="View" onClick={() => setParams({ open: p.id })} />
          <IconBtn icon={Pencil} label="Edit" onClick={() => setForm({ id: p.id })} />
          <IconBtn icon={Trash2} label="Delete" danger onClick={() => remove(p)} />
        </>}
        columns={[
          { header: "Product", value: (p) => `${p.name} ${p.sku} ${p.model}`, render: (p) => <div className="flex items-center gap-2"><Thumb p={p} /><NameCell title={p.name} sub={`${p.sku} · ${p.brand}`} /></div> },
          { header: "Category", value: catName, hide: "xl" },
          { header: "Condition", value: (p) => p.condition, render: (p) => <Badge>{p.condition}</Badge>, hide: "sm" },
          { header: "Cost", value: (p) => p.purchasePrice, render: (p) => inr(p.purchasePrice), right: true, hide: "lg" },
          { header: "Price", value: (p) => p.sellingPrice, render: (p) => <b>{inr(p.sellingPrice)}</b>, right: true },
          { header: "Stock", value: (p) => stock.get(p.id) || 0, right: true },
          { header: "Status", value: (p) => stockState(p, stock.get(p.id) || 0), render: (p) => p.status === "Active" ? <Badge>{stockState(p, stock.get(p.id) || 0)}</Badge> : <Badge>Inactive</Badge>, hide: "md" },
        ]} />

      <Drawer open={!!open} onClose={() => setParams({})} title={open?.name || ""} sub={open && `${open.sku} · ${catName(open)}`} size="lg"
        footer={open && <><button className="btn-outline" onClick={() => remove(open)}><Trash2 size={14} /> Delete</button><button className="btn-primary" onClick={() => setForm({ id: open.id })}><Pencil size={14} /> Edit product</button></>}>
        {open && <div className="space-y-2.5">
          <div className="flex items-start gap-2.5 px-0.5"><Thumb p={open} size={40} /><div><Badge>{open.condition}</Badge><p className="mt-1 text-[12px] leading-snug text-muted">{open.description}</p></div></div>
          <Stats items={[["Selling price", inr(open.sellingPrice), "blue"], ["Purchase price", inr(open.purchasePrice), "slate"], ["Margin", inr(open.sellingPrice - open.purchasePrice), "green"], ["Available", stock.get(open.id) || 0, (stock.get(open.id) || 0) <= open.minStock ? "red" : "violet"]]} />
          <Info rows={[["MRP", inr(open.mrp)], ["Minimum stock", String(open.minStock)],
            ["HSN", open.hsn], ["GST", `${open.gstRate}%`], ["Warranty", `${open.warrantyMonths} months`], ["Brand / Model", `${open.brand} ${open.model}`], ["Supplier", db.suppliers.find((s) => s.id === open.supplierId)?.company], ["Product status", open.status],
            ...(SPECS[open.categoryId] || []).map(([k, l]) => [l, open.specs[k]] as [string, string])]} />
          {isTracked(db, open) && <Section title="Individual devices">
            <MiniTable head={["IMEI / Serial", "Condition", "Battery", "Status"]} rows={db.units.filter((u) => u.productId === open.id).sort((a, b) => a.status.localeCompare(b.status)).map((u) => [<span className="font-mono text-xs">{u.serial}</span>, u.physicalCondition, u.batteryHealth ? `${u.batteryHealth}%` : "—", <Badge>{u.status}</Badge>])} />
          </Section>}
          <Section title="Stock history">
            <MiniTable head={["Date", "Type", "Reference", "Qty"]} right={[3]} rows={db.movements.filter((m) => m.productId === open.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15).map((m) => [fdate(m.date), m.type, m.ref, m.qty > 0 ? `+${m.qty}` : m.qty])} />
          </Section>
        </div>}
      </Drawer>
      {form && <ProductForm db={db} id={form.id} onClose={() => setForm(null)} />}
    </>
  );
}

function ProductForm({ id, db, onClose }: { id?: string; db: DB; onClose: () => void }) {
  const { run, toast } = useStore();
  const p = db.products.find((x) => x.id === id);
  const [image, setImage] = useState(p?.image || "");
  const tracked = (cat: string) => !!db.categories.find((c) => c.id === cat)?.tracked;
  const values: Record<string, any> = p ? { ...p, ...Object.fromEntries(specKeys.map((k) => [k, p.specs[k] || ""])), openingQty: 0, serials: "" } : {
    name: "", brand: "", model: "", sku: "", categoryId: "", condition: "Brand New", description: "", purchasePrice: "", sellingPrice: "", mrp: "", hsn: "", gstRate: db.settings.tax.defaultRate,
    minStock: db.settings.inventory.lowStock, supplierId: "", warrantyMonths: db.settings.inventory.warranty["Brand New"], status: "Active", openingQty: 0, serials: "", ...Object.fromEntries(specKeys.map((k) => [k, ""])),
  };
  const schema = z.object({
    name: v.req, brand: v.req, model: v.req, sku: v.req, categoryId: v.req, condition: v.req, description: v.opt, purchasePrice: v.pos, sellingPrice: v.pos, mrp: v.pos, hsn: v.req, gstRate: v.num,
    minStock: v.num.int("Whole number"), supplierId: v.opt, warrantyMonths: v.num.int("Whole number"), status: v.req, openingQty: v.num.int("Whole number").default(0), serials: v.opt,
    ...Object.fromEntries(specKeys.map((k) => [k, v.opt])),
  }).refine((d: any) => d.sellingPrice <= d.mrp, { path: ["sellingPrice"], message: "Cannot exceed MRP" });
  const specFields: FieldDef[] = Object.entries(SPECS).flatMap(([cat, list]) => list.map(([k, label]) => ({ cat, k, label })))
    .filter((x, i, a) => a.findIndex((y) => y.k === x.k) === i)
    .map(({ k, label }) => ({ name: k, label, section: "Specifications", show: (d) => (SPECS[d.categoryId] || []).some(([key]) => key === k) }));
  const fields: FieldDef[] = [
    { name: "name", label: "Product name", full: true, section: "Basics" }, { name: "brand", label: "Brand", suggest: db.settings.inventory.brands }, { name: "model", label: "Model" }, { name: "sku", label: "SKU" },
    { name: "categoryId", label: "Category", type: "select", options: db.categories.map((c) => ({ value: c.id, label: c.name })) },
    { name: "condition", label: "Condition", type: "select", options: CONDITIONS }, { name: "status", label: "Product status", type: "select", options: ["Active", "Inactive"] },
    { name: "description", label: "Description", type: "textarea" },
    { name: "purchasePrice", label: "Purchase price ₹", type: "number", section: "Pricing & tax" }, { name: "sellingPrice", label: "Selling price ₹", type: "number" }, { name: "mrp", label: "MRP ₹", type: "number" },
    { name: "hsn", label: "HSN code", suggest: db.settings.tax.hsnCodes }, { name: "gstRate", label: "GST rate %", type: "select", options: db.settings.tax.rates.map(String) },
    { name: "supplierId", label: "Supplier", type: "select", options: db.suppliers.map((s) => ({ value: s.id, label: s.company })), section: "Stock & warranty" },
    { name: "minStock", label: "Minimum stock", type: "number" }, { name: "warrantyMonths", label: "Warranty (months)", type: "number" },
    { name: "openingQty", label: "Opening quantity", type: "number", show: (d) => !id && !!d.categoryId && !tracked(d.categoryId) },
    { name: "serials", label: "Opening IMEI / serial numbers (one per line)", type: "textarea", show: (d) => !id && tracked(d.categoryId) },
    ...specFields,
  ];
  return (
    <FormDrawer open size="lg" onClose={onClose} title={p ? "Edit Product" : "Add Product"} values={{ ...values, gstRate: String(values.gstRate) }} schema={schema} fields={fields}
      onChange={(name, value, set) => {
        if (name === "categoryId") { const c = db.categories.find((x) => x.id === value); if (c) { set("hsn", c.hsn); set("gstRate", String(c.gstRate)); } }
        if (name === "condition") set("warrantyMonths", db.settings.inventory.warranty[value]);
      }}
      extra={() => (
        <div className="flex items-center gap-3 rounded border border-dashed border-line p-3">
          {image ? <img src={image} alt="Product" className="h-14 w-14 rounded border border-line object-cover" /> : <span className="flex h-14 w-14 items-center justify-center rounded bg-slate-50 text-muted"><ImagePlus size={20} /></span>}
          <label className="btn-outline cursor-pointer">Upload image<input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && readImage(e.target.files[0], 240, setImage, () => toast("Could not read that image", "error"))} /></label>
          {image && <button type="button" className="text-xs text-danger" onClick={() => setImage("")}>Remove</button>}
        </div>
      )}
      onSubmit={(d) => !!run((x) => {
        const { openingQty, serials, ...rest } = d;
        if (x.products.some((y) => y.sku.toLowerCase() === d.sku.toLowerCase() && y.id !== id)) throw new Error("SKU already exists");
        const specs = Object.fromEntries((SPECS[d.categoryId] || []).map(([k]) => [k, d[k]]));
        specKeys.forEach((k) => delete rest[k]);
        const data = { ...rest, gstRate: +d.gstRate, specs, image };
        if (p) {
          if (tracked(p.categoryId) !== tracked(d.categoryId) && (x.units.some((u) => u.productId === id) || p.qty > 0)) throw new Error("Cannot switch between serialised and non-serialised categories while stock exists");
          Object.assign(x.products.find((y) => y.id === id)!, data);
          return;
        }
        const nid = uid("prd");
        x.products.push({ ...data, id: nid, qty: 0, createdAt: today() } as Product);
        const list = serials.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean);
        if (tracked(d.categoryId)) {
          if (new Set(list.map((s: string) => s.toLowerCase())).size !== list.length || list.some((s: string) => serialExists(x, s))) throw new Error("Duplicate IMEI / serial number");
          if (list.length) adjustStock(x, nid, "Stock In", list.length, list, "Opening stock");
        } else if (openingQty > 0) adjustStock(x, nid, "Stock In", openingQty, [], "Opening stock");
      }, p ? "Product updated" : "Product added")} />
  );
}
