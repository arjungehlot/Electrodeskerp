import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BookOpen, Eye, IndianRupee, Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "../store/store";
import { ledger, partyBalance, purchasePayable } from "../lib/logic";
import { fdate, inr, toCSV } from "../lib/format";
import { reportDoc } from "../lib/docs";
import { Badge, DataTable, Drawer, IconBtn, Info, MiniTable, PageHeader, Select, Tiles, Section, Stats } from "../components/ui";
import { CustomerForm, NameCell, openItems, PaymentDrawer, PayTarget, SupplierForm, Person } from "../components/shared";
import { DocDrawer } from "../components/DocDrawer";

type Kind = "customer" | "supplier";

export function LedgerTable({ type, id }: { type: Kind; id: string }) {
  const { db } = useStore();
  return <MiniTable head={["Date", "Reference", "Particulars", "Debit", "Credit", "Balance"]} right={[3, 4, 5]}
    rows={ledger(db, type, id).map((r) => [fdate(r.date), r.ref, r.particulars, r.debit ? inr(r.debit) : "—", r.credit ? inr(r.credit) : "—", <b>{inr(r.balance)}</b>])} />;
}

function Parties({ type }: { type: Kind }) {
  const { db, run, confirm } = useStore();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const [pay, setPay] = useState<PayTarget | null>(null);
  const cust = type === "customer";
  const list = (cust ? db.customers : db.suppliers).map((p) => ({
    ...p,
    total: cust ? db.sales.filter((s) => s.customerId === p.id && s.status !== "Cancelled").reduce((t, s) => t + s.total, 0)
      : db.purchases.filter((s) => s.supplierId === p.id).reduce((t, s) => t + purchasePayable(db, s), 0),
    balance: partyBalance(db, type, p.id),
  }));
  const open = list.find((p) => p.id === params.get("open"));
  const title = (p: any) => (cust ? p.name : p.company) as string;
  const pending = open ? openItems(db, type, open.id) : [];

  const remove = (p: any) => confirm({
    title: `Delete ${title(p)}?`, message: `Only ${type}s without any transactions can be deleted.`, danger: true, confirmText: "Delete",
    onConfirm: () => run((x) => {
      const used = x.payments.some((y) => y.partyId === p.id) || (cust ? x.sales.some((y) => y.customerId === p.id) || x.orders.some((y) => y.customerId === p.id) || x.repairs.some((y) => y.customerId === p.id)
        : x.purchases.some((y) => y.supplierId === p.id) || x.products.some((y) => y.supplierId === p.id));
      if (used) throw new Error(`This ${type} has records and cannot be deleted`);
      if (cust && p.name === "Walk-in Customer") throw new Error("The walk-in customer is required for counter sales");
      if (cust) x.customers = x.customers.filter((y) => y.id !== p.id); else x.suppliers = x.suppliers.filter((y) => y.id !== p.id);
      setParams({});
    }, "Deleted"),
  });

  return (
    <>
      <PageHeader title={cust ? "Customers" : "Suppliers"} sub={cust ? "Profiles, history and outstanding" : "Distributors, wholesalers and individual sellers"}>
        <button className="btn-primary" onClick={() => setForm({})}><Plus size={15} /> Add {cust ? "Customer" : "Supplier"}</button>
      </PageHeader>
      <Tiles items={[{ label: cust ? "Customers" : "Suppliers", value: String(list.length) }, { label: cust ? "Total sales" : "Total purchases", value: inr(list.reduce((t, p) => t + p.total, 0)) },
        { label: cust ? "To receive" : "To pay", value: inr(list.reduce((t, p) => t + Math.max(p.balance, 0), 0)), tone: "text-danger" }, { label: "Advances", value: inr(list.reduce((t, p) => t - Math.min(p.balance, 0), 0)) }]} />
      <DataTable rows={list} csv={`${type}s`} search="Search name, phone, GSTIN…" onRowClick={(p) => setParams({ open: p.id })}
        filters={[...(cust ? [{ label: "Type", options: ["Retail", "Wholesale", "Business"], get: (p: any) => p.type as string }] : []), { label: "Balance", options: ["Pending", "Clear"], get: (p: any) => (p.balance > 0.5 ? "Pending" : "Clear") }]}
        actions={(p) => <>
          <IconBtn icon={Eye} label="Profile" onClick={() => setParams({ open: p.id })} />
          <IconBtn icon={Pencil} label="Edit" onClick={() => setForm({ id: p.id })} />
          <IconBtn icon={Trash2} label="Delete" danger onClick={() => remove(p)} />
        </>}
        columns={[
          { header: cust ? "Customer" : "Company", value: (p: any) => `${title(p)} ${p.name}`, render: (p: any) => <Person name={title(p)} sub={cust ? p.type : p.name} /> },
          { header: "Phone", value: (p: any) => p.phone, hide: "sm" },
          { header: "Email", value: (p: any) => p.email || "—", hide: "xl" },
          { header: "State", value: (p: any) => p.state, hide: "lg" },
          { header: "GSTIN", value: (p: any) => p.gstin || "—", hide: "xl" },
          { header: cust ? "Total purchases" : "Total supplied", value: (p: any) => p.total, render: (p: any) => inr(p.total), right: true, hide: "md" },
          { header: "Pending", value: (p: any) => p.balance, render: (p: any) => p.balance > 0.5 ? <b className="text-danger">{inr(p.balance)}</b> : p.balance < -0.5 ? <span className="text-success">{inr(-p.balance)} adv</span> : "—", right: true },
        ]} />
      <Drawer open={!!open} onClose={() => setParams({})} title={open ? title(open) : ""} sub={open && `${open.phone} · ${open.state}`} size="xl"
        footer={open && <><button className="btn-outline" onClick={() => setForm({ id: open.id })}><Pencil size={14} /> Edit</button>
          {pending[0] && <button className="btn-primary" onClick={() => setPay(pending[0])}><IndianRupee size={14} /> {cust ? "Receive payment" : "Make payment"}</button>}</>}>
        {open && <div className="space-y-2.5">
          <Stats items={[[open.balance < 0 ? "Advance" : "Outstanding", inr(Math.abs(open.balance)), open.balance > 0.5 ? "red" : "green"], [cust ? "Total purchases" : "Total supplied", inr(open.total), "blue"], ["Bills", cust ? db.sales.filter((s) => s.customerId === open.id).length : db.purchases.filter((s) => s.supplierId === open.id).length, "violet"]]} />
          <Info rows={[["Phone", open.phone], ["State", open.state], ["Email", open.email], ["GSTIN", open.gstin], ["Address", open.address], ...(cust ? [] : [["Contact person", (open as any).contact] as [string, string]])]} />
          {!!pending.length && <Section title="Pending bills">
            <MiniTable head={["Reference", "Pending", ""]} right={[1, 2]} rows={pending.map((x) => [x.title, inr(x.due), <button className="btn-outline btn-sm" onClick={() => setPay(x)}>{cust ? "Receive" : "Pay"}</button>])} />
          </Section>}
          <Section title={cust ? "Sales history" : "Purchase history"}>
            {cust ? <MiniTable head={["Invoice", "Date", "Items", "Total"]} right={[3]} rows={db.sales.filter((s) => s.customerId === open.id).reverse().map((s) => [s.no, fdate(s.date), s.items.map((i) => i.name).join(", "), s.status === "Cancelled" ? <Badge>Cancelled</Badge> : inr(s.total)])} />
              : <MiniTable head={["PO", "Date", "Status", "Total"]} right={[3]} rows={db.purchases.filter((s) => s.supplierId === open.id).map((s) => [s.no, fdate(s.date), <Badge>{s.status}</Badge>, inr(s.total)])} />}
          </Section>
          <Section title="Payment history">
            <MiniTable head={["Date", "Receipt", "Method", "Amount"]} right={[3]} rows={db.payments.filter((p) => p.partyId === open.id).map((p) => [fdate(p.date), p.no, `${p.method}${p.kind === "refund" ? " (refund)" : ""}`, inr(p.amount)])} />
          </Section>
          <Section title={cust ? "Customer ledger" : "Supplier ledger"}><LedgerTable type={type} id={open.id} /></Section>
        </div>}
      </Drawer>
      {form && (cust ? <CustomerForm open id={form.id} onClose={() => setForm(null)} /> : <SupplierForm open id={form.id} onClose={() => setForm(null)} />)}
      <PaymentDrawer target={pay} onClose={() => setPay(null)} />
    </>
  );
}
export const Customers = () => <Parties type="customer" />;
export const Suppliers = () => <Parties type="supplier" />;

