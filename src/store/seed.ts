import categories from "../data/categories.json";
import suppliers from "../data/suppliers.json";
import customers from "../data/customers.json";
import products from "../data/products.json";
import inventory from "../data/inventory.json";
import sales from "../data/sales.json";
import purchases from "../data/purchases.json";
import orders from "../data/orders.json";
import repairs from "../data/repairs.json";
import payments from "../data/payments.json";
import expenses from "../data/expenses.json";
import settings from "../data/settings.json";
import { addDays, daysBetween, today } from "../lib/format";
import type { DB } from "../lib/types";

/** Demo dates are written relative to `anchorDate`; slide them so the latest demo day is always "today". */
export function buildSeed(): DB {
  const raw = { categories, suppliers, customers, products, units: inventory.units, movements: inventory.movements, warranties: inventory.warranties,
    sales: sales.invoices, returns: sales.returns, purchases, orders, repairs, payments, expenses, settings, activities: [], counters: {} };
  const delta = daysBetween(settings.anchorDate, today());
  const db = JSON.parse(JSON.stringify(raw), (key, v) =>
    key !== "anchorDate" && typeof v === "string" && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v) ? addDays(v, delta) + v.slice(10) : v) as DB;
  db.activities = [
    ...db.sales.slice(-6).map((s) => ({ id: `a-${s.id}`, date: s.date, type: "sale", text: `Invoice ${s.no} generated` })),
    ...db.purchases.slice(-3).map((p) => ({ id: `a-${p.id}`, date: p.date + "T10:00", type: "purchase", text: `Purchase ${p.no} · ${p.status}` })),
    ...db.repairs.slice(-3).map((r) => ({ id: `a-${r.id}`, date: r.date, type: "repair", text: `Repair ${r.no} · ${r.brand} ${r.model}` })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return db;
}

/** Keeps settings and catalogue masters, removes all business records. */
export function emptyDB(): DB {
  const s = buildSeed();
  return { ...s, suppliers: [], products: [], units: [], movements: [], warranties: [], sales: [], returns: [], purchases: [], orders: [],
    repairs: [], payments: [], expenses: [], activities: [], counters: {},
    customers: [{ ...s.customers[0], openingBalance: 0 }] };
}
