import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, CheckCircle2, ChevronLeft, ChevronRight, Download, Inbox, IndianRupee, Layers, Search, X, XCircle } from "lucide-react";
import { useStore } from "../store/store";
import { toCSV } from "../lib/format";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const tone: Record<string, string> = {
  green: "bg-green-50 text-green-700 ring-green-600/20", amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/20", blue: "bg-blue-50 text-blue-700 ring-blue-600/20",
  slate: "bg-slate-100 text-slate-600 ring-slate-500/20", violet: "bg-violet-50 text-violet-700 ring-violet-600/20",
};
const statusTone: Record<string, keyof typeof tone> = {
  Paid: "green", Completed: "green", Delivered: "green", "In Stock": "green", Received: "green", Approved: "green", Active: "green", "Brand New": "green",
  Partial: "amber", "Low Stock": "amber", Pending: "amber", "Partially Received": "amber", "Waiting for Parts": "amber", "Second-Hand": "amber", "In Transit": "amber",
  Unpaid: "red", "Out of Stock": "red", Cancelled: "red", Rejected: "red", Damaged: "red", Removed: "red", Expired: "red",
  Confirmed: "blue", Processing: "blue", Ordered: "blue", Dispatched: "blue", "In Repair": "blue", Diagnosing: "blue", Refurbished: "blue", "Out for Delivery": "blue",
  "Ready for Dispatch": "violet", "Ready for Delivery": "violet", "Quality Check": "violet", "Open Box": "violet",
};
export const Badge = ({ children, color }: { children: string; color?: keyof typeof tone }) => (
  <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset before:h-1.5 before:w-1.5 before:rounded-full before:bg-current before:opacity-80", tone[color || statusTone[children] || "slate"])}>{children}</span>
);

export const PageHeader = ({ title, sub, children, compact }: { title: string; sub?: string; children?: ReactNode; compact?: boolean }) => (
  <div className={cx(compact ? "mb-2" : "mb-2.5", "flex flex-wrap items-center justify-between gap-2")}>
    <div className="flex items-center gap-2.5">
      <span className="h-7 w-1 rounded-full bg-gradient-to-b from-primary to-violet-500" />
      <div>
        <h1 className="text-[17px] font-semibold leading-tight tracking-tight">{title}</h1>
        {sub && <p className="text-[11.5px] leading-tight text-muted">{sub}</p>}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-1.5 [&_.btn]:!h-8 [&_.btn]:!px-3 [&_.btn]:!text-xs">{children}</div>
  </div>
);

