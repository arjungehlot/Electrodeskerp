import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { buildSeed, emptyDB } from "./seed";
import type { DB } from "../lib/types";

const KEY = "electrodesk:v1";
export interface Toast { id: number; msg: string; kind: "success" | "error" }
export interface ConfirmOpts { title: string; message: string; confirmText?: string; danger?: boolean; onConfirm: () => void }

interface Ctx {
  db: DB;
  /** Apply a business action atomically. Returns its result, or undefined if it was rejected. */
  run: <T>(fn: (draft: DB) => T, success?: string) => { value: T } | undefined;
  toast: (msg: string, kind?: Toast["kind"]) => void;
  toasts: Toast[];
  confirm: (o: ConfirmOpts) => void;
  confirmState: ConfirmOpts | null;
  closeConfirm: () => void;
  resetDemo: () => void;
  clearAll: () => void;
  restore: (json: string) => void;
}
const StoreCtx = createContext<Ctx>(null!);
export const useStore = () => useContext(StoreCtx);

function load(): DB {
  try {
    const s = localStorage.getItem(KEY);
    if (s) { const db = JSON.parse(s); if (db.products && db.settings && db.sales) return db; }
  } catch { /* storage unavailable or corrupt — fall back to seed */ }
  return buildSeed();
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(load);
  const ref = useRef(db);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirm] = useState<ConfirmOpts | null>(null);

  const toast = useCallback((msg: string, kind: Toast["kind"] = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  const commit = useCallback((next: DB) => {
    ref.current = next;
    setDb(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); }
    catch { toast("Browser storage is full — this change will be lost on refresh", "error"); }
  }, [toast]);

  useEffect(() => {
    const sync = (e: StorageEvent) => { if (e.key === KEY) { ref.current = load(); setDb(ref.current); } };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const run = useCallback(<T,>(fn: (draft: DB) => T, success?: string) => {
    const draft = structuredClone(ref.current);
    try {
      const value = fn(draft);
      commit(draft);
      if (success) toast(success);
      return { value };
    } catch (e) {
      toast((e as Error).message, "error");
      return undefined;
    }
  }, [commit, toast]);

  const resetDemo = () => { commit(buildSeed()); toast("Demo data restored"); };
  const clearAll = () => { commit(emptyDB()); toast("All business records cleared"); };
  const restore = (json: string) => {
    try {
      const next = JSON.parse(json);
      if (!next.products || !next.settings || !next.sales) throw new Error();
      commit(next); toast("Backup restored");
    } catch { toast("That file is not an ElectroDesk backup", "error"); }
  };

  return (
    <StoreCtx.Provider value={{ db, run, toast, toasts, confirm: setConfirm, confirmState, closeConfirm: () => setConfirm(null), resetDemo, clearAll, restore }}>
      {children}
    </StoreCtx.Provider>
  );
}
