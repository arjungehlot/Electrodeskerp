import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, Plus, ShieldCheck, X } from "lucide-react";
import { z } from "zod";
import { useStore } from "../store/store";
import { approveReturn, createReturn, isTracked, rejectReturn, returnableQty, uid, warrantyList } from "../lib/logic";
import { daysBetween, fdate, inr, today } from "../lib/format";
import { METHODS, type Return } from "../lib/types";
import { Badge, DataTable, Drawer, Field, IconBtn, PageHeader, Select, Tabs, Tiles } from "../components/ui";
import { FormDrawer, v } from "../components/FormDrawer";
import { NameCell } from "../components/shared";

export default function Returns() {
  const { db, run, confirm } = useStore();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState("Sales Returns");
  const [form, setForm] = useState<{ type: "sale" | "purchase"; refId: string } | null>(null);
  const [register, setRegister] = useState(false);
  useEffect(() => {
    const s = params.get("sale"), p = params.get("purchase");
    if (s || p) { setForm({ type: s ? "sale" : "purchase", refId: (s || p)! }); setTab(s ? "Sales Returns" : "Purchase Returns"); setParams({}, { replace: true }); }
  }, [params, setParams]);
  const type = tab === "Purchase Returns" ? "purchase" : "sale";
  const party = (r: Return) => (r.type === "sale" ? db.customers.find((c) => c.id === r.partyId)?.name : db.suppliers.find((c) => c.id === r.partyId)?.company) || "—";
  const rows = db.returns.filter((r) => r.type === type).sort((a, b) => b.date.localeCompare(a.date));
  const warranties = warrantyList(db);
  const approve = (r: Return) => confirm({
    title: `Approve ${r.no}?`, confirmText: "Approve return",
    message: r.type === "purchase" ? `Stock will be reduced and ${inr(r.amount)} adjusted against the supplier.`
      : `${r.restock === "Resalable" ? "Items go back into saleable stock" : "Items are marked damaged and kept out of stock"}. ${r.resolution === "Replacement" ? "A replacement unit will be issued from stock." : `Value ${inr(r.amount)} is credited; money already received in excess is ${r.resolution === "Exchange" ? "moved to the new invoice" : "refunded"}.`}`,
    onConfirm: () => run((x) => approveReturn(x, r.id), "Return approved; stock and accounts updated"),
  });
  return (
    <>
      <PageHeader title="Returns & Warranty" sub="Returns, refunds, exchanges, replacements and warranty tracking">
        {tab === "Warranty" ? <button className="btn-primary" onClick={() => setRegister(true)}><ShieldCheck size={15} /> Register warranty</button>
          : <button className="btn-primary" onClick={() => setForm({ type, refId: "" })}><Plus size={15} /> New {type === "sale" ? "Sales" : "Purchase"} Return</button>}
      </PageHeader>
      <Tabs tabs={["Sales Returns", "Purchase Returns", "Warranty"]} value={tab} onChange={setTab} />
      {tab !== "Warranty" ? <>
        <Tiles items={[{ label: "Returns", value: String(rows.length) }, { label: "Awaiting approval", value: String(rows.filter((r) => r.status === "Pending").length), tone: "text-warning" },
          { label: "Approved value", value: inr(rows.filter((r) => r.status === "Approved").reduce((t, r) => t + r.amount, 0)) }, { label: "Refunded", value: inr(rows.reduce((t, r) => t + r.refunded, 0)) }]} />
        <DataTable rows={rows} csv="returns" search="Search return, bill or party…" dateOf={(r) => r.date}
          filters={[{ label: "Status", options: ["Pending", "Approved", "Rejected"], get: (r) => r.status }]}
          actions={(r) => r.status === "Pending" && <>
            <IconBtn icon={Check} label="Approve" onClick={() => approve(r)} />
            <IconBtn icon={X} label="Reject" danger onClick={() => confirm({ title: `Reject ${r.no}?`, message: "No stock or payment changes will be made.", confirmText: "Reject", danger: true, onConfirm: () => run((x) => rejectReturn(x, r.id), "Return rejected") })} />
          </>}
          columns={[
            { header: "Return", value: (r) => r.no, render: (r) => r.no },
            { header: "Date", value: (r) => r.date, render: (r) => <span className="whitespace-nowrap text-slate-600">{fdate(r.date)}</span> },
            { header: "Against", value: (r) => r.refNo },
            { header: type === "sale" ? "Customer" : "Supplier", value: party },
            { header: "Items", value: (r) => r.items.map((i) => `${i.name} ×${i.qty}`).join(", "), hide: "lg" },
            { header: "Resolution", value: (r) => r.resolution, hide: "md" },
            { header: "Reason", value: (r) => r.reason, hide: "xl" },
            { header: "Value", value: (r) => r.amount, render: (r) => inr(r.amount), right: true },
            { header: "Status", value: (r) => r.status, render: (r) => <Badge>{r.status}</Badge> },
          ]} />
      </> : <DataTable rows={warranties} csv="warranty" search="Search serial, product, customer…" initialSort={{ col: 4, dir: 1 }}
        filters={[{ label: "Warranty", options: ["Active", "Expiring soon", "Expired"], get: (w) => (w.expiry < today() ? "Expired" : daysBetween(today(), w.expiry) <= 30 ? "Expiring soon" : "Active") }]}
        columns={[
          { header: "Serial / IMEI", value: (w) => w.serial, render: (w) => <span className="font-mono text-xs">{w.serial}</span> },
          { header: "Product", value: (w) => w.productName },
          { header: "Customer", value: (w) => db.customers.find((c) => c.id === w.customerId)?.name || "—", hide: "md" },
          { header: "Source", value: (w) => w.ref, hide: "lg" },
          { header: "Expires", value: (w) => w.expiry, render: (w) => <NameCell title={fdate(w.expiry)} sub={`${w.months} months from ${fdate(w.start)}`} /> },
          { header: "Status", value: (w) => (w.expiry < today() ? "Expired" : "Active"), render: (w) => w.expiry < today() ? <Badge>Expired</Badge> : daysBetween(today(), w.expiry) <= 30 ? <Badge color="amber">{`${daysBetween(today(), w.expiry)} days left`}</Badge> : <Badge>Active</Badge> },
        ]} />}
      {form && <ReturnForm init={form} onClose={() => setForm(null)} />}
      {register && <FormDrawer open onClose={() => setRegister(false)} title="Register warranty" sub="For devices sold outside this system"
        values={{ serial: "", productName: "", customerId: "", start: today(), months: db.settings.inventory.warranty["Brand New"] }}
        schema={z.object({ serial: v.req, productName: v.req, customerId: v.req, start: v.req, months: v.pos })}
        fields={[{ name: "serial", label: "Serial / IMEI" }, { name: "productName", label: "Product" }, { name: "customerId", label: "Customer", type: "select", options: db.customers.map((c) => ({ value: c.id, label: c.name })) }, { name: "start", label: "Start date", type: "date" }, { name: "months", label: "Warranty (months)", type: "number" }]}
        onSubmit={(d) => !!run((x) => {
          if (warrantyList(x).some((w) => w.serial.toLowerCase() === d.serial.toLowerCase())) throw new Error("A warranty already exists for this serial");
          x.warranties.push({ ...d, id: uid("war") });
        }, "Warranty registered")} />}
    </>
  );
}

