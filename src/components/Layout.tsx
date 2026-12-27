import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BarChart3, Bell, Boxes, ChevronDown, LayoutDashboard, Menu, PanelLeft, ReceiptText, Search, Settings, ShoppingBag, ShoppingCart, Truck, Users, Wallet, Wrench, Zap, Plus, Sun, Moon, CalendarDays, FileText, ListOrdered, Clock, Loader, CheckCircle2, Undo2, Package, Tags, Warehouse, ScanBarcode, ClipboardList, PlusCircle, Factory, PackageOpen, Send, History, BookOpen, CreditCard, AlertCircle, Banknote } from "lucide-react";
import { cx, Drawer, Empty } from "./ui";
import { useStore } from "../store/store";
import { stockMap, stockState } from "../lib/logic";
import { fdate, today } from "../lib/format";

type NavItem = { label: string; icon: typeof Zap; group: string; to?: string; items?: string[][] };
const SUB: Record<string, typeof Zap> = {
  "/pos": ReceiptText, "/invoices": FileText, "/orders": ListOrdered, "/orders/pending": Clock, "/orders/processing": Loader, "/orders/completed": CheckCircle2, "/returns": Undo2,
  "/products": Package, "/categories": Tags, "/stock": Warehouse, "/serials": ScanBarcode, "/purchases": ClipboardList, "/purchases/new": PlusCircle, "/suppliers": Factory,
  "/dispatch": PackageOpen, "/dispatch/dispatched": Send, "/dispatch/history": History, "/customers": Users, "/ledger": BookOpen,
  "/repairs": Wrench, "/repairs/new": PlusCircle, "/repairs/completed": CheckCircle2, "/payments": CreditCard, "/outstanding": AlertCircle, "/expenses": Banknote,
};
const NAV: NavItem[] = [
  { group: "Overview", label: "Dashboard", icon: LayoutDashboard, to: "/" },
  { group: "Sales", label: "POS & Billing", icon: ReceiptText, items: [["New Billing", "/pos"], ["All Invoices", "/invoices"]] },
  { group: "Sales", label: "Sales & Orders", icon: ShoppingBag, items: [["All Orders", "/orders"], ["Pending Orders", "/orders/pending"], ["Processing Orders", "/orders/processing"], ["Completed Orders", "/orders/completed"], ["Sales Returns", "/returns"]] },
  { group: "Operations", label: "Inventory", icon: Boxes, items: [["All Products", "/products"], ["Categories", "/categories"], ["Stock Management", "/stock"], ["IMEI / Serial Tracking", "/serials"]] },
  { group: "Operations", label: "Purchases", icon: ShoppingCart, items: [["All Purchases", "/purchases"], ["New Purchase", "/purchases/new"], ["Suppliers", "/suppliers"]] },
  { group: "Operations", label: "Dispatch", icon: Truck, items: [["Pending Dispatch", "/dispatch"], ["Dispatched Orders", "/dispatch/dispatched"], ["Delivery History", "/dispatch/history"]] },
  { group: "Operations", label: "Customers", icon: Users, items: [["All Customers", "/customers"], ["Customer Ledger", "/ledger"]] },
  { group: "Operations", label: "Repair & Services", icon: Wrench, items: [["All Repairs", "/repairs"], ["New Repair", "/repairs/new"], ["Completed Repairs", "/repairs/completed"]] },
  { group: "Finance", label: "Accounts & Payments", icon: Wallet, items: [["Payment History", "/payments"], ["Outstanding Payments", "/outstanding"], ["Expenses", "/expenses"]] },
  { group: "Finance", label: "Reports & Analytics", icon: BarChart3, to: "/reports" },
  { group: "System", label: "Settings", icon: Settings, to: "/settings" },
];
const where = (pathname: string) => {
  for (const n of NAV) {
    if (n.to === pathname) return [n.group, n.label];
    const hit = n.items?.find(([, to]) => to === pathname);
    if (hit) return [n.label, hit[0]];
  }
  return ["Purchases", "Edit Purchase"];
};

