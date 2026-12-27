export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const inr = (n: number, dec = 0) =>
  (n < 0 ? "-" : "") + "₹" + Math.abs(n || 0).toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec });
export const inrShort = (n: number) =>
  Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(2)}Cr` : Math.abs(n) >= 1e5 ? `₹${(n / 1e5).toFixed(2)}L` : Math.abs(n) >= 1e3 ? `₹${(n / 1e3).toFixed(1)}K` : `₹${Math.round(n)}`;
const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());
export const nowStamp = () => { const d = new Date(); return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const addDays = (s: string, n: number) => { const d = new Date(s.slice(0, 10) + "T00:00:00"); d.setDate(d.getDate() + n); return ymd(d); };
export const addMonths = (s: string, n: number) => { const d = new Date(s.slice(0, 10) + "T00:00:00"); d.setMonth(d.getMonth() + n); return ymd(d); };
export const daysBetween = (a: string, b: string) => Math.round((+new Date(b.slice(0, 10)) - +new Date(a.slice(0, 10))) / 864e5);
export const fdate = (s?: string) => (s ? new Date(s.slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");

const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const two = (n: number) => (n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]} ${ones[n % 10]}`.trim());
const words = (n: number): string => {
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const th = Math.floor(n / 1e3); n %= 1e3;
  const h = Math.floor(n / 100); n %= 100;
  if (crore) parts.push(`${words(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (th) parts.push(`${two(th)} Thousand`);
  if (h) parts.push(`${ones[h]} Hundred`);
  if (n) parts.push(two(n));
  return parts.join(" ");
};
export const amountInWords = (n: number) => `Rupees ${words(Math.round(Math.abs(n))) || "Zero"} Only`;

export const downloadFile = (name: string, content: string, type = "text/csv;charset=utf-8") => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
export const toCSV = (name: string, head: string[], rows: (string | number)[][]) => {
  const cell = (v: string | number) => {
    let s = String(v ?? "");
    if (typeof v === "string" && /^[=+\-@]/.test(s)) s = "'" + s; // spreadsheet formula guard
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  downloadFile(name, "\ufeff" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\n"));
};