export const Field = ({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) => (
  <label className={cx("block", className)}>
    <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
    {children}
    {error ? <span className="mt-0.5 block text-xs text-danger">{error}</span> : hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}
  </label>
);

export const Select = ({ value, onChange, options, placeholder, className }: { value: string; onChange: (v: string) => void; options: (string | { value: string; label: string })[]; placeholder?: string; className?: string }) => (
  <select className={cx("input", className)} value={value} onChange={(e) => onChange(e.target.value)} aria-label={placeholder}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => (typeof o === "string" ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
  </select>
);

/** Right-side slide-over used for every form, detail view and confirmation. */
const stack: symbol[] = [];
export function Drawer({ open, onClose, title, sub, children, footer, size = "md", top, center }: {
  open: boolean; onClose: () => void; title: string; sub?: string; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl"; top?: boolean; center?: boolean;
}) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const me = Symbol();
    stack.push(me);
    const key = (e: KeyboardEvent) => e.key === "Escape" && stack[stack.length - 1] === me && close.current();
    window.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => {
      stack.splice(stack.indexOf(me), 1);
      window.removeEventListener("keydown", key);
      if (!stack.length) document.body.style.overflow = "";
    };
  }, [open]);
  if (!open) return null;
  const w = { sm: "sm:max-w-[400px]", md: "sm:max-w-[500px]", lg: "sm:max-w-[640px]", xl: "sm:max-w-[820px]" }[size];
  return createPortal(
    <div className={cx("fixed inset-0 flex", center ? "items-center justify-center p-3" : "justify-end", top ? "z-[60]" : "z-50")} role="dialog" aria-modal="true" aria-label={title}>
      <div className="fade-in absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className={cx("relative flex w-full flex-col bg-app shadow-drawer", center ? "modal-in max-h-[94vh] rounded-xl border border-slate-200" : "drawer-in h-full", center ? "sm:max-w-[900px]" : w)}>
        <div className={cx("flex items-center gap-2.5 border-b border-slate-200 bg-white px-4 py-2.5", center && "rounded-t-xl")}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-[11px] font-semibold text-primary">{initials(title)}</span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[14.5px] font-semibold leading-tight text-slate-800">{title}</h2>
            {sub && <p className="truncate text-[11.5px] leading-tight text-muted">{sub}</p>}
          </div>
          <button className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-100" onClick={onClose} aria-label="Close"><X size={15} /></button>
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
        {footer && <div className={cx("flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-200 bg-white px-3 py-2 [&_.btn]:!h-8 [&_.btn]:!px-3 [&_.btn]:!text-xs", center && "rounded-b-xl")}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export const initials = (s: string) => {
  // codes such as ORD-0001 read better as their first letters
  if (/^[A-Z]{2,}[-/]/.test(s)) return s.slice(0, 2);
  return s.replace(/[^A-Za-z0-9 ]/g, " ").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "ED";
};

/** Titled white block used to organise drawer content. */
export const Section = ({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) => (
  <section className="card overflow-hidden">
    <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3 py-1.5">
      <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500"><span className="h-2.5 w-0.5 rounded-full bg-primary" />{title}</h3>
      {right}
    </div>
    {children}
  </section>
);

const statTone = { blue: "from-blue-50 to-white border-blue-100 text-blue-700", green: "from-emerald-50 to-white border-emerald-100 text-emerald-700", amber: "from-amber-50 to-white border-amber-100 text-amber-700", red: "from-rose-50 to-white border-rose-100 text-rose-700", violet: "from-violet-50 to-white border-violet-100 text-violet-700", slate: "from-slate-50 to-white border-slate-200 text-slate-800" };
/** Headline figures at the top of a detail drawer. */
export const Stats = ({ items }: { items: [string, ReactNode, (keyof typeof statTone)?][] }) => (
  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-[repeat(auto-fit,minmax(110px,1fr))]">
    {items.map(([label, value, t = "slate"]) => (
      <div key={label} className={cx("rounded-lg border bg-gradient-to-br px-2.5 py-1.5", statTone[t])}>
        <p className="text-[10.5px] text-slate-500">{label}</p>
        <p className="text-[15px] font-semibold tabular-nums leading-tight">{value}</p>
      </div>
    ))}
  </div>
);

export function ConfirmHost() {
  const { confirmState: c, closeConfirm } = useStore();
  return (
    <Drawer open={!!c} onClose={closeConfirm} title={c?.title || ""} size="sm" top
      footer={<>
        <button className="btn-outline" onClick={closeConfirm}>Keep as is</button>
        <button className={c?.danger ? "btn-danger" : "btn-primary"} onClick={() => { c?.onConfirm(); closeConfirm(); }}>{c?.confirmText || "Confirm"}</button>
      </>}>
      <p className="text-[13px] leading-relaxed text-slate-600">{c?.message}</p>
    </Drawer>
  );
}

export function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="pointer-events-none fixed bottom-20 left-4 right-4 z-[80] flex flex-col items-center gap-2 sm:left-auto sm:items-end" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex max-w-sm items-center gap-2 rounded-lg border border-line bg-white px-3 py-2.5 text-[13px] shadow-lg">
          {t.kind === "success" ? <CheckCircle2 size={16} className="shrink-0 text-success" /> : <XCircle size={16} className="shrink-0 text-danger" />}
          {t.msg}
        </div>
      ))}
    </div>
  );
}

export const Empty = ({ title = "Nothing here yet", hint = "Records will appear here once added.", action }: { title?: string; hint?: string; action?: ReactNode }) => (
  <div className="flex flex-col items-center px-4 py-10 text-center">
    <div className="mb-2 rounded-full bg-slate-100 p-2.5 text-muted"><Inbox size={20} /></div>
    <p className="text-[13px] font-medium">{title}</p>
    <p className="mb-3 text-xs text-muted">{hint}</p>
    {action}
  </div>
);

export const Tabs = ({ tabs, value, onChange }: { tabs: string[]; value: string; onChange: (t: string) => void }) => (
  <div className="scroll-thin mb-3 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1 shadow-card">
    {tabs.map((t) => (
      <button key={t} onClick={() => onChange(t)} className={cx("whitespace-nowrap rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition", value === t ? "bg-gradient-to-b from-[#3B76F6] to-[#1D4FD7] text-white shadow-btn" : "text-muted hover:bg-slate-100 hover:text-ink")}>{t}</button>
    ))}
  </div>
);

export const tints = [
  { box: "border-blue-100 from-[#EAF2FF]", icon: "from-blue-500 to-blue-700", hex: "#2563EB" },
  { box: "border-emerald-100 from-[#E7F8EF]", icon: "from-emerald-500 to-emerald-700", hex: "#059669" },
  { box: "border-violet-100 from-[#F1ECFF]", icon: "from-violet-500 to-violet-700", hex: "#7C3AED" },
  { box: "border-amber-100 from-[#FFF4DF]", icon: "from-amber-400 to-orange-600", hex: "#D97706" },
  { box: "border-cyan-100 from-[#E4F7FB]", icon: "from-cyan-500 to-cyan-700", hex: "#0891B2" },
  { box: "border-rose-100 from-[#FFEBEF]", icon: "from-rose-500 to-rose-700", hex: "#E11D48" },
];

