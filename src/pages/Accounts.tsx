import { useState } from "react";
import { IndianRupee, Pencil, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { useStore } from "../store/store";
import { uid } from "../lib/logic";
import { fdate, inr, today } from "../lib/format";
import { balances, finance } from "../lib/metrics";
import { METHODS, type Payment } from "../lib/types";
import { Badge, DataTable, Drawer, Empty, IconBtn, MiniTable, PageHeader, Tabs, Tiles } from "../components/ui";
import { FormDrawer, v } from "../components/FormDrawer";
import { NameCell, openItems, PaymentDrawer, PayTarget, Person } from "../components/shared";

const usePartyName = () => {
  const { db } = useStore();
  return (p: Payment) => (p.partyType === "customer" ? db.customers.find((c) => c.id === p.partyId)?.name : db.suppliers.find((s) => s.id === p.partyId)?.company) || "—";
};

export function Payments() {
  const { db } = useStore();
  const name = usePartyName();
  const [tab, setTab] = useState("All Payments");
  const [date, setDate] = useState(today());
  const all = finance(db, "0000", "9999");
  const bal = balances(db);
  const rows = db.payments.filter((p) => tab === "All Payments" || (tab === "Refunds" ? p.kind === "refund" : p.partyType === (tab === "Customer Payments" ? "customer" : "supplier"))).sort((a, b) => b.date.localeCompare(a.date));
  const day = db.payments.filter((p) => p.date.startsWith(date) && p.method !== "Exchange Credit");
  const dayExp = db.expenses.filter((e) => e.date === date);
  const byMethod = METHODS.map((m) => {
    const inn = day.filter((p) => p.method === m && p.direction === "in").reduce((t, p) => t + p.amount, 0);
    const out = day.filter((p) => p.method === m && p.direction === "out").reduce((t, p) => t + p.amount, 0) + dayExp.filter((e) => e.method === m).reduce((t, e) => t + e.amount, 0);
    return { m, inn, out };
  });
  return (
    <>
      <PageHeader title="Payment History" sub="Customer receipts, supplier payments and refunds" />
      <Tiles items={[{ label: "Total receivables", value: inr(bal.receivable), tone: "text-warning" }, { label: "Total payables", value: inr(bal.payable), tone: "text-danger" }, { label: "Total collections", value: inr(all.collections), tone: "text-success" },
        { label: "Total expenses", value: inr(all.expenses) }, { label: "Gross profit", value: inr(all.grossProfit) }, { label: "Net profit", value: inr(all.netProfit), tone: all.netProfit >= 0 ? "text-success" : "text-danger" }]} />
      <Tabs tabs={["All Payments", "Customer Payments", "Supplier Payments", "Refunds", "Daily Cash Summary"]} value={tab} onChange={setTab} />
      {tab === "Daily Cash Summary" ? (
        <div className="card max-w-2xl p-3">
          <input type="date" className="input mb-3 !w-44" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Summary date" />
          <MiniTable head={["Method", "Money in", "Money out", "Net"]} right={[1, 2, 3]} rows={[
            ...byMethod.map((x) => [x.m, inr(x.inn), inr(x.out), <b>{inr(x.inn - x.out)}</b>]),
            [<b>Total</b>, <b>{inr(byMethod.reduce((t, x) => t + x.inn, 0))}</b>, <b>{inr(byMethod.reduce((t, x) => t + x.out, 0))}</b>, <b>{inr(byMethod.reduce((t, x) => t + x.inn - x.out, 0))}</b>],
          ]} />
          <p className="mt-2 text-xs text-muted">Money out includes supplier payments, refunds and expenses of the day.</p>
        </div>
      ) : <DataTable rows={rows} csv="payments" search="Search receipt, party, method…" dateOf={(p) => p.date}
        filters={[{ label: "Method", options: [...METHODS, "Exchange Credit"], get: (p) => p.method }, { label: "Flow", options: ["Received", "Paid out"], get: (p) => (p.direction === "in" ? "Received" : "Paid out") }]}
        columns={[
          { header: "Receipt", value: (p) => p.no, render: (p) => p.no },
          { header: "Date", value: (p) => p.date, render: (p) => <span className="whitespace-nowrap text-slate-600">{fdate(p.date)}</span> },
          { header: "Party", value: name, render: (p) => <Person name={name(p)} /> },
          { header: "Against", value: (p) => db.sales.find((s) => s.id === p.refId)?.no || db.purchases.find((s) => s.id === p.refId)?.no || db.repairs.find((s) => s.id === p.refId)?.no || db.orders.find((s) => s.id === p.refId)?.no || "Opening balance", hide: "md" },
          { header: "Method", value: (p) => p.method, hide: "sm" },
          { header: "Note", value: (p) => p.note, hide: "xl" },
          { header: "Type", value: (p) => p.kind, render: (p) => <Badge color={p.kind === "refund" ? "amber" : p.direction === "in" ? "green" : "blue"}>{p.kind === "refund" ? "Refund" : p.direction === "in" ? "Received" : "Paid"}</Badge>, hide: "lg" },
          { header: "Amount", value: (p) => (p.direction === "in" ? p.amount : -p.amount), render: (p) => <b className={p.direction === "in" ? "text-success" : "text-danger"}>{p.direction === "in" ? "+" : "−"}{inr(p.amount)}</b>, right: true },
        ]} />}
    </>
  );
}

export function Outstanding() {
  const { db } = useStore();
  const [tab, setTab] = useState("Receivables");
  const [openId, setOpen] = useState("");
  const [pay, setPay] = useState<PayTarget | null>(null);
  const bal = balances(db);
  const cust = tab === "Receivables";
  const rows = (cust ? bal.customers : bal.suppliers).filter((x) => x.balance > 0.5).map((x) => ({ ...x, name: cust ? x.party.name : (x.party as any).company as string }));
  const items = openId ? openItems(db, cust ? "customer" : "supplier", openId) : [];
  return (
    <>
      <PageHeader title="Outstanding Payments" sub="Collect from customers and clear supplier dues" />
      <Tiles items={[{ label: "Receivable from customers", value: inr(bal.receivable), tone: "text-warning" }, { label: "Payable to suppliers", value: inr(bal.payable), tone: "text-danger" }]} />
      <Tabs tabs={["Receivables", "Payables"]} value={tab} onChange={(t) => { setTab(t); setOpen(""); }} />
      <DataTable rows={rows} csv="outstanding" initialSort={{ col: 2, dir: -1 }} onRowClick={(r) => setOpen(r.id)}
        actions={(r) => <button className="btn-outline btn-sm" onClick={() => setOpen(r.id)}><IndianRupee size={12} /> {cust ? "Collect" : "Pay"}</button>}
        columns={[
          { header: cust ? "Customer" : "Supplier", value: (r) => r.name, render: (r) => <Person name={r.name} /> },
          { header: "Phone", value: (r) => r.party.phone, hide: "sm" },
          { header: "Outstanding", value: (r) => r.balance, render: (r) => <b className="text-danger">{inr(r.balance)}</b>, right: true },
        ]} />
      <Drawer open={!!openId} onClose={() => setOpen("")} title={rows.find((r) => r.id === openId)?.name || "Settled"} sub="Pending bills" size="sm">
        {items.map((i) => (
          <div key={i.refType + i.refId} className="flex items-center justify-between gap-2 border-b border-line py-2">
            <div><p className="text-[13px] font-medium">{i.title}</p><p className="text-xs text-muted">{inr(i.due)} pending</p></div>
            <button className="btn-primary btn-sm" onClick={() => setPay(i)}>{cust ? "Receive" : "Pay"}</button>
          </div>
        ))}
        {!items.length && <Empty title="All settled" hint="No pending bills for this party." />}
      </Drawer>
      <PaymentDrawer target={pay} onClose={() => setPay(null)} />
    </>
  );
}

const EXPENSE_CATS = ["Rent", "Salaries", "Electricity", "Internet & Phone", "Marketing", "Transport", "Maintenance", "Miscellaneous"];
export function Expenses() {
  const { db, run, confirm } = useStore();
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const cur = db.expenses.find((e) => e.id === form?.id);
  const month = today().slice(0, 7);
  return (
    <>
      <PageHeader title="Expenses" sub="Operating costs used for net profit"><button className="btn-primary" onClick={() => setForm({})}><Plus size={15} /> Add Expense</button></PageHeader>
      <Tiles items={[{ label: "This month", value: inr(db.expenses.filter((e) => e.date.startsWith(month)).reduce((t, e) => t + e.amount, 0)) }, { label: "All time", value: inr(db.expenses.reduce((t, e) => t + e.amount, 0)) }, { label: "Entries", value: String(db.expenses.length) }]} />
      <DataTable rows={[...db.expenses].sort((a, b) => b.date.localeCompare(a.date))} csv="expenses" dateOf={(e) => e.date}
        filters={[{ label: "Category", options: EXPENSE_CATS, get: (e) => e.category }]}
        actions={(e) => <>
          <IconBtn icon={Pencil} label="Edit" onClick={() => setForm({ id: e.id })} />
          <IconBtn icon={Trash2} label="Delete" danger onClick={() => confirm({ title: "Delete expense?", message: `${e.category} · ${inr(e.amount)} on ${fdate(e.date)} will be removed.`, danger: true, confirmText: "Delete", onConfirm: () => run((x) => { x.expenses = x.expenses.filter((y) => y.id !== e.id); }, "Expense deleted") })} />
        </>}
        columns={[
          { header: "Date", value: (e) => e.date, render: (e) => fdate(e.date) },
          { header: "Category", value: (e) => e.category, render: (e) => <Badge color="slate">{e.category}</Badge> },
          { header: "Description", value: (e) => e.description, hide: "sm" },
          { header: "Method", value: (e) => e.method, hide: "md" },
          { header: "Amount", value: (e) => e.amount, render: (e) => <b>{inr(e.amount)}</b>, right: true },
        ]} />
      {form && <FormDrawer open size="sm" onClose={() => setForm(null)} title={cur ? "Edit Expense" : "Add Expense"} values={cur || { date: today(), category: "", description: "", amount: "", method: "Cash" }}
        schema={z.object({ date: v.req, category: v.req, description: v.req, amount: v.pos, method: v.req })}
        fields={[{ name: "date", label: "Date", type: "date" }, { name: "category", label: "Category", type: "select", options: EXPENSE_CATS }, { name: "description", label: "Description", full: true }, { name: "amount", label: "Amount ₹", type: "number" }, { name: "method", label: "Paid via", type: "select", options: METHODS }]}
        onSubmit={(d) => !!run((x) => { if (cur) Object.assign(x.expenses.find((e) => e.id === cur.id)!, d); else x.expenses.push({ ...d, id: uid("exp") }); }, "Expense saved")} />}
    </>
  );
}
