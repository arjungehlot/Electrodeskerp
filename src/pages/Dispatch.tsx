import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Eye, FileText, Pencil, Send, Truck } from "lucide-react";
import { z } from "zod";
import { useStore } from "../store/store";
import { createDispatch, updateDispatch } from "../lib/logic";
import { addDays, fdate, inr, today } from "../lib/format";
import { dispatchDoc } from "../lib/docs";
import type { Order } from "../lib/types";
import { Badge, DataTable, Drawer, Empty, IconBtn, Info, MiniTable, PageHeader } from "../components/ui";
import { FormDrawer, v } from "../components/FormDrawer";
import { NameCell, Person } from "../components/shared";
import { DocDrawer } from "../components/DocDrawer";

export default function Dispatch({ view }: { view: "pending" | "dispatched" | "history" }) {
  const { db, run } = useStore();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState("");
  const [edit, setEdit] = useState("");
  const [openId, setOpen] = useState("");
  const [doc, setDoc] = useState<{ id: string; kind: "Delivery Challan" | "Dispatch Slip" } | null>(null);
  useEffect(() => { const o = params.get("order"); if (o) { setForm(o); setParams({}, { replace: true }); } }, [params, setParams]);
  const rows = db.orders.filter((o) => view === "pending" ? o.status === "Ready for Dispatch" : view === "dispatched" ? o.status === "Dispatched" : o.status === "Delivered" && o.dispatch);
  const name = (o: Order) => db.customers.find((c) => c.id === o.customerId)?.name || "—";
  const find = (id: string) => db.orders.find((o) => o.id === id);
  const fo = find(form), eo = find(edit), oo = find(openId), dof = doc && find(doc.id);
  const shipFields = [
    { name: "courier", label: "Courier partner", type: "select" as const, options: db.settings.couriers },
    { name: "tracking", label: "Tracking number" },
  ];
  return (
    <>
      <PageHeader title={{ pending: "Pending Dispatch", dispatched: "Dispatched Orders", history: "Delivery History" }[view]} sub={view === "pending" ? "Orders marked Ready for Dispatch" : "Shipment tracking"} />
      <DataTable rows={rows} csv="dispatch" search="Search order, customer, tracking…" onRowClick={(o) => setOpen(o.id)}
        empty={view === "pending" ? <Empty title="Nothing waiting for dispatch" hint="Mark an order as Ready for Dispatch to see it here." action={<button className="btn-outline" onClick={() => nav("/orders")}>Go to orders</button>} /> : undefined}
        actions={(o) => <>
          <IconBtn icon={Eye} label="Details" onClick={() => setOpen(o.id)} />
          {view === "pending" && <button className="btn-primary btn-sm" onClick={() => setForm(o.id)}><Send size={12} /> Dispatch</button>}
          {view === "dispatched" && <IconBtn icon={Pencil} label="Update status / courier" onClick={() => setEdit(o.id)} />}
          {o.dispatch && <>
            <IconBtn icon={FileText} label="Delivery challan" onClick={() => setDoc({ id: o.id, kind: "Delivery Challan" })} />
            <IconBtn icon={Truck} label="Dispatch slip" onClick={() => setDoc({ id: o.id, kind: "Dispatch Slip" })} />
          </>}
        </>}
        columns={[
          { header: "Order", value: (o) => o.no, render: (o) => o.no },
          { header: "Date", value: (o) => o.date, render: (o) => <span className="whitespace-nowrap text-slate-600">{fdate(o.date)}</span> },
          { header: "Customer", value: name, render: (o) => <Person name={name(o)} /> },
          { header: "Shipping address", value: (o) => o.dispatch?.address || o.address, render: (o) => <span className="line-clamp-1 max-w-[220px] text-muted">{o.dispatch?.address || o.address}</span>, hide: "lg" },
          ...(view === "pending" ? [{ header: "Amount", value: (o: Order) => o.total, render: (o: Order) => inr(o.total), right: true }] : [
            { header: "Courier", value: (o: Order) => o.dispatch!.courier, render: (o: Order) => <NameCell title={o.dispatch!.courier} sub={o.dispatch!.tracking || "No tracking yet"} /> },
            { header: "Dispatched", value: (o: Order) => o.dispatch!.date, render: (o: Order) => fdate(o.dispatch!.date), hide: "md" as const },
            { header: view === "history" ? "Delivered" : "Expected", value: (o: Order) => (view === "history" ? o.dispatch!.deliveredOn : o.dispatch!.expected), render: (o: Order) => fdate(view === "history" ? o.dispatch!.deliveredOn : o.dispatch!.expected), hide: "sm" as const },
          ]),
          { header: "Status", value: (o) => o.dispatch?.status || o.status, render: (o) => <Badge>{o.dispatch?.status || o.status}</Badge> },
        ]} />
      {fo && <FormDrawer open onClose={() => setForm("")} title={`Dispatch ${fo.no}`} sub={fo.saleId ? name(fo) : `${name(fo)} · an invoice will be generated automatically`} submitText="Create dispatch"
        values={{ courier: db.settings.couriers[0], tracking: "", date: today(), expected: addDays(today(), 3), address: fo.address }}
        schema={z.object({ courier: v.req, tracking: v.opt, date: v.req, expected: v.req, address: v.req }).refine((d) => d.expected >= d.date, { path: ["expected"], message: "Cannot be before dispatch date" })}
        fields={[...shipFields, { name: "date", label: "Dispatch date", type: "date" }, { name: "expected", label: "Expected delivery", type: "date" }, { name: "address", label: "Shipping address", type: "textarea" }]}
        onSubmit={(d) => !!run((x) => createDispatch(x, fo.id, d), "Order dispatched")} />}
      {eo?.dispatch && <FormDrawer open onClose={() => setEdit("")} title={`Update shipment · ${eo.no}`} size="sm" values={eo.dispatch}
        schema={z.object({ courier: v.req, tracking: v.opt, expected: v.req, status: v.req })}
        fields={[...shipFields, { name: "expected", label: "Expected delivery", type: "date" }, { name: "status", label: "Delivery status", type: "select", options: ["Dispatched", "In Transit", "Out for Delivery", "Delivered"], hint: "Delivered also completes the order" }]}
        onSubmit={(d) => !!run((x) => updateDispatch(x, eo.id, d), "Shipment updated")} />}
      <Drawer open={!!oo} onClose={() => setOpen("")} title={oo?.no || ""} sub={oo && name(oo)}
        footer={oo?.dispatch && <><button className="btn-outline" onClick={() => setDoc({ id: oo.id, kind: "Delivery Challan" })}>Delivery challan</button><button className="btn-primary" onClick={() => setDoc({ id: oo.id, kind: "Dispatch Slip" })}>Dispatch slip</button></>}>
        {oo && <div className="space-y-2.5">
          <Info rows={[["Order status", <Badge>{oo.status}</Badge>], ["Courier", oo.dispatch?.courier], ["Tracking", oo.dispatch?.tracking], ["Dispatch date", fdate(oo.dispatch?.date)], ["Expected", fdate(oo.dispatch?.expected)], ["Delivered", fdate(oo.dispatch?.deliveredOn)], ["Address", oo.dispatch?.address || oo.address]]} />
          <MiniTable head={["Product", "Qty"]} right={[1]} rows={oo.items.map((i) => [<NameCell title={i.name} sub={i.serials.join(", ")} />, i.qty])} />
        </div>}
      </Drawer>
      {doc && dof?.dispatch && <DocDrawer make={() => dispatchDoc(db, dof, doc.kind)} onClose={() => setDoc(null)} />}
    </>
  );
}