export const Tiles = ({ items }: { items: { label: string; value: string; tone?: string; hint?: string }[] }) => (
  <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-flow-col lg:grid-cols-none lg:auto-cols-fr">
    {items.map((t, i) => (
      <div key={t.label} className={cx("flex min-w-0 items-center gap-2.5 rounded-xl border bg-gradient-to-br to-white px-3 py-2.5 shadow-card", tints[i % 6].box)}>
        <span className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow-md", tints[i % 6].icon)}>
          {/₹/.test(t.value) ? <IndianRupee size={16} /> : <Layers size={16} />}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-slate-500" title={t.label}>{t.label}</p>
          <p className={cx("truncate text-[17px] font-bold leading-tight tabular-nums", t.tone)}>{t.value}</p>
          {t.hint && <p className="text-[11px] text-muted">{t.hint}</p>}
        </div>
      </div>
    ))}
  </div>
);

export const Info = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="card grid grid-cols-2 gap-px overflow-hidden bg-slate-100 sm:grid-cols-3">
    {[...rows].sort((a, b) => Number(/address|problem|notes/i.test(a[0])) - Number(/address|problem|notes/i.test(b[0]))).map(([k, v]) => (
      <div key={k} style={{ order: /address|problem|notes/i.test(k) ? 2 : 0 }} className={cx("min-w-0 bg-white px-3 py-1.5", /address|problem|notes/i.test(k) && "col-span-2 sm:col-span-3")}>
        <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{k}</dt>
        <dd className="break-words text-[12.5px] font-medium text-slate-700">{v || "—"}</dd>
      </div>
    ))}
    {/* fill the last row so no grey cell shows */}
    {Array.from({ length: (3 - (rows.filter(([k]) => !/address|problem|notes/i.test(k)).length % 3)) % 3 }, (_, i) => <div key={i} style={{ order: 1 }} className="hidden bg-white sm:block" />)}
  </dl>
);

export const MiniTable = ({ head, rows, right = [] }: { head: string[]; rows: ReactNode[][]; right?: number[] }) => (
  <div className="scroll-thin max-h-72 overflow-auto bg-white">
    <table className="w-full">
      <thead className="thead"><tr>{head.map((h, i) => <th key={i} className={cx("th !py-2", right.includes(i) && "text-right")}>{h}</th>)}</tr></thead>
      <tbody>
        {rows.length ? rows.map((r, i) => (
          <tr key={i} className="row">{r.map((c, j) => <td key={j} className={cx("td", right.includes(j) && "whitespace-nowrap text-right tabular-nums")}>{c}</td>)}</tr>
        )) : <tr><td className="td py-5 text-center text-muted" colSpan={head.length}>No records yet</td></tr>}
      </tbody>
    </table>
  </div>
);

export interface Column<T> { header: string; value: (r: T) => string | number; render?: (r: T) => ReactNode; right?: boolean; hide?: "sm" | "md" | "lg" | "xl" }
export interface Filter<T> { label: string; options: string[]; get: (r: T) => string }
const hideCls = { sm: "hidden sm:table-cell", md: "hidden md:table-cell", lg: "hidden lg:table-cell", xl: "hidden xl:table-cell" };

