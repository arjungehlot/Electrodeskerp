import { useMemo, useState } from "react";
import { Minus, Plus, Search, ShoppingCart, Trash2, UserPlus, X } from "lucide-react";
import { useStore } from "../store/store";
import { createSale, stockMap } from "../lib/logic";
import { calcBill } from "../lib/gst";
import { inr, round2 } from "../lib/format";
import { invoiceDoc } from "../lib/docs";
import { METHODS, STATES, type Line, type Product } from "../lib/types";
import { Badge, cx, Empty, Select } from "../components/ui";
import { CustomerForm, Thumb } from "../components/shared";
import { DocDrawer } from "../components/DocDrawer";

export default function Pos() {
  const { db, run, toast } = useStore();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [brand, setBrand] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [customerId, setCustomer] = useState(db.customers[0]?.id || "");
  const [state, setState] = useState("");
  const [inclusive, setInclusive] = useState(db.settings.tax.inclusive);
  const [billDiscount, setBillDiscount] = useState(0);
  const [method, setMethod] = useState("UPI");
  const [paid, setPaid] = useState<string>("");
  const [adding, setAdding] = useState(false);
  const [doneId, setDone] = useState("");
  const [sheet, setSheet] = useState(false);

  const stock = useMemo(() => stockMap(db), [db]);
  const customer = db.customers.find((c) => c.id === customerId);
  const supply = state || customer?.state || db.settings.business.state;
  const interState = supply !== db.settings.business.state;
  const bill = calcBill(cart, { billDiscount, inclusive, interState });
  const credit = method === "Credit Sale";
  const paidAmt = credit ? 0 : paid === "" ? bill.totals.total : +paid;

  const needle = q.trim().toLowerCase();
  const products = db.products.filter((p) => p.status === "Active" && (!cat || p.categoryId === cat) && (!brand || p.brand === brand) &&
    (!needle || [p.name, p.sku, p.brand, p.model].some((s) => s.toLowerCase().includes(needle)) || db.units.some((u) => u.productId === p.id && u.status === "In Stock" && u.serial.toLowerCase().includes(needle))))
    .sort((a, b) => Number(!stock.get(a.id)) - Number(!stock.get(b.id)));

  const add = (p: Product, serial?: string) => {
    const have = stock.get(p.id) || 0;
    const line = cart.find((l) => l.productId === p.id);
    if ((line?.qty || 0) >= have) return toast(have ? `Only ${have} in stock` : `${p.name} is out of stock`, "error");
    const serials = serial ? [serial] : [];
    if (line) setCart(cart.map((l) => (l === line ? { ...l, qty: l.qty + 1, serials: [...l.serials, ...serials.filter((s) => !l.serials.includes(s))] } : l)));
    else setCart([...cart, { productId: p.id, name: p.name, hsn: p.hsn, qty: 1, price: p.sellingPrice, discount: 0, gstRate: p.gstRate, cost: p.purchasePrice, serials }]);
  };
  const scan = () => { // Enter on an exact IMEI / serial / SKU adds it straight to the bill
    const u = db.units.find((x) => x.status === "In Stock" && x.serial.toLowerCase() === needle);
    const p = db.products.find((x) => x.id === u?.productId || x.sku.toLowerCase() === needle) || (products.length === 1 ? products[0] : undefined);
    if (!p) return;
    if (u && cart.some((l) => l.serials.includes(u.serial))) return toast("That device is already on the bill", "error");
    add(p, u?.serial);
    setQ("");
  };
  const patch = (i: number, p: Partial<Line>) => setCart(cart.map((l, x) => (x === i ? { ...l, ...p } : l)));
  const setQty = (i: number, qty: number) => {
    const have = stock.get(cart[i].productId) || 0;
    if (qty < 1) return setCart(cart.filter((_, x) => x !== i));
    if (qty > have) toast(`Only ${have} in stock`, "error");
    const n = Math.min(qty, have);
    patch(i, { qty: n, serials: cart[i].serials.slice(0, n), discount: Math.min(cart[i].discount, n * cart[i].price) });
  };

  const generate = () => {
    const r = run((x) => createSale(x, { customerId, items: cart, billDiscount, inclusive, placeOfSupply: supply, method, paid: paidAmt }), "Invoice generated and saved");
    if (!r) return;
    setDone(r.value.id); setCart([]); setBillDiscount(0); setPaid(""); setSheet(false); setState(""); setCustomer(db.customers[0]?.id || "");
  };

  const done = db.sales.find((s) => s.id === doneId);
  const count = cart.reduce((t, l) => t + l.qty, 0);
  const sum = (label: string, value: string, cls?: string) => <div className={cx("flex justify-between text-xs", cls || "text-muted")}><span>{label}</span><span className="tabular-nums">{value}</span></div>;

  return (
    <div className="lg:grid lg:h-[calc(100vh-5.5rem)] lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-3">
      <div className="flex min-h-0 min-w-0 flex-col pb-16 lg:pb-0">
        <div className="mb-2 flex flex-wrap gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search size={15} className="absolute left-2.5 top-2.5 text-muted" />
            <input autoFocus className="input !pl-8" placeholder="Search name, SKU or scan IMEI / serial, then Enter" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && scan()} />
          </div>
          <Select className="!w-36" placeholder="All brands" value={brand} onChange={setBrand} options={[...new Set(db.products.map((p) => p.brand))].sort()} />
        </div>
        <div className="scroll-thin mb-2 flex shrink-0 gap-1.5 overflow-x-auto pb-1">
          {[{ id: "", name: "All" }, ...db.categories].map((c) => (
            <button key={c.id} onClick={() => setCat(c.id)} className={cx("whitespace-nowrap rounded border px-2.5 py-1 text-xs font-medium", cat === c.id ? "border-primary bg-primary text-white" : "border-line bg-white text-slate-600")}>{c.name}</button>
          ))}
        </div>
        <div className="scroll-thin grid min-h-0 auto-rows-max grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 2xl:grid-cols-4">
          {products.map((p) => {
            const s = stock.get(p.id) || 0;
            return (
              <button key={p.id} disabled={!s} onClick={() => add(p)} className="card flex flex-col p-2.5 text-left transition hover:border-primary disabled:opacity-50 disabled:hover:border-line">
                <div className="flex items-start justify-between gap-1"><Thumb p={p} size={40} /><Badge>{p.condition}</Badge></div>
                <p className="mt-2 line-clamp-2 min-h-[34px] text-[12.5px] font-medium leading-snug">{p.name}</p>
                <p className="text-[11px] text-muted">{p.brand} · GST {p.gstRate}%</p>
                <div className="mt-1.5 flex items-center justify-between gap-1">
                  <b className="text-sm tabular-nums">{inr(p.sellingPrice)}</b>
                  <span className={cx("text-[11px] font-medium", !s ? "text-danger" : s <= p.minStock ? "text-warning" : "text-success")}>{s ? `${s} left` : "Out"}</span>
                </div>
              </button>
            );
          })}
          {!products.length && <div className="col-span-full"><Empty title="No products found" hint="Change the search, category or brand." /></div>}
        </div>
      </div>

      {!sheet && (
        <button className="btn-primary fixed inset-x-3 bottom-3 z-20 !h-11 shadow-lg lg:hidden" onClick={() => setSheet(true)}>
          <ShoppingCart size={16} /> View bill · {count} item(s) · {inr(bill.totals.total)}
        </button>
      )}
      <div className={cx("min-h-0 min-w-0 flex-col bg-white lg:card lg:static lg:flex lg:overflow-hidden", sheet ? "drawer-in fixed inset-y-0 right-0 z-40 flex w-full shadow-drawer sm:max-w-md" : "hidden")}>
        <div className="flex items-center justify-between border-b border-blue-100 bg-gradient-to-b from-[#F1F6FF] to-[#E8EFFC] px-3 py-2">
          <h2 className="text-sm font-semibold">Current Bill <span className="text-muted">({count})</span></h2>
          <div className="flex items-center gap-2">
            {!!cart.length && <button className="text-xs font-medium text-danger" onClick={() => setCart([])}>Clear</button>}
            <button className="p-1 text-muted lg:hidden" onClick={() => setSheet(false)} aria-label="Close bill"><X size={17} /></button>
          </div>
        </div>
        <div className="flex gap-1.5 border-b border-line p-2">
          <Select value={customerId} onChange={(v) => { setCustomer(v); setState(""); }} options={db.customers.map((c) => ({ value: c.id, label: `${c.name} · ${c.phone}` }))} />
          <button className="btn-outline !px-2.5" onClick={() => setAdding(true)} title="Add new customer" aria-label="Add new customer"><UserPlus size={15} /></button>
        </div>
        <div className="scroll-thin min-h-[80px] flex-1 overflow-y-auto">
          {cart.map((l, i) => {
            const units = db.units.filter((u) => u.productId === l.productId && u.status === "In Stock");
            return (
              <div key={l.productId} className="border-b border-slate-100 px-3 py-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13px] font-medium leading-snug">{l.name}</p>
                  <button className="text-muted hover:text-danger" onClick={() => setCart(cart.filter((_, x) => x !== i))} aria-label={`Remove ${l.name}`}><Trash2 size={14} /></button>
                </div>
                <div className="mt-1 flex items-end gap-2">
                  <div className="flex items-center rounded border border-line">
                    <button className="p-1.5" onClick={() => setQty(i, l.qty - 1)} aria-label="Decrease"><Minus size={12} /></button>
                    <span className="w-7 text-center text-[13px] tabular-nums">{l.qty}</span>
                    <button className="p-1.5" onClick={() => setQty(i, l.qty + 1)} aria-label="Increase"><Plus size={12} /></button>
                  </div>
                  <label className="text-[10px] text-muted">Unit price<input type="number" min={0} className="input !h-7 !w-24" value={l.price} onChange={(e) => patch(i, { price: Math.max(0, +e.target.value) })} /></label>
                  <label className="text-[10px] text-muted">Discount ₹<input type="number" min={0} className="input !h-7 !w-20" value={l.discount || ""} onChange={(e) => patch(i, { discount: Math.min(Math.max(0, +e.target.value), l.price * l.qty) })} /></label>
                  <div className="ml-auto text-right"><p className="text-[10px] text-muted">GST {l.gstRate}%</p><p className="text-[13px] font-semibold tabular-nums">{inr(bill.rows[i].gross)}</p></div>
                </div>
                {!!units.length && Array.from({ length: l.qty }, (_, n) => (
                  <select key={n} className="input !mt-1 !h-7 !text-[11px]" value={l.serials[n] || ""} aria-label="IMEI or serial"
                    onChange={(e) => { const s = [...l.serials]; s[n] = e.target.value; patch(i, { serials: s }); }}>
                    <option value="">Auto-select IMEI / serial</option>
                    {units.filter((u) => u.serial === l.serials[n] || !l.serials.includes(u.serial)).map((u) => <option key={u.id} value={u.serial}>{u.serial} · {u.physicalCondition}{u.batteryHealth ? ` · ${u.batteryHealth}%` : ""}</option>)}
                  </select>
                ))}
              </div>
            );
          })}
          {!cart.length && <Empty title="Bill is empty" hint="Tap a product or scan an IMEI to add it." />}
        </div>
        <div className="space-y-1 border-t border-line bg-slate-50 p-3">
          <div className="mb-1.5 grid grid-cols-2 gap-2">
            <label className="text-[10px] text-muted">Place of supply<Select className="!h-7 !text-xs" value={supply} onChange={setState} options={STATES} /></label>
            <label className="text-[10px] text-muted">Bill discount ₹<input type="number" min={0} className="input !h-7 !text-xs" value={billDiscount || ""} onChange={(e) => setBillDiscount(Math.max(0, +e.target.value))} /></label>
          </div>
          <label className="flex items-center gap-1.5 pb-1 text-xs text-muted"><input type="checkbox" className="accent-primary" checked={inclusive} onChange={(e) => setInclusive(e.target.checked)} /> Prices include GST</label>
          {sum("Subtotal", inr(round2(cart.reduce((t, l) => t + l.price * l.qty, 0)), 2))}
          {!!(bill.billDiscount || cart.some((l) => l.discount)) && sum("Discount", "− " + inr(bill.billDiscount + cart.reduce((t, l) => t + l.discount, 0), 2), "text-success")}
          {sum("Taxable amount", inr(bill.totals.taxable, 2))}
          {interState ? sum("IGST", inr(bill.totals.igst, 2)) : <>{sum("CGST", inr(bill.totals.cgst, 2))}{sum("SGST", inr(bill.totals.sgst, 2))}</>}
          {sum("Round off", inr(bill.totals.roundOff, 2))}
          <div className="flex items-baseline justify-between border-t border-line pt-1"><span className="text-sm font-semibold">Grand Total</span><span className="text-xl font-bold tabular-nums text-primary">{inr(bill.totals.total)}</span></div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="text-[10px] text-muted">Payment method<Select value={method} onChange={setMethod} options={[...METHODS, "Credit Sale"]} /></label>
            <label className="text-[10px] text-muted">Amount received ₹<input type="number" min={0} className="input" disabled={credit} value={credit ? 0 : paid} placeholder={`Full ${bill.totals.total}`} onChange={(e) => setPaid(e.target.value)} /></label>
          </div>
          {bill.totals.total - paidAmt > 0.5 && !!cart.length && <p className="text-xs font-medium text-warning">Balance {inr(bill.totals.total - paidAmt)} will be added to customer outstanding</p>}
          <button className="btn-primary !mt-2 !h-10 w-full !text-sm" disabled={!cart.length} onClick={generate}>Generate Invoice</button>
        </div>
      </div>
      <CustomerForm open={adding} onClose={() => setAdding(false)} onSaved={(id) => { setCustomer(id); setState(""); }} />
      {done && <DocDrawer make={(t) => invoiceDoc(db, done, t)} formats={["A4", "80mm"]} onClose={() => setDone("")} />}
    </div>
  );
}
