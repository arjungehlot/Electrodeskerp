import { useMemo, useRef, useState } from "react";
import { Download, MessageCircle, Printer, Save, Share2 } from "lucide-react";
import { Doc, toHTML, toPDF } from "../lib/docs";
import { downloadFile } from "../lib/format";
import { useStore } from "../store/store";
import { cx, Drawer } from "./ui";

/** Preview, download, print, save and share any printable document. */
export function DocDrawer({ make, formats = ["A4"], initial, onClose }: { make: (thermal: boolean) => Doc; formats?: string[]; initial?: string; onClose: () => void }) {
  const { db, toast } = useStore();
  const [format, setFormat] = useState(initial || formats[0]);
  const frame = useRef<HTMLIFrameElement>(null);
  const doc = make(format === "80mm");
  const html = useMemo(() => toHTML(doc), [doc.file, format, db]); // eslint-disable-line
  const summary = `${doc.business.name}\n${doc.title} — ${doc.meta.map(([k, v]) => `${k}: ${v}`).join(", ")}\n${doc.totals.map(([k, v]) => `${k}: ${v}`).join("\n")}`;
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ title: doc.title, text: summary });
      await navigator.clipboard.writeText(summary);
      toast("Details copied to clipboard");
    } catch (e) { if ((e as Error).name !== "AbortError") toast("Sharing is not available in this browser", "error"); }
  };
  return (
    <Drawer open top center onClose={onClose} title={doc.title} sub={doc.meta[0]?.join(": ")}
      footer={<>
        <button className="btn-outline" onClick={share}><Share2 size={14} /> Share</button>
        <a className="btn-outline" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(summary)}`}><MessageCircle size={14} /> WhatsApp</a>
        <button className="btn-outline" onClick={() => { downloadFile(`${doc.file}.html`, html, "text/html"); toast("Copy saved to your downloads"); }}><Save size={14} /> Save copy</button>
        <button className="btn-outline" onClick={() => frame.current?.contentWindow?.print()}><Printer size={14} /> Print</button>
        <button className="btn-primary" onClick={() => toPDF(doc, db.settings.invoice.paper).save(`${doc.file}${doc.thermal ? "-receipt" : ""}.pdf`)}><Download size={14} /> PDF</button>
      </>}>
      {formats.length > 1 && (
        <div className="mb-2 inline-flex rounded-lg border border-line bg-white p-0.5">
          {formats.map((f) => <button key={f} onClick={() => setFormat(f)} className={cx("rounded-md px-3 py-1 text-xs font-medium", format === f ? "bg-primary text-white" : "text-muted")}>{f === "80mm" ? "80mm Thermal" : "A4 GST Invoice"}</button>)}
        </div>
      )}
      <div className="overflow-auto rounded border border-line bg-slate-100 p-2">
        <iframe ref={frame} title="Document preview" srcDoc={html} className={cx("mx-auto block h-[66vh] border border-line bg-white shadow-card", format === "80mm" ? "w-[320px]" : "w-full min-w-[620px]")} />
      </div>
    </Drawer>
  );
}