function ReturnForm({ init, onClose }: { init: { type: "sale" | "purchase"; refId: string }; onClose: () => void }) {
  const { db, run } = useStore();
  const sale = init.type === "sale";
  const [refId, setRef] = useState(init.refId);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [serials, setSerials] = useState<Record<string, string[]>>({});
  const [reason, setReason] = useState("");
  const [resolution, setResolution] = useState<Return["resolution"]>("Refund");
  const [restock, setRestock] = useState<Return["restock"]>("Resalable");
  const [method, setMethod] = useState("Cash");
  const [exchange, setExchange] = useState("");
  const bills = sale ? db.sales.filter((s) => s.status !== "Cancelled").map((s) => ({ value: s.id, label: `${s.no} · ${db.customers.find((c) => c.id === s.customerId)?.name} · ${inr(s.total)}` })).reverse()
    : db.purchases.filter((p) => p.items.some((i) => i.received)).map((p) => ({ value: p.id, label: `${p.no} · ${db.suppliers.find((c) => c.id === p.supplierId)?.company}` }));
  const s = db.sales.find((x) => x.id === refId), p = db.purchases.find((x) => x.id === refId);
  const items: { productId: string; name: string; serials: string[] }[] = sale
    ? (s?.items || []).map((i) => ({ productId: i.productId, name: i.name, serials: i.serials.filter((sn) => db.units.some((u) => u.serial === sn && u.saleId === s!.id)) }))
    : (p?.items || []).map((i) => ({ productId: i.productId, name: i.name, serials: db.units.filter((u) => u.productId === i.productId && u.status === "In Stock").map((u) => u.serial) }));
  const submit = () => {
    if (!reason.trim()) return run(() => { throw new Error("Enter the reason for return"); });
    if (resolution === "Exchange" && !exchange) return run(() => { throw new Error("Choose the exchange product"); });
    const lines = items.map((i) => {
      const tracked = isTracked(db, db.products.find((x) => x.id === i.productId)!);
      return { productId: i.productId, qty: tracked ? serials[i.productId]?.length || 0 : qty[i.productId] || 0, serials: serials[i.productId] || [] };
    });
    if (run((x) => createReturn(x, { type: init.type, refId, lines, reason, resolution, restock, refundMethod: method, exchangeProductId: exchange }), "Return raised — approve it to apply changes")) onClose();
  };
  return (
    <Drawer open onClose={onClose} title={sale ? "New Sales Return" : "New Purchase Return"} size="md"
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!refId} onClick={submit}>Submit return</button></>}>
      <div className="card space-y-3 p-4">
        <Field label={sale ? "Invoice" : "Purchase"}><Select value={refId} placeholder="Select…" options={bills} onChange={(x) => { setRef(x); setQty({}); setSerials({}); }} /></Field>
        {items.map((i) => {
          const prod = db.products.find((x) => x.id === i.productId);
          if (!prod) return null;
          const max = returnableQty(db, refId, i.productId, init.type);
          return (
            <div key={i.productId} className="rounded border border-line p-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium">{i.name}<span className="block text-[11px] text-muted">{max} returnable</span></p>
                {!isTracked(db, prod) && <input type="number" min={0} max={max} className="input !w-20" aria-label="Return quantity" value={qty[i.productId] || ""} onChange={(e) => setQty({ ...qty, [i.productId]: Math.min(max, Math.max(0, Math.floor(+e.target.value))) })} />}
              </div>
              {isTracked(db, prod) && max > 0 && i.serials.map((sn) => (
                <label key={sn} className="mt-1 flex items-center gap-2 font-mono text-xs">
                  <input type="checkbox" className="accent-primary" checked={serials[i.productId]?.includes(sn) || false}
                    onChange={(e) => setSerials({ ...serials, [i.productId]: e.target.checked ? [...(serials[i.productId] || []), sn] : serials[i.productId].filter((x) => x !== sn) })} />{sn}
                </label>
              ))}
            </div>
          );
        })}
        <Field label="Reason"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Defective display" /></Field>
        {sale && <div className="grid grid-cols-2 gap-3">
          <Field label="Resolution"><Select value={resolution} onChange={(x) => setResolution(x as Return["resolution"])} options={["Refund", "Replacement", "Exchange"]} /></Field>
          <Field label="Returned item condition"><Select value={restock} onChange={(x) => setRestock(x as Return["restock"])} options={["Resalable", "Damaged"]} /></Field>
        </div>}
        {resolution !== "Replacement" && <Field label={sale ? "Refund method" : "Refund received via"}><Select value={method} onChange={setMethod} options={METHODS} /></Field>}
        {resolution === "Exchange" && <Field label="Exchange with" hint="A new invoice is created with the return credit applied"><Select value={exchange} placeholder="Select product…" onChange={setExchange} options={db.products.filter((x) => x.status === "Active").map((x) => ({ value: x.id, label: `${x.name} · ${inr(x.sellingPrice)}` }))} /></Field>}
      </div>
    </Drawer>
  );
}