const HUE: Record<string, [string, string]> = {
  Dashboard: ["bg-blue-100", "text-blue-600"], "POS & Billing": ["bg-indigo-100", "text-indigo-600"], "Sales & Orders": ["bg-violet-100", "text-violet-600"],
  Inventory: ["bg-emerald-100", "text-emerald-600"], Purchases: ["bg-amber-100", "text-amber-600"], Dispatch: ["bg-sky-100", "text-sky-600"],
  Customers: ["bg-pink-100", "text-pink-600"], "Repair & Services": ["bg-orange-100", "text-orange-600"], "Accounts & Payments": ["bg-teal-100", "text-teal-600"],
  "Reports & Analytics": ["bg-fuchsia-100", "text-fuchsia-600"], Settings: ["bg-slate-200", "text-slate-600"],
};

function Sidebar({ mini, dark, onTheme, onNavigate, expand }: { mini: boolean; dark: boolean; onTheme: () => void; onNavigate: () => void; expand: () => void }) {
  const { pathname } = useLocation();
  const { db } = useStore();
  const active = NAV.find((n) => n.items?.some(([, to]) => to === pathname))?.label;
  const [open, setOpen] = useState<string | undefined>(active);
  useEffect(() => { if (active) setOpen(active); }, [active]);
  const badges: Record<string, number> = {
    "Sales & Orders": db.orders.filter((o) => o.status === "Pending").length,
    Dispatch: db.orders.filter((o) => o.status === "Ready for Dispatch").length,
    "Repair & Services": db.repairs.filter((r) => r.status !== "Delivered").length,
  };
  const idle = dark ? "text-slate-300 hover:bg-white/[.07] hover:text-white" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900";
  const on = dark ? "bg-white/10 text-white" : "bg-blue-50 text-primary";
  let group = "";
  return (
    <div className={cx("flex h-full flex-col", dark ? "bg-gradient-to-b from-[#0C1433] to-[#111C48]" : "border-r border-slate-200 bg-white")}>
      <Link to="/" onClick={onNavigate} className={cx("flex h-12 shrink-0 items-center gap-2.5 border-b px-3", dark ? "border-white/10" : "border-slate-200", mini && "justify-center px-0")}>
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#3B82F6] to-[#6D43E8] text-white shadow-md shadow-blue-500/25"><Zap size={16} fill="currentColor" /></span>
        {!mini && <span className="leading-tight"><b className={cx("block text-[15px] font-semibold tracking-tight", dark ? "text-white" : "text-slate-800")}>Electro<span className={dark ? "text-sky-300" : "text-primary"}>Desk</span></b><span className={cx("text-[9.5px] font-medium uppercase tracking-[.12em]", dark ? "text-slate-400" : "text-slate-400")}>Retail ERP & POS</span></span>}
      </Link>
      <nav className="scroll-thin flex-1 overflow-y-auto px-2.5 pb-2 pt-1">
        {NAV.map((n) => {
          const head = n.group !== group ? (group = n.group) : null;
          const isActive = n.to === pathname || active === n.label;
          const badge = badges[n.label];
          const [hb, ht] = HUE[n.label] || HUE.Settings;
          const inner = <>
            {isActive && !mini && <span className="absolute -left-2.5 top-1.5 h-[calc(100%-12px)] w-[3px] rounded-r-full bg-primary" />}
            <span className={cx("flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg transition", dark ? "bg-white/10 text-sky-300" : cx(hb, ht))}><n.icon size={15} strokeWidth={2} /></span>
            {!mini && <span className="flex-1 truncate text-left">{n.label}</span>}
            {!mini && !!badge && <span className={cx("rounded-full px-1.5 text-[10px] font-medium", dark ? "bg-amber-400/20 text-amber-300" : "bg-amber-100 text-amber-700")}>{badge}</span>}
          </>;
          const row = cx("group relative flex w-full items-center gap-2.5 rounded-lg px-1.5 py-[3px] text-[13px] font-medium transition", mini && "justify-center", isActive ? on : idle);
          return (
            <div key={n.label} className="mt-px">
              {head && (mini ? <div className={cx("mx-2 my-2 border-t", dark ? "border-white/10" : "border-slate-200")} /> : <p className={cx("px-2 pb-0.5 pt-2.5 text-[10px] font-semibold uppercase tracking-[.14em] first:pt-1.5", "text-slate-400")}>{head}</p>)}
              {n.to ? (
                <Link to={n.to} title={n.label} onClick={onNavigate} className={row}>{inner}</Link>
              ) : (
                <button title={n.label} aria-expanded={open === n.label} onClick={() => { if (mini) { expand(); setOpen(n.label); } else setOpen(open === n.label ? undefined : n.label); }} className={row}>
                  {inner}{!mini && <ChevronDown size={13} className={cx("text-slate-400 transition-transform", open !== n.label && "-rotate-90")} />}
                </button>
              )}
              {!mini && n.items && open === n.label && (
                <div className={cx("my-1 ml-[22px] space-y-px border-l pl-2", dark ? "border-white/10" : "border-slate-200")}>
                  {n.items.map(([label, to]) => {
                    const sel = pathname === to;
                    const SI = SUB[to] || Zap;
                    return (
                      <Link key={to} to={to} onClick={onNavigate} className={cx("flex items-center gap-2 rounded-md px-2 py-1 text-[12.5px] transition",
                        sel ? (dark ? "bg-white/10 font-medium text-white" : "bg-blue-50 font-medium text-primary") : dark ? "text-slate-400 hover:text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800")}>
                        <SI size={13} className={cx("shrink-0", sel ? (dark ? "text-sky-300" : "text-primary") : ht, !sel && "opacity-70")} />{label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      <div className={cx("border-t p-2", dark ? "border-white/10" : "border-slate-200")}>
        <div className={cx("flex items-center gap-2 rounded-xl border p-1.5", dark ? "border-white/10 bg-white/[.06]" : "border-slate-200 bg-slate-50", mini && "flex-col justify-center p-1")}>
          <Link to="/settings" onClick={onNavigate} title="Store settings" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-[11px] font-semibold text-white">SO</Link>
          {!mini && <span className="min-w-0 flex-1 leading-tight"><b className={cx("block truncate text-[12.5px] font-medium", dark ? "text-white" : "text-slate-700")}>Store Owner</b><span className={cx("block truncate text-[10.5px]", dark ? "text-slate-400" : "text-slate-400")}>{db.settings.business.name}</span></span>}
          <button onClick={onTheme} title={dark ? "Use light sidebar" : "Use dark sidebar"} aria-label="Change sidebar colour" className={cx("rounded-md p-1.5", dark ? "text-slate-300 hover:bg-white/10" : "text-slate-400 hover:bg-slate-200")}>{dark ? <Sun size={14} /> : <Moon size={14} />}</button>
        </div>
      </div>
    </div>
  );
}

function GlobalSearch() {
  const { db } = useStore();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); box.current?.focus(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const results = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (n.length < 2) return [];
    const has = (...s: string[]) => s.some((x) => x.toLowerCase().includes(n));
    return [
      ...db.products.filter((p) => has(p.name, p.sku)).slice(0, 5).map((p) => ({ label: p.name, type: "Product", to: `/products?open=${p.id}` })),
      ...db.customers.filter((c) => has(c.name, c.phone)).slice(0, 4).map((c) => ({ label: `${c.name} · ${c.phone}`, type: "Customer", to: `/customers?open=${c.id}` })),
      ...db.sales.filter((s) => has(s.no)).slice(-4).map((s) => ({ label: s.no, type: "Invoice", to: `/invoices?open=${s.id}` })),
      ...db.units.filter((u) => has(u.serial)).slice(0, 4).map((u) => ({ label: u.serial, type: "IMEI / Serial", to: `/serials?open=${u.id}` })),
    ];
  }, [q, db]);
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-md">
      <Search size={14} className="absolute left-2.5 top-2 text-muted" />
      <kbd className="pointer-events-none absolute right-2 top-1.5 hidden rounded-md border border-slate-200 bg-white px-1.5 text-[10px] font-semibold text-slate-400 lg:block">Ctrl K</kbd>
      <input ref={box} className="input !h-8 !rounded-lg !border-transparent !bg-slate-100 !pl-8 focus:!bg-white focus:!border-primary" placeholder="Search product, customer, invoice, IMEI…" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => setTimeout(() => setQ(""), 200)} />
      {q.trim().length > 1 && (
        <div className="absolute inset-x-0 top-10 z-30 max-h-80 overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-lg">
          {results.map((r) => (
            <button key={r.to} className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-slate-50" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(""); nav(r.to); }}>
              <span className="truncate">{r.label}</span><span className="shrink-0 text-[11px] text-muted">{r.type}</span>
            </button>
          ))}
          {!results.length && <p className="px-3 py-2 text-xs text-muted">No matches found</p>}
        </div>
      )}
    </div>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [mini, setMini] = useState(() => window.innerWidth < 1200);
  const [mobile, setMobile] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const [dark, setDark] = useState(() => { try { return localStorage.getItem("electrodesk:sidebar2") === "dark"; } catch { return false; } });
  const theme = () => { setDark(!dark); try { localStorage.setItem("electrodesk:sidebar2", dark ? "light" : "dark"); } catch { /* not essential */ } };
  const { pathname } = useLocation();
  const { db } = useStore();
  const [section, page] = where(pathname);
  useEffect(() => { window.scrollTo(0, 0); setMobile(false); }, [pathname]);
  const low = useMemo(() => {
    const m = stockMap(db);
    return db.products.filter((p) => p.status === "Active" && (m.get(p.id) || 0) <= p.minStock).map((p) => ({ p, q: m.get(p.id) || 0 })).sort((a, b) => a.q - b.q);
  }, [db]);
  return (
    <div className="min-h-screen">
      <aside className={cx("fixed inset-y-0 left-0 z-30 hidden md:block", mini ? "w-14" : "w-60")}><Sidebar mini={mini} dark={dark} onTheme={theme} onNavigate={() => {}} expand={() => setMini(false)} /></aside>
      {mobile && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="fade-in absolute inset-0 bg-navy/45" onClick={() => setMobile(false)} />
          <aside className="relative h-full w-64 shadow-xl"><Sidebar mini={false} dark={dark} onTheme={theme} onNavigate={() => setMobile(false)} expand={() => {}} /></aside>
        </div>
      )}
      <div className={cx("transition-[padding]", mini ? "md:pl-14" : "md:pl-60")}>
        <header className="sticky top-0 z-20 flex h-12 items-center gap-2.5 border-b border-line bg-white/90 px-3 backdrop-blur sm:px-4">
          <button className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:border-primary/40 hover:text-primary md:hidden" onClick={() => setMobile(true)} aria-label="Open menu"><Menu size={18} /></button>
          <button className="hidden rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:border-primary/40 hover:text-primary md:block" onClick={() => setMini(!mini)} aria-label="Toggle sidebar"><PanelLeft size={17} /></button>
          <div className="hidden w-44 min-w-0 shrink-0 leading-tight xl:block">
            <p className="truncate text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">{section}</p>
            <p className="truncate text-[13.5px] font-bold">{page}</p>
          </div>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11.5px] font-semibold text-slate-600 lg:flex"><CalendarDays size={14} className="text-primary" />{fdate(today())}</div>
            <span className="hidden items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 ring-1 ring-inset ring-amber-600/20 lg:flex"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Demo data</span>
            <button className="relative rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:border-primary/40 hover:text-primary" onClick={() => setAlerts(true)} aria-label="Stock alerts">
              <Bell size={16} />{!!low.length && <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white ring-2 ring-white">{low.length}</span>}
            </button>
            <Link to="/pos" className="btn-primary !h-8 !rounded-lg !px-3 !text-xs" aria-label="New bill"><Plus size={15} strokeWidth={2.6} /><span className="hidden sm:inline">New Bill</span></Link>
          </div>
        </header>
        <main className="mx-auto max-w-[1760px] p-2.5">{children}</main>
      </div>
      <Drawer open={alerts} onClose={() => setAlerts(false)} title="Stock alerts" sub={`${low.length} products at or below minimum`} size="sm">
        {low.map(({ p, q }) => (
          <Link key={p.id} to={`/products?open=${p.id}`} onClick={() => setAlerts(false)} className="card mb-2 flex items-center justify-between gap-2 px-3 py-2 hover:border-primary/40 hover:text-primary">
            <span className="text-[13px] font-medium">{p.name}</span>
            <span className={cx("shrink-0 text-xs font-semibold", q ? "text-warning" : "text-danger")}>{stockState(p, q)} · {q}</span>
          </Link>
        ))}
        {!low.length && <Empty title="All stocked up" hint="No products are running low." />}
      </Drawer>
    </div>
  );
}
