# ElectroDesk — Electronics Store Management System

Frontend-only ERP + POS prototype. No backend, no database. Demo data comes from JSON files and every change is saved in the browser's LocalStorage.

## तुरंत demo देखें
`ElectroDesk-Demo.html` पर double-click करें (Chrome / Edge)। कुछ install नहीं करना पड़ेगा।

## Development
Node.js 18+ चाहिए।

```bash
npm install
npm run dev        # development server
npm run build      # type-check + production build (dist/)
npm run build:demo # single-file HTML (dist-demo/index.html)
npm test           # business workflow tests
```

## Structure
| Path | क्या है |
|---|---|
| `src/data/*.json` | 12 demo seed files |
| `src/lib/logic.ts` | stock, payments, sales, purchase, order, return, repair rules |
| `src/lib/gst.ts` | GST engine (CGST/SGST, IGST, inclusive/exclusive, round off) |
| `src/lib/docs.ts` | invoice, thermal receipt, PO, challan, job sheet (print + PDF) |
| `src/store/` | central state + LocalStorage |
| `src/components/`, `src/pages/` | UI (forms और details right-side drawer में खुलते हैं) |

## Client demo flow
1. Purchases → New Purchase → Confirm → Receive goods (IMEI डालें) → stock बढ़ेगा
2. POS → product जोड़ें → customer चुनें → partial payment → Generate Invoice
3. Customers → profile → Receive payment → outstanding बंद
4. Sales & Orders → New Order → Ready for Dispatch → Dispatch → Delivered
5. Invoices → Return → Sales Returns में Approve
6. Repair → New Repair → status update → receipt → Complete

## ध्यान दें
- Demo dates हर reset पर आज की तारीख के हिसाब से खिसकती हैं।
- Data इसी browser में रहता है। Settings → Demo Data से backup, restore, reset करें।
- PDF में ₹ की जगह "Rs." छपता है (standard PDF font में ₹ नहीं होता); screen preview और print में ₹ आता है।
- यह prototype है: login, user roles और multi-device sync के लिए backend चाहिए होगा।
- GST calculations production use से पहले अपने CA से verify कराएँ।