export function DataTable<T extends { id: string }>({ rows, columns, filters = [], actions, onRowClick, search = "Search…", csv, pageSize = 12, toolbar, dateOf, empty, initialSort }: {
  rows: T[]; columns: Column<T>[]; filters?: Filter<T>[]; actions?: (r: T) => ReactNode; onRowClick?: (r: T) => void;
  search?: string; csv?: string; pageSize?: number; toolbar?: ReactNode; dateOf?: (r: T) => string; empty?: ReactNode; initialSort?: { col: number; dir: 1 | -1 };
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState(initialSort);
  const [page, setPage] = useState(1);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) =>
      (!needle || columns.some((c) => String(c.value(r)).toLowerCase().includes(needle))) &&
      filters.every((f) => !picked[f.label] || f.get(r) === picked[f.label]) &&
      (!dateOf || ((!from || dateOf(r).slice(0, 10) >= from) && (!to || dateOf(r).slice(0, 10) <= to))));
    if (sort) {
      const get = columns[sort.col].value;
      out = [...out].sort((a, b) => {
        const x = get(a), y = get(b);
        return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * sort.dir;
      });
    }
    return out;
  }, [rows, columns, filters, q, picked, sort, from, to, dateOf]);

  const pages = Math.max(Math.ceil(list.length / pageSize), 1);
  const cur = Math.min(page, pages);
  const shown = list.slice((cur - 1) * pageSize, cur * pageSize);
  const reset = () => setPage(1);
  const filtered = q || from || to || Object.values(picked).some(Boolean);

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-gradient-to-b from-white to-slate-50/60 px-2.5 py-2">
        <div className="relative min-w-[160px] flex-1 sm:max-w-xs">
          <Search size={14} className="absolute left-2.5 top-2.5 text-muted" />
          <input className="input !h-8 !pl-8" placeholder={search} value={q} onChange={(e) => { setQ(e.target.value); reset(); }} />
        </div>
        {filters.map((f) => (
          <Select key={f.label} className="!h-8 !w-auto max-w-[180px]" placeholder={f.label} options={f.options} value={picked[f.label] || ""} onChange={(v) => { setPicked({ ...picked, [f.label]: v }); reset(); }} />
        ))}
        {dateOf && <>
          <input type="date" className="input !h-8 !w-[136px]" value={from} onChange={(e) => { setFrom(e.target.value); reset(); }} aria-label="From date" />
          <input type="date" className="input !h-8 !w-[136px]" value={to} onChange={(e) => { setTo(e.target.value); reset(); }} aria-label="To date" />
        </>}
        {filtered && <button className="text-xs font-medium text-primary" onClick={() => { setQ(""); setPicked({}); setFrom(""); setTo(""); reset(); }}>Clear</button>}
        <div className="ml-auto flex items-center gap-2">
          {toolbar}
          {csv && <button className="btn-outline btn-sm !h-8" onClick={() => toCSV(`${csv}.csv`, columns.map((c) => c.header), list.map((r) => columns.map((c) => c.value(r))))}><Download size={13} /> CSV</button>}
        </div>
      </div>
      {!shown.length ? (empty || <Empty title={filtered ? "No matching records" : undefined} hint={filtered ? "Try a different search or filter." : undefined} />) : (
        <div className="scroll-thin max-h-[calc(100vh-215px)] min-h-[140px] overflow-auto">
          <table className="w-full">
            <thead className="thead">
              <tr>
                {columns.map((c, i) => (
                  <th key={c.header} className={cx("th", c.right && "text-right", c.hide && hideCls[c.hide])} aria-sort={sort?.col === i ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                    <button className={cx("inline-flex items-center gap-1 uppercase hover:text-ink", c.right && "flex-row-reverse")} onClick={() => setSort({ col: i, dir: sort?.col === i && sort.dir === 1 ? -1 : 1 })}>
                      {c.header}{sort?.col === i && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                    </button>
                  </th>
                ))}
                {actions && <th className="th text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="row">
                  {columns.map((c, i) => {
                    const cell = c.render ? c.render(r) : c.value(r);
                    return (
                      <td key={c.header} className={cx("td", c.right && "whitespace-nowrap text-right tabular-nums", c.hide && hideCls[c.hide])}>
                        {i === 0 && onRowClick ? <button className="text-left font-semibold text-primary decoration-primary/40 underline-offset-2 hover:underline" onClick={() => onRowClick(r)}>{cell}</button> : cell}
                      </td>
                    );
                  })}
                  {actions && <td className="td"><div className="flex justify-end gap-1">{actions(r)}</div></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-between border-t border-line bg-slate-50/70 px-3 py-2 text-xs font-medium text-muted">
        <span>{list.length ? `${(cur - 1) * pageSize + 1}–${Math.min(cur * pageSize, list.length)} of ${list.length}` : "0 records"}</span>
        <div className="flex items-center gap-1">
          <button className="rounded p-1 hover:bg-slate-100 disabled:opacity-30" disabled={cur <= 1} onClick={() => setPage(cur - 1)} aria-label="Previous page"><ChevronLeft size={15} /></button>
          <span className="rounded-md bg-primary px-2 py-0.5 font-semibold tabular-nums text-white">{cur}</span><span className="tabular-nums">of {pages}</span>
          <button className="rounded p-1 hover:bg-slate-100 disabled:opacity-30" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="Next page"><ChevronRight size={15} /></button>
        </div>
      </div>
    </div>
  );
}

export const IconBtn = ({ icon: Icon, label, onClick, danger }: { icon: typeof X; label: string; onClick: () => void; danger?: boolean }) => (
  <button title={label} aria-label={label} onClick={onClick} className={cx("rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 shadow-[0_1px_2px_rgba(15,23,42,.05)] transition hover:-translate-y-px", danger ? "hover:border-danger hover:bg-danger hover:text-white" : "hover:border-primary hover:bg-primary hover:text-white")}><Icon size={15} /></button>
);
