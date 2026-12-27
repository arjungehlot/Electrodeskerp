import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2, ClipboardList, Eye, IndianRupee, Pencil, Plus, Receipt, Trash2, UserPlus } from "lucide-react";
import { z } from "zod";
import { useStore } from "../store/store";
import { createRepair, paidFor, repairBalance, updateRepair } from "../lib/logic";
import { addDays, fdate, inr, today } from "../lib/format";
import { repairDoc } from "../lib/docs";
import { METHODS, REPAIR_STATUSES, type Repair } from "../lib/types";
import { Badge, DataTable, Drawer, IconBtn, Info, PageHeader, Select, Tiles, Stats } from "../components/ui";
import { FormDrawer, v } from "../components/FormDrawer";
import { CustomerForm, NameCell, PaymentDrawer, PayTarget, Person } from "../components/shared";
import { DocDrawer } from "../components/DocDrawer";

export default function Repairs({ view }: { view: "all" | "completed" }) {
  const { db, run, confirm } = useStore();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const [openId, setOpen] = useState("");
  const [edit, setEdit] = useState("");
  const [creating, setCreating] = useState(false);
  const [newCustomer, setNewCustomer] = useState(false);
  const [presetCustomer, setPreset] = useState("");
  const [pay, setPay] = useState<PayTarget | null>(null);
  const [doc, setDoc] = useState<{ id: string; kind: "Job Sheet" | "Service Receipt" } | null>(null);
  const isNew = creating || pathname === "/repairs/new";
  const closeNew = () => { setCreating(false); setPreset(""); if (pathname === "/repairs/new") nav("/repairs", { replace: true }); };
  const cust = (r: Repair) => db.customers.find((c) => c.id === r.customerId)?.name || "—";
  const rows = db.repairs.filter((r) => view === "all" || r.status === "Delivered").sort((a, b) => b.date.localeCompare(a.date));
  const open = db.repairs.find((r) => r.id === openId), er = db.repairs.find((r) => r.id === edit), dr = doc && db.repairs.find((r) => r.id === doc.id);
  const setStatus = (r: Repair, status: string) => run((x) => updateRepair(x, r.id, { status }), `${r.no} → ${status}`);
  const receive = (r: Repair) => setPay({ refType: "repair", refId: r.id, title: r.no, due: repairBalance(db, r) });
  const complete = (r: Repair) => confirm({ title: `Complete ${r.no}?`, message: `The device will be marked Delivered. Pending amount: ${inr(repairBalance(db, r))} (it stays in outstanding until collected).`, confirmText: "Complete repair", onConfirm: () => setStatus(r, "Delivered") });
  const statusSelect = (r: Repair) => r.status === "Delivered" ? <Badge>Delivered</Badge> : (
    <span onClick={(e) => e.stopPropagation()}><Select className="!h-7 !w-40 !text-xs" value={r.status} onChange={(s) => (s === "Delivered" ? complete(r) : setStatus(r, s))} options={REPAIR_STATUSES} /></span>
  );
  return (
    <>
      <PageHeader title={view === "all" ? "Repair & Services" : "Completed Repairs"} sub="Job cards, technicians, costs and delivery"><button className="btn-primary" onClick={() => setCreating(true)}><Plus size={15} /> New Repair</button></PageHeader>
      <Tiles items={[{ label: "Open jobs", value: String(db.repairs.filter((r) => r.status !== "Delivered").length) }, { label: "Ready for delivery", value: String(db.repairs.filter((r) => r.status === "Ready for Delivery").length), tone: "text-primary" },
        { label: "Completed revenue", value: inr(db.repairs.filter((r) => r.status === "Delivered").reduce((t, r) => t + (r.finalCost || r.estimate), 0)), tone: "text-success" }, { label: "Pending collection", value: inr(db.repairs.reduce((t, r) => t + Math.max(repairBalance(db, r), 0), 0)), tone: "text-warning" }]} />
      <DataTable rows={rows} csv="repairs" search="Search job, customer, device, IMEI…" dateOf={(r) => r.date} onRowClick={(r) => setOpen(r.id)}
        filters={[{ label: "Status", options: REPAIR_STATUSES, get: (r) => r.status }, { label: "Technician", options: db.settings.technicians, get: (r) => r.technician }]}
        actions={(r) => <>
          <IconBtn icon={Eye} label="View" onClick={() => setOpen(r.id)} />
          <IconBtn icon={Pencil} label="Update technician / cost" onClick={() => setEdit(r.id)} />
          {repairBalance(db, r) > 0.5 && <IconBtn icon={IndianRupee} label="Record payment" onClick={() => receive(r)} />}
          <IconBtn icon={ClipboardList} label="Job sheet" onClick={() => setDoc({ id: r.id, kind: "Job Sheet" })} />
          <IconBtn icon={Receipt} label="Service receipt" onClick={() => setDoc({ id: r.id, kind: "Service Receipt" })} />
        </>}
        columns={[
          { header: "Job", value: (r) => r.no, render: (r) => r.no },
          { header: "Date", value: (r) => r.date, render: (r) => <span className="whitespace-nowrap text-slate-600">{fdate(r.date)}</span> },
          { header: "Customer", value: cust, render: (r) => <Person name={cust(r)} /> },
          { header: "Device", value: (r) => `${r.brand} ${r.model} ${r.serial}`, render: (r) => <NameCell title={`${r.brand} ${r.model}`} sub={r.problem} />, hide: "md" },
          { header: "Technician", value: (r) => r.technician || "—", hide: "lg" },
          { header: "Due date", value: (r) => r.expected, render: (r) => <span className={r.status !== "Delivered" && r.expected < today() ? "font-medium text-danger" : ""}>{fdate(r.expected)}</span>, hide: "xl" },
          { header: "Cost", value: (r) => r.finalCost || r.estimate, render: (r) => inr(r.finalCost || r.estimate), right: true, hide: "sm" },
          { header: "Pending", value: (r) => repairBalance(db, r), render: (r) => (repairBalance(db, r) > 0.5 ? <b className="text-warning">{inr(repairBalance(db, r))}</b> : "—"), right: true, hide: "sm" },
          { header: "Status", value: (r) => r.status, render: statusSelect },
        ]} />
      <Drawer open={!!open} onClose={() => setOpen("")} title={open ? `${open.no} · ${open.brand} ${open.model}` : ""} sub={open && cust(open)} size="lg"
        footer={open && <>
          <button className="btn-outline" onClick={() => setDoc({ id: open.id, kind: "Job Sheet" })}><ClipboardList size={14} /> Job sheet</button>
          <button className="btn-outline" onClick={() => setDoc({ id: open.id, kind: "Service Receipt" })}><Receipt size={14} /> Receipt</button>
          <button className="btn-outline" onClick={() => setEdit(open.id)}><Pencil size={14} /> Update</button>
          {repairBalance(db, open) > 0.5 && <button className="btn-outline" onClick={() => receive(open)}><IndianRupee size={14} /> Payment</button>}
          {open.status !== "Delivered" && <button className="btn-primary" onClick={() => complete(open)}><CheckCircle2 size={14} /> Complete repair</button>}
        </>}>
        {open && <div className="space-y-2.5">
          <Info rows={[["Status", <Badge>{open.status}</Badge>], ["Technician", open.technician], ["Expected", fdate(open.expected)], ["Device type", open.deviceType], ["IMEI / Serial", open.serial], ["Condition", open.condition], ["Accessories", open.accessories], ["Problem", open.problem],
            ]} />
          <Stats items={[["Estimate", inr(open.estimate), "blue"], ["Final cost", open.finalCost ? inr(open.finalCost) : "Not set", "violet"], ["Advance / paid", inr(paidFor(db, "repair", open.id)), "green"], ["Pending", inr(repairBalance(db, open)), repairBalance(db, open) > 0.5 ? "red" : "slate"]]} />
          {open.status !== "Delivered" && <div><p className="mb-1 text-xs font-medium text-slate-600">Update status</p>{statusSelect(open)}</div>}
          <ol className="mx-3.5 my-3 border-l-2 border-blue-100 pl-4">{open.history.map((h, i) => <li key={i} className="relative pb-2 text-[13px]"><span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-primary" /><b>{h.status}</b> <span className="text-xs text-muted">{fdate(h.date)} {h.date.slice(11)}</span></li>)}</ol>
        </div>}
      </Drawer>
      {er && <FormDrawer open size="sm" onClose={() => setEdit("")} title={`Update ${er.no}`} values={er}
        schema={z.object({ technician: v.opt, estimate: v.num, finalCost: v.num, expected: v.req })}
        fields={[{ name: "technician", label: "Assigned technician", type: "select", options: db.settings.technicians, full: true }, { name: "estimate", label: "Estimated cost ₹", type: "number" }, { name: "finalCost", label: "Final cost ₹", type: "number", hint: "0 = not decided" }, { name: "expected", label: "Expected delivery", type: "date", full: true }]}
        onSubmit={(d) => !!run((x) => updateRepair(x, er.id, d), "Repair updated")} />}
      {isNew && <FormDrawer key={presetCustomer} open onClose={closeNew} title="New Repair Request" submitText="Create job"
        values={{ customerId: presetCustomer, deviceType: "Mobile Phone", brand: "", model: "", serial: "", problem: "", condition: "", accessories: "", technician: "", estimate: "", advance: 0, method: "Cash", expected: addDays(today(), 3) }}
        schema={z.object({ customerId: v.req, deviceType: v.req, brand: v.req, model: v.req, serial: v.opt, problem: v.req, condition: v.opt, accessories: v.opt, technician: v.opt, estimate: v.pos, advance: v.num, method: v.req, expected: v.req })}
        fields={[{ name: "customerId", label: "Customer", type: "select", full: true, options: db.customers.map((c) => ({ value: c.id, label: `${c.name} · ${c.phone}` })) },
          { name: "deviceType", label: "Device type", type: "select", options: ["Mobile Phone", "Laptop", "Desktop", "Tablet", "Other"] }, { name: "brand", label: "Brand" }, { name: "model", label: "Model" }, { name: "serial", label: "IMEI / Serial" },
          { name: "problem", label: "Problem description", type: "textarea" }, { name: "condition", label: "Device condition" }, { name: "accessories", label: "Accessories received" },
          { name: "technician", label: "Technician", type: "select", options: db.settings.technicians }, { name: "expected", label: "Expected delivery", type: "date" },
          { name: "estimate", label: "Estimated cost ₹", type: "number" }, { name: "advance", label: "Advance payment ₹", type: "number" }, { name: "method", label: "Advance method", type: "select", options: METHODS }]}
        extra={() => <button type="button" className="btn-outline btn-sm" onClick={() => setNewCustomer(true)}><UserPlus size={13} /> Add new customer</button>}
        onSubmit={({ advance, method, ...d }) => !!run((x) => createRepair(x, d, advance, method), "Repair job created")} />}
      {newCustomer && <CustomerForm open onClose={() => setNewCustomer(false)} onSaved={setPreset} />}
      <PaymentDrawer target={pay} onClose={() => setPay(null)} />
      {doc && dr && <DocDrawer make={() => repairDoc(db, dr, doc.kind)} onClose={() => setDoc(null)} />}
    </>
  );
}
