import { Component, ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Link, Route, Routes, useLocation } from "react-router-dom";
import "./index.css";
import { StoreProvider } from "./store/store";
import { Layout } from "./components/Layout";
import { ConfirmHost, Empty, Toasts } from "./components/ui";
import Dashboard from "./pages/Dashboard";
import Pos from "./pages/Pos";
import Invoices from "./pages/Invoices";
import Orders from "./pages/Orders";
import Returns from "./pages/Returns";
import Products from "./pages/Products";
import { Categories, Serials, Stock } from "./pages/Inventory";
import Purchases, { PurchaseEditor } from "./pages/Purchases";
import Dispatch from "./pages/Dispatch";
import { CustomerLedger, Customers, Suppliers } from "./pages/Parties";
import Repairs from "./pages/Repairs";
import { Expenses, Outstanding, Payments } from "./pages/Accounts";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";

class Boundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    return this.state.error ? (
      <Empty title="Something went wrong on this screen" hint={this.state.error.message}
        action={<div className="flex gap-2"><button className="btn-primary" onClick={() => window.location.reload()}>Reload</button><button className="btn-outline" onClick={() => { localStorage.removeItem("electrodesk:v1"); window.location.reload(); }}>Reset demo data</button></div>} />
    ) : this.props.children;
  }
}

function App() {
  const { pathname } = useLocation();
  return (
    <Layout>
      <Boundary key={pathname}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/pos" element={<Pos />} />
          <Route path="/invoices" element={<Invoices />} />
          {(["all", "pending", "processing", "completed"] as const).map((v) => <Route key={v} path={v === "all" ? "/orders" : `/orders/${v}`} element={<Orders key={v} view={v} />} />)}
          <Route path="/returns" element={<Returns />} />
          <Route path="/products" element={<Products />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/stock" element={<Stock />} />
          <Route path="/serials" element={<Serials />} />
          <Route path="/purchases" element={<Purchases />} />
          <Route path="/purchases/new" element={<PurchaseEditor />} />
          <Route path="/purchases/:id/edit" element={<PurchaseEditor />} />
          <Route path="/suppliers" element={<Suppliers />} />
          <Route path="/dispatch" element={<Dispatch key="p" view="pending" />} />
          <Route path="/dispatch/dispatched" element={<Dispatch key="d" view="dispatched" />} />
          <Route path="/dispatch/history" element={<Dispatch key="h" view="history" />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/ledger" element={<CustomerLedger />} />
          <Route path="/repairs" element={<Repairs view="all" />} />
          <Route path="/repairs/new" element={<Repairs view="all" />} />
          <Route path="/repairs/completed" element={<Repairs key="c" view="completed" />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/outstanding" element={<Outstanding />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Empty title="Page not found" hint="" action={<Link className="btn-primary" to="/">Go to dashboard</Link>} />} />
        </Routes>
      </Boundary>
    </Layout>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <StoreProvider>
        <App />
        <ConfirmHost />
        <Toasts />
      </StoreProvider>
    </HashRouter>
  </StrictMode>,
);
