import { ReactNode, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { cx, Drawer, Field, Section } from "./ui";

export interface FieldDef {
  name: string; label: string; type?: "text" | "number" | "date" | "select" | "textarea" | "checkbox";
  options?: (string | { value: string; label: string })[]; full?: boolean; hint?: string; placeholder?: string; section?: string; show?: (v: Record<string, any>) => boolean; suggest?: string[];
}

// shared validators
export const v = {
  req: z.string().trim().min(1, "Required"),
  opt: z.string().trim().default(""),
  num: z.coerce.number({ invalid_type_error: "Enter a number" }).min(0, "Cannot be negative"),
  pos: z.coerce.number({ invalid_type_error: "Enter a number" }).positive("Must be more than 0"),
  phone: z.string().trim().regex(/^[6-9]\d{9}$|^0\d{2,4}-?\d{6,8}$/, "Enter a valid 10-digit mobile number"),
  email: z.string().trim().refine((s) => !s || /^\S+@\S+\.\S+$/.test(s), "Invalid email"),
  gstin: z.string().trim().toUpperCase().refine((s) => !s || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(s), "Invalid GSTIN (15 characters)"),
};

export function FormDrawer({ open, onClose, title, sub, fields, schema, values, onSubmit, submitText = "Save", size = "md", extra, onChange }: {
  open: boolean; onClose: () => void; title: string; sub?: string; fields: FieldDef[]; schema: z.ZodTypeAny; values: Record<string, any>;
  onSubmit: (data: any) => boolean; submitText?: string; size?: "sm" | "md" | "lg"; extra?: (v: Record<string, any>) => ReactNode;
  onChange?: (name: string, value: any, set: (n: string, v: any) => void) => void;
}) {
  const { register, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<Record<string, any>>({ resolver: zodResolver(schema), defaultValues: values });
  useEffect(() => { if (open) reset(values); }, [open]); // eslint-disable-line
  useEffect(() => {
    const s = watch((all, { name, type }) => name && type === "change" && onChange?.(name, (all as any)[name], (n, val) => setValue(n, val)));
    return () => s.unsubscribe();
  }, [watch, onChange, setValue]);
  const all = watch();
  const submit = handleSubmit((data) => { if (onSubmit(data)) onClose(); });
  const groups: { title: string; fields: FieldDef[] }[] = [];
  fields.filter((f) => !f.show || f.show(all)).forEach((f) => {
    const t = f.section || groups[groups.length - 1]?.title || "Details";
    const g = groups.find((x) => x.title === t);
    if (g) g.fields.push(f); else groups.push({ title: t, fields: [f] });
  });
  const field = (f: FieldDef) => {
    const err = errors[f.name]?.message as string | undefined;
    const common = { ...register(f.name), placeholder: f.placeholder };
    if (f.type === "checkbox") return <label key={f.name} className="col-span-2 flex items-center gap-2 text-[13px]"><input type="checkbox" className="h-4 w-4 accent-primary" {...register(f.name)} />{f.label}</label>;
    return (
      <Field key={f.name} label={f.label} error={err} hint={f.hint} className={cx(f.full || f.type === "textarea" ? "col-span-2" : "col-span-2 sm:col-span-1")}>
        {f.type === "select" ? (
          <select className="input" {...common}>
            <option value="">Select…</option>
            {f.options!.map((o) => (typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
          </select>
        ) : f.type === "textarea" ? <textarea className="input" rows={3} {...common} />
          : <input className="input" type={f.type || "text"} step={f.type === "number" ? "any" : undefined} list={f.suggest ? `dl-${f.name}` : undefined} {...common} />}
        {f.suggest && <datalist id={`dl-${f.name}`}>{f.suggest.map((s) => <option key={s} value={s} />)}</datalist>}
      </Field>
    );
  };
  return (
    <Drawer open={open} onClose={onClose} title={title} sub={sub} size={size}
      footer={<>
        <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
        <button type="button" className="btn-primary" onClick={submit}>{submitText}</button>
      </>}>
      <form onSubmit={submit} className="space-y-2" noValidate>
        {groups.map((g) => (
          <Section key={g.title} title={g.title}><div className="grid grid-cols-2 gap-x-2.5 gap-y-2 p-3">{g.fields.map(field)}</div></Section>
        ))}
        {extra && <div>{extra(all)}</div>}
        <button type="submit" hidden />
      </form>
    </Drawer>
  );
}
