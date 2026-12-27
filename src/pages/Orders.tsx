import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, FileText, Plus, Truck } from "lucide-react";
import { useStore } from "../store/store";
import { createOrder, invoiceOrder, orderPaid, payStatus, updateOrderStatus } from "../lib/logic";
import { fdate, inr } from "../lib/format";
import { calcBill } from "../lib/gst";
import { invoiceDoc } from "../lib/docs";
import { METHODS, ORDER_STATUSES, type Line, type Order } from "../lib/types";
import { Badge, DataTable, Drawer, Field, IconBtn, Info, MiniTable, PageHeader, Select, Tabs, Section, Stats } from "../components/ui";
import { LineEditor, NameCell, Person } from "../components/shared";
import { DocDrawer } from "../components/DocDrawer";

const GROUPS: Record<string, string[]> = {
  all: ORDER_STATUSES, pending: ["Pending"], processing: ["Confirmed", "Processing", "Ready for Dispatch"], completed: ["Delivered"],
};

export default function Orders({ view }: { view: "all" | "pending" | "processing" | "completed" }) {
  const { db, run, confirm } = useStore();
  const nav = useNavigate();
  const [openId, setOpen] = useState("");
  const [creating, setCreating] = useState(false);
  const [docId, setDoc] = useState("");
  const [tab, setTab] = useState("All");
  const name = (o: Order) => db.customers.find((c) => c.id === o.customerId)?.name || "—";
  const rows = db.orders.filter((o) => GROUPS[view].includes(o.status) && (view !== "all" || tab === "All" || o.status === tab)).sort((a, b) => b.date.localeCompare(a.date));
  const open = db.orders.find((o) => o.id === openId);
  const change = (o: Order, status: string) => {
    const go = () => run((x) => updateOrderStatus(x, o.id, status), `${o.no} marked ${status}`);
    if (status === "Cancelled") confirm({ title: `Cancel ${o.no}?`, message: "Any invoice will be cancelled, stock restored and money received will be refunded.", confirmText: "Cancel order", danger: true, onConfirm: go });
    else go();
  };
  const statusSelect = (o: Order) => ["Delivered", "Cancelled"].includes(o.status) ? <Badge>{o.status}</Badge> : (
    <span onClick={(e) => e.stopPropagation()}>
      <Select className="!h-7 !w-40 !text-xs" value={o.status} onChange={(s) => change(o, s)}
        options={o.status === "Dispatched" ? ["Dispatched", "Delivered"] : ["Pending", "Confirmed", "Processing", "Ready for Dispatch", "Cancelled"]} />
    </span>
  );
  const sale = db.sales.find((s) => s.id === docId);
  return (
    <>
      <PageHeader title={{ all: "All Orders", pending: "Pending Orders", processing: "Processing Orders", completed: "Completed Orders" }[view]} sub="Stock is deducted when an order is invoiced">
        <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={15} /> New Order</button>
      </PageHeader>
      {view === "all" && <Tabs tabs={["All", ...ORDER_STATUSES]} value={tab} onChange={setTab} />}
      <DataTable rows={rows} csv="orders" search="Search order or customer…" dateOf={(o) => o.date} onRowClick={(o) => setOpen(o.id)}
        filters={[{ label: "Payment", options: ["Paid", "Partial", "Unpaid"], get: (o) => payStatus(o.total, orderPaid(db, o)) }]}
        actions={(o) => <>
          <IconBtn icon={Eye} label="View order" onClick={() => setOpen(o.id)} />
          {o.saleId && <IconBtn icon={FileText} label="Invoice" onClick={() => setDoc(o.saleId!)} />}
          {o.status === "Ready for Dispatch" && <IconBtn icon={Truck} label="Dispatch" onClick={() => nav(`/dispatch?order=${o.id}`)} />}
        </>}
        columns={[
          { header: "Order", value: (o) => o.no, render: (o) => o.no },
          { header: "Date", value: (o) => o.date, render: (o) => <span className="whitespace-nowrap text-slate-600">{fdate(o.date)}</span> },
          { header: "Customer", value: name, render: (o) => <Person name={name(o)} /> },
          { header: "Products", value: (o) => o.items.map((i) => i.name).join(", "), render: (o) => <span className="line-clamp-1 max-w-[220px] text-muted">{o.items.map((i) => i.name).join(", ")}</span>, hide: "lg" },
          { header: "Qty", value: (o) => o.items.reduce((t, i) => t + i.qty, 0), right: true, hide: "md" },
          { header: "Amount", value: (o) => o.total, render: (o) => <b>{inr(o.total)}</b>, right: true },
          { header: "Payment", value: (o) => payStatus(o.total, orderPaid(db, o)), render: (o) => <Badge>{o.status === "Cancelled" ? "Cancelled" : payStatus(o.total, orderPaid(db, o))}</Badge>, hide: "sm" },
          { header: "Delivery address", value: (o) => o.address, render: (o) => <span className="line-clamp-1 max-w-[180px] text-muted">{o.address}</span>, hide: "xl" },
          { header: "Order status", value: (o) => o.status, render: statusSelect },
        ]} />
      <Drawer open={!!open} onClose={() => setOpen("")} title={open?.no || ""} sub={open && `${name(open)} · ${fdate(open.date)}`} size="lg"
        footer={open && <>
          {!open.saleId && open.status !== "Cancelled" && <button className="btn-outline" onClick={() => run((x) => invoiceOrder(x, open.id), "Invoice generated, stock updated")}>Generate invoice</button>}
          {open.saleId && <button className="btn-outline" onClick={() => setDoc(open.saleId!)}><FileText size={14} /> Invoice</button>}
          {open.saleId && <button className="btn-outline" onClick={() => nav(`/invoices?open=${open.saleId}`)}>Payments</button>}
          {open.status === "Ready for Dispatch" && <button className="btn-primary" onClick={() => nav(`/dispatch?order=${open.id}`)}><Truck size={14} /> Create dispatch</button>}
        </>}>
        {open && <div className="space-y-2.5">
          <Stats items={[["Order amount", inr(open.total), "blue"], ["Paid", inr(orderPaid(db, open)), "green"], ["Units", open.items.reduce((t, i) => t + i.qty, 0), "violet"]]} />
          <Info rows={[["Status", <Badge>{open.status}</Badge>], ["Tracking", open.dispatch?.tracking], ["Courier", open.dispatch?.courier], ["Delivery address", open.address]]} />
          {!["Delivered", "Cancelled"].includes(open.status) && <Field label="Update status">{statusSelect(open)}</Field>}
          <MiniTable head={["Product", "Qty", "Price", "Amount"]} right={[1, 2, 3]} rows={open.items.map((i) => [<NameCell title={i.name} sub={i.serials.join(", ")} />, i.qty, inr(i.price), inr(i.price * i.qty - i.discount)])} />
          <Section title="Status history">
            <ol className="mx-3.5 my-3 border-l-2 border-blue-100 pl-4">{open.history.map((h, i) => <li key={i} className="relative pb-2 text-[13px]"><span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-primary" /><b>{h.status}</b> <span className="text-xs text-muted">{fdate(h.date)} {h.date.slice(11)}</span></li>)}</ol>
          </Section>
        </div>}
      </Drawer>
      {creating && <NewOrder onClose={() => setCreating(false)} />}
      {sale && <DocDrawer make={(t) => invoiceDoc(db, sale, t)} formats={["A4", "80mm"]} onClose={() => setDoc("")} />}
    </>
  );
}

function NewOrder({ onClose }: { onClose: () => void }) {
  const { db, run } = useStore();
  const [customerId, setCustomer] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [address, setAddress] = useState("");
  const [advance, setAdvance] = useState(0);
  const [method, setMethod] = useState("UPI");
  const c = db.customers.find((x) => x.id === customerId);
  const total = calcBill(lines, { inclusive: db.settings.tax.inclusive, interState: !!c && c.state !== db.settings.business.state }).totals.total;
  const save = () => run((x) => createOrder(x, { customerId, items: lines, address, advance, method }), "Order created") && onClose();
  return (
    <Drawer open onClose={onClose} title="New Order" sub={`Order total ${inr(total)}`} size="lg"
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Create order</button></>}>
      <div className="card space-y-3 p-4">
        <Field label="Customer"><Select value={customerId} placeholder="Select customer…" onChange={(v) => { setCustomer(v); const x = db.customers.find((y) => y.id === v); setAddress(x ? `${x.address}${x.address ? ", " : ""}${x.state}` : ""); }} options={db.customers.map((x) => ({ value: x.id, label: `${x.name} · ${x.phone}` }))} /></Field>
        <Field label="Products"><LineEditor lines={lines} onChange={setLines} /></Field>
        <Field label="Delivery address"><textarea className="input" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Advance received (₹)"><input type="number" min={0} className="input" value={advance || ""} onChange={(e) => setAdvance(Math.max(0, +e.target.value))} /></Field>
          <Field label="Advance method"><Select value={method} onChange={setMethod} options={METHODS} /></Field>
        </div>
      </div>
    </Drawer>
  );
}
