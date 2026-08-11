import { useState } from "react";
import { Field } from "./shared";
import { id } from "../../core/domain/model";

/**
 * Schema-driven forms for the simple Professional Base collections.
 *
 * Six collections (skills, projects, education, courses, certifications,
 * languages) had six near-identical form components: same local state, same
 * "Guardar" button, same id-preserving save. Adding a collection meant
 * copying eighty lines and changing the labels.
 *
 * Here a collection declares *what its fields are* and this renders them.
 * Adding one is now a data change, not a new component.
 *
 * The generic is constrained to `{ id: string }` and each spec's `key` is
 * checked against the entity's own keys, so a typo in a field name is a
 * compile error rather than a silently ignored input.
 */

export interface FieldSpec<T> {
  key: keyof T & string;
  label: string;
  /** `select` needs `options`; `number` stores a number or undefined. */
  type?: "text" | "textarea" | "select" | "number";
  options?: { value: string; label: string }[];
  placeholder?: string;
  /** Blocks saving while empty. Exactly one field per form should set this. */
  required?: boolean;
  /** Text ⇄ model conversion for fields that are not plain strings. */
  toInput?: (value: unknown) => string;
  fromInput?: (raw: string) => unknown;
}

/** Comma-separated text ⇄ string[]; used by tag- and technology-style fields. */
export const csvField = {
  toInput: (v: unknown) => (Array.isArray(v) ? v.join(", ") : ""),
  fromInput: (raw: string) => raw.split(",").map((x) => x.trim()).filter(Boolean),
};

/** Text ⇄ optional number; an empty box means "not specified", not zero. */
export const numberField = {
  toInput: (v: unknown) => (typeof v === "number" ? String(v) : ""),
  fromInput: (raw: string) => (raw.trim() === "" ? undefined : Number(raw)),
};

const toText = <T,>(spec: FieldSpec<T>, entity: Partial<T> | undefined): string => {
  const value = entity?.[spec.key];
  if (spec.toInput) return spec.toInput(value);
  return typeof value === "string" ? value : "";
};

export function EntityForm<T extends { id: string }>(props: {
  fields: FieldSpec<T>[];
  /** Present when editing; absent when creating. */
  initial?: T;
  /** Values every new entity needs that the form does not collect. */
  defaults?: Partial<T>;
  onSave: (entity: T) => void;
  onCancel?: () => void;
}) {
  const { fields, initial, defaults, onSave, onCancel } = props;
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, toText(f, initial)])),
  );

  const set = (key: string, value: string) => setValues((v) => ({ ...v, [key]: value }));
  const missingRequired = fields.some((f) => f.required && values[f.key].trim() === "");

  const save = () => {
    const collected: Record<string, unknown> = {};
    for (const f of fields) {
      const raw = values[f.key];
      collected[f.key] = f.fromInput ? f.fromInput(raw) : raw;
    }
    // Editing preserves the id, so every profile override pointing at this
    // item keeps working. Creating mints a new one.
    onSave({ ...defaults, ...initial, ...collected, id: initial?.id ?? id() } as T);
  };

  return (
    <div style={{ marginTop: 8 }}>
      {fields.map((f) =>
        f.type === "select" ? (
          <label className="field" key={f.key}>
            <span>{f.label}</span>
            <select value={values[f.key]} onChange={(e) => set(f.key, e.target.value)}>
              {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        ) : (
          <Field
            key={f.key}
            label={f.label}
            placeholder={f.placeholder}
            textarea={f.type === "textarea"}
            value={values[f.key]}
            onChange={(v) => set(f.key, v)}
          />
        ),
      )}
      <div className="row">
        <button className="btn primary" disabled={missingRequired} onClick={save}>Guardar</button>
        {onCancel && <button className="btn ghost" onClick={onCancel}>Cancelar</button>}
      </div>
    </div>
  );
}
