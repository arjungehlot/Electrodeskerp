import { useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Ban, Eye, FileText, IndianRupee, Plus, Undo2 } from "lucide-react";
import { useStore } from "../store/store";
import { cancelSale, creditNotes, paidFor, saleBalance, salePayStatus } from "../lib/logic";
import { fdate, inr } from "../lib/format";
import { invoiceDoc } from "../lib/docs";
import type { Sale } from "../lib/types";
import { Badge, DataTable, Drawer, IconBtn, Info, MiniTable, PageHeader, Tabs, Tiles, Section, Stats } from "../components/ui";
import { NameCell, PaymentDrawer, PayTarget, Person } from "../components/shared";
import { DocDrawer } from "../components/DocDrawer";

export default function Invoices() {
  const { db, run, confirm } = useStore();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState("All Sales");
  const [pay, setPay] = useState<PayTarget | null>(null);
  const [docId, setDoc] = useState("");
  const open = db.sales.find((s) => s.id === params.get("open"));
  const name = (s: Sale) => db.customers.find((c) => c.id === s.customerId)?.name || "—";
  const rows = [...db.sales].filter((s) => tab === "All Sales" || (tab === "Cancelled" ? s.status === "Cancelled" : s.status !== "Cancelled" && saleBalance(db, s) > 0.5)).sort((a, b) => b.date.localeCompare(a.date));
  const live = db.sales.filter((s) => s.status !== "Cancelled");
  const cancel = (s: Sale) => confirm({ title: `Cancel ${s.no}?`, message: "Stock will be restored and any amount received will be recorded as refunded. This cannot be undone.", confirmText: "Cancel invoice", danger: true, onConfirm: () => run((x) => cancelSale(x, s.id), "Invoice cancelled") });
  const receive = (s: Sale) => setPay({ refType: "sale", refId: s.id, title: s.no, due: saleBalance(db, s) });
  const actions = (s: Sale) => <>
    <IconBtn icon={Eye} label="View details" onClick={() => setParams({ open: s.id })} />
    <IconBtn icon={FileText} label="Invoice" onClick={() => setDoc(s.id)} />
    {s.status !== "Cancelled" && saleBalance(db, s) > 0.5 && <IconBtn icon={IndianRupee} label="Receive payment" onClick={() => receive(s)} />}
    {s.status !== "Cancelled" && <>
      <IconBtn icon={Undo2} label="Return" onClick={() => nav(`/returns?sale=${s.id}`)} />
      <IconBtn icon={Ban} label="Cancel invoice" danger onClick={() => cancel(s)} />
    </>}
  </>;
  const doc = db.sales.find((s) => s.id === docId);
  return (
    <>
      <PageHeader title="Sales & Invoices" sub="Invoice history, payments and cancellations"><button className="btn-primary" onClick={() => nav("/pos")}><Plus size={15} /> New Bill</button></PageHeader>
      <Tiles items={[
        { label: "Invoices", value: String(live.length) }, { label: "Total billed", value: inr(live.reduce((t, s) => t + s.total, 0)) },
        { label: "Pending on invoices", value: inr(live.reduce((t, s) => t + Math.max(saleBalance(db, s), 0), 0)), tone: "text-warning" },
        { label: "Cancelled", value: String(db.sales.length - live.length) },
      ]} />
      <Tabs tabs={["All Sales", "Pending Payment", "Cancelled"]} value={tab} onChange={setTab} />
      <DataTable rows={rows} csv="invoices" search="Search invoice or customer…" dateOf={(s) => s.date} onRowClick={(s) => setParams({ open: s.id })} actions={actions}
        filters={[{ label: "Payment", options: ["Paid", "Partial", "Unpaid"], get: (s) => salePayStatus(db, s) }]}
        columns={[
          { header: "Invoice", value: (s) => s.no, render: (s) => s.no },
          { header: "Date", value: (s) => s.date, render: (s) => <span className="whitespace-nowrap text-slate-600">{fdate(s.date)}</span> },
          { header: "Customer", value: name, render: (s) => <Person name={name(s)} /> },
          { header: "Items", value: (s) => s.items.map((i) => i.name).join(", "), render: (s) => <span className="line-clamp-1 max-w-[240px] text-muted">{s.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</span>, hide: "xl" },
          { header: "GST", value: (s) => +(s.cgst + s.sgst + s.igst).toFixed(2), render: (s) => inr(s.cgst + s.sgst + s.igst), right: true, hide: "lg" },
          { header: "Total", value: (s) => s.total, render: (s) => <b>{inr(s.total)}</b>, right: true },
          { header: "Balance", value: (s) => saleBalance(db, s), render: (s) => (saleBalance(db, s) > 0.5 ? <span className="font-medium text-danger">{inr(saleBalance(db, s))}</span> : "—"), right: true, hide: "md" },
          { header: "Status", value: (s) => salePayStatus(db, s), render: (s) => <Badge>{salePayStatus(db, s)}</Badge> },
        ]} />
      <Drawer open={!!open} onClose={() => setParams({})} title={open?.no || ""} sub={open && `${name(open)} · ${fdate(open.date)}`} size="lg"
        footer={open && <>
          {open.status !== "Cancelled" && <button className="btn-outline" onClick={() => nav(`/returns?sale=${open.id}`)}><Undo2 size={14} /> Return / Refund</button>}
          {open.status !== "Cancelled" && saleBalance(db, open) > 0.5 && <button className="btn-outline" onClick={() => receive(open)}><IndianRupee size={14} /> Receive payment</button>}
          <button className="btn-primary" onClick={() => setDoc(open.id)}><FileText size={14} /> View invoice</button>
        </>}>
        {open && <div className="space-y-2.5">
          <Stats items={[["Invoice total", inr(open.total), "blue"], ["Paid", inr(paidFor(db, "sale", open.id)), "green"], ["Returned", inr(creditNotes(db, open.id)), "violet"], ["Balance due", inr(saleBalance(db, open)), saleBalance(db, open) > 0.5 ? "red" : "slate"]]} />
          <Info rows={[["Status", <Badge>{salePayStatus(db, open)}</Badge>], ["Place of supply", open.placeOfSupply], ["Customer", name(open)]]} />
          <MiniTable head={["Product", "Qty", "Price", "Discount"]} right={[1, 2, 3]} rows={open.items.map((i) => [<NameCell title={i.name} sub={i.serials.join(", ")} />, i.qty, inr(i.price), inr(i.discount)])} />
          <Info rows={[["Taxable", inr(open.taxable, 2)], ["CGST", inr(open.cgst, 2)], ["SGST", inr(open.sgst, 2)], ["IGST", inr(open.igst, 2)], ["Bill discount", inr(open.billDiscount)], ["Round off", inr(open.roundOff, 2)]]} />
          <Section title="Transaction history">
            <MiniTable head={["Date", "Receipt", "Method", "Amount"]} right={[3]} rows={db.payments.filter((p) => p.refType === "sale" && p.refId === open.id).map((p) => [fdate(p.date), p.no, `${p.method}${p.kind === "refund" ? " (refund)" : ""}`, inr(p.amount)])} />
          </Section>
        </div>}
      </Drawer>
      <PaymentDrawer target={pay} onClose={() => setPay(null)} />
      {doc && <DocDrawer make={(t) => invoiceDoc(db, doc, t)} formats={["A4", "80mm"]} onClose={() => setDoc("")} />}
    </>
  );
}
