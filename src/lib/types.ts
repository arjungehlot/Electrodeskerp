export type Condition = "Brand New" | "Refurbished" | "Second-Hand" | "Open Box";
export const CONDITIONS: Condition[] = ["Brand New", "Refurbished", "Second-Hand", "Open Box"];
export const METHODS = ["Cash", "UPI", "Bank Transfer", "Debit/Credit Card", "Cheque"];
export const ORDER_STATUSES = ["Pending", "Confirmed", "Processing", "Ready for Dispatch", "Dispatched", "Delivered", "Cancelled"];
export const REPAIR_STATUSES = ["Received", "Diagnosing", "Waiting for Parts", "In Repair", "Quality Check", "Ready for Delivery", "Delivered"];
export const STATES = ["Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh","Delhi","Goa","Gujarat","Haryana","Himachal Pradesh","Jharkhand","Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal","Jammu and Kashmir","Ladakh","Chandigarh","Puducherry"];

export interface Category { id: string; name: string; hsn: string; gstRate: number; tracked: boolean }
export interface Product {
  id: string; name: string; brand: string; model: string; sku: string; categoryId: string; condition: Condition;
  image: string; description: string; purchasePrice: number; sellingPrice: number; mrp: number; hsn: string; gstRate: number;
  qty: number; minStock: number; supplierId: string; warrantyMonths: number; status: string;
  specs: Record<string, string>; createdAt: string; demo?: boolean;
}
export interface Unit {
  id: string; productId: string; serial: string; status: "In Stock" | "Sold" | "Damaged" | "Removed";
  batteryHealth: number | null; physicalCondition: string; color: string; notes: string; cost: number; addedOn: string;
  saleId?: string; purchaseId?: string;
}
export interface Movement { id: string; date: string; productId: string; type: string; qty: number; ref: string; note: string }
export interface Warranty { id: string; serial: string; productName: string; customerId: string; start: string; months: number }
export interface Customer { id: string; name: string; phone: string; email: string; address: string; state: string; gstin: string; type: string; openingBalance: number; createdAt: string; demo?: boolean }
export interface Supplier { id: string; name: string; company: string; contact: string; phone: string; email: string; gstin: string; address: string; state: string; openingBalance: number; createdAt: string; demo?: boolean }
export interface Line { productId: string; name: string; hsn: string; qty: number; price: number; discount: number; gstRate: number; cost: number; serials: string[] }
export interface Totals { taxable: number; cgst: number; sgst: number; igst: number; roundOff: number; total: number }
export interface Sale extends Totals {
  id: string; no: string; date: string; customerId: string; items: Line[]; billDiscount: number; inclusive: boolean; interState: boolean;
  placeOfSupply: string; status: "Completed" | "Cancelled"; orderId?: string; notes: string; demo?: boolean;
}
export interface ReturnItem { productId: string; name: string; qty: number; amount: number; taxable: number; cost: number; serials: string[] }
export interface Return {
  id: string; no: string; date: string; type: "sale" | "purchase"; refId: string; refNo: string; partyId: string; items: ReturnItem[];
  amount: number; reason: string; resolution: "Refund" | "Replacement" | "Exchange"; restock: "Resalable" | "Damaged";
  refundMethod: string; exchangeProductId?: string; status: "Pending" | "Approved" | "Rejected"; refunded: number;
}
export interface PurchaseItem { productId: string; name: string; qty: number; received: number; rate: number; discount: number; gstRate: number }
export interface Purchase {
  id: string; no: string; date: string; supplierId: string; supplierInvoice: string;
  status: "Draft" | "Ordered" | "Partially Received" | "Received" | "Completed" | "Cancelled";
  items: PurchaseItem[]; transport: number; other: number; discount: number; taxable: number; gst: number; total: number; notes: string; demo?: boolean;
}
export interface Dispatch { courier: string; tracking: string; date: string; expected: string; address: string; status: string; deliveredOn: string }
export interface Order {
  id: string; no: string; date: string; customerId: string; items: Line[]; total: number; status: string; address: string;
  history: { status: string; date: string }[]; saleId?: string; dispatch?: Dispatch; demo?: boolean;
}
export interface Repair {
  id: string; no: string; date: string; customerId: string; deviceType: string; brand: string; model: string; serial: string;
  problem: string; condition: string; accessories: string; technician: string; estimate: number; finalCost: number;
  status: string; expected: string; completedAt: string; history: { status: string; date: string }[]; demo?: boolean;
}
export interface Payment {
  id: string; no: string; date: string; direction: "in" | "out"; partyType: "customer" | "supplier"; partyId: string;
  refType: "sale" | "purchase" | "repair" | "order" | "opening"; refId: string; method: string; amount: number; note: string;
  kind: "payment" | "refund"; demo?: boolean;
}
export interface Expense { id: string; date: string; category: string; description: string; amount: number; method: string }
export interface Settings {
  anchorDate: string;
  business: { name: string; logo: string; address: string; phone: string; email: string; gstin: string; state: string };
  tax: { rates: number[]; defaultRate: number; inclusive: boolean; hsnCodes: string[] };
  invoice: { prefix: string; format: string; terms: string; signature: string; footer: string; paper: string };
  inventory: { lowStock: number; brands: string[]; warranty: Record<string, number> };
  technicians: string[]; couriers: string[];
}
export interface Activity { id: string; date: string; text: string; type: string }
export interface DB {
  categories: Category[]; suppliers: Supplier[]; customers: Customer[]; products: Product[];
  units: Unit[]; movements: Movement[]; warranties: Warranty[]; sales: Sale[]; returns: Return[];
  purchases: Purchase[]; orders: Order[]; repairs: Repair[]; payments: Payment[]; expenses: Expense[];
  settings: Settings; activities: Activity[]; counters: Record<string, number>;
}