export function CustomerLedger() {
  const { db } = useStore();
  const nav = useNavigate();
  const [id, setId] = useState(db.customers[1]?.id || db.customers[0]?.id || "");
  const [pay, setPay] = useState<PayTarget | null>(null);
  const [print, setPrint] = useState(false);
  const c = db.customers.find((x) => x.id === id);
  const rows = c ? ledger(db, "customer", id) : [];
  const pending = c ? openItems(db, "customer", id) : [];
  const bal = rows.length ? rows[rows.length - 1].balance : 0;
  const head = ["Date", "Reference", "Particulars", "Debit", "Credit", "Balance"];
  const data = rows.map((r) => [fdate(r.date), r.ref, r.particulars, r.debit.toFixed(2), r.credit.toFixed(2), r.balance.toFixed(2)]);
  return (
    <>
      <PageHeader title="Customer Ledger" sub="Running account of every bill, payment and return">
        <Select className="!w-64" value={id} onChange={setId} options={db.customers.map((x) => ({ value: x.id, label: x.name }))} />
        <button className="btn-outline" onClick={() => toCSV(`ledger-${c?.name}.csv`, head, data)}>CSV</button>
        <button className="btn-outline" onClick={() => setPrint(true)}><BookOpen size={14} /> Statement</button>
        <button className="btn-outline" onClick={() => nav(`/customers?open=${id}`)}>Profile</button>
        {pending[0] && <button className="btn-primary" onClick={() => setPay(pending[0])}><IndianRupee size={14} /> Receive payment</button>}
      </PageHeader>
      <Tiles items={[{ label: "Total debit", value: inr(rows.reduce((t, r) => t + r.debit, 0)) }, { label: "Total credit", value: inr(rows.reduce((t, r) => t + r.credit, 0)) },
        { label: bal < 0 ? "Advance with us" : "Closing balance", value: inr(Math.abs(bal)), tone: bal > 0.5 ? "text-danger" : "text-success" }]} />
      {c && <div className="card overflow-hidden"><LedgerTable type="customer" id={id} /></div>}
      <PaymentDrawer target={pay} onClose={() => setPay(null)} />
      {print && c && <DocDrawer make={() => reportDoc(db, "Customer Statement", c.name, head, data, [3, 4, 5], [["Closing balance", inr(bal, 2)]])} onClose={() => setPrint(false)} />}
    </>
  );
}
