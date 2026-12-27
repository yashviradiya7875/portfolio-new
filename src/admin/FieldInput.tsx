"use client";

import { Photo } from "@/components/ui/Photo";
import { useId, useRef, useState, type ReactNode } from "react";
import { blankEntry, type Field, type Fields } from "@/content/schema";
import type { Picture } from "@/content/types";
import { shrink } from "./shrink";

type Entry = Record<string, unknown>;
type Of<T extends Field["type"]> = Extract<Field, { type: T }>;
type Props<F extends Field = Field> = {
  field: F;
  value: unknown;
  onChange: (value: unknown) => void;
  /** Lets a cover hand its colour to the field beside it. */
  onSibling?: (values: Entry) => void;
};

/** Draws whatever the schema describes. */
export function FieldInput({ field, ...rest }: Props) {
  switch (field.type) {
    case "group":
      return <Group field={field} {...rest} />;
    case "list":
      return <List field={field} {...rest} />;
    case "image":
      return <ImageInput field={field} {...rest} />;
    default:
      return <Simple field={field} {...rest} />;
  }
}

export function FieldSet({
  fields,
  value,
  onChange,
}: {
  fields: Fields;
  value: Entry;
  onChange: (v: Entry) => void;
}) {
  return (
    <div className="fields">
      {Object.entries(fields).map(([key, field]) => (
        <FieldInput
          key={key}
          field={field}
          value={value[key]}
          onChange={(v) => onChange({ ...value, [key]: v })}
          onSibling={(values) => onChange({ ...value, ...values })}
        />
      ))}
    </div>
  );
}

function Group({ field, value, onChange }: Props<Of<"group">>) {
  return (
    <fieldset className="group">
      <legend className="group__title">{field.label}</legend>
      <FieldSet fields={field.fields} value={value as Entry} onChange={onChange} />
    </fieldset>
  );
}

function Row({ id, field, children }: { id: string; field: Field; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">
        {field.label}
        {"required" in field && field.required ? <span className="text-ash"> (needed)</span> : null}
      </label>
      {children}
      {field.hint ? (
        <p id={`${id}-hint`} className="field__hint">
          {field.hint}
        </p>
      ) : null}
    </div>
  );
}

function Simple({ field, value, onChange }: Props) {
  const id = useId();
  const shared = { id, "aria-describedby": field.hint ? `${id}-hint` : undefined };
  switch (field.type) {
    case "switch":
      return (
        <label className="switch">
          <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          <span>{field.label}</span>
        </label>
      );
    case "choice":
      return (
        <Row id={id} field={field}>
          <select
            {...shared}
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
            className="input"
          >
            {field.options.map(([option, label]) => (
              <option key={option} value={option}>
                {label}
              </option>
            ))}
          </select>
        </Row>
      );
    case "range":
      return (
        <Row id={id} field={field}>
          <span className="range">
            <span aria-hidden="true">{field.ends[0]}</span>
            <input
              {...shared}
              type="range"
              min={field.min}
              max={field.max}
              step={field.step}
              value={Number(value)}
              onChange={(e) => onChange(Number(e.target.value))}
            />
            <span aria-hidden="true">{field.ends[1]}</span>
          </span>
        </Row>
      );
    case "color":
      return (
        <Row id={id} field={field}>
          <span className="flex items-center gap-3">
            <input
              {...shared}
              type="color"
              value={String(value || "#111313")}
              onChange={(e) => onChange(e.target.value)}
              className="color"
            />
            <span className="font-mono text-sm text-silver">{String(value || "Automatic")}</span>
            {field.optional && value ? (
              <button type="button" onClick={() => onChange("")} className="button button--quiet">
                Reset
              </button>
            ) : null}
          </span>
        </Row>
      );
    case "paragraphs":
    case "tags":
      return <Joined {...{ id, field, value, onChange }} />;
    case "email":
    case "url":
      return (
        <Row id={id} field={field}>
          <input
            {...shared}
            // Not type="url": "yoursite.com" is fine, the server adds https://.
            type={field.type === "email" ? "email" : "text"}
            inputMode={field.type}
            placeholder={field.type === "url" ? "https://" : undefined}
            value={String(value)}
            onChange={(e) => onChange(e.target.value)}
            className="input"
          />
        </Row>
      );
    case "text":
      return (
        <Row id={id} field={field}>
          {field.rows ? (
            <textarea
              {...shared}
              rows={field.rows}
              value={String(value)}
              onChange={(e) => onChange(e.target.value)}
              className="input input--long"
            />
          ) : (
            <input
              {...shared}
              type="text"
              value={String(value)}
              onChange={(e) => onChange(e.target.value)}
              className="input"
            />
          )}
        </Row>
      );
  }
  return null;
}

/** Several short texts in one box. What is typed stays as typed until the box changes from outside. */
function Joined({
  id,
  field,
  value,
  onChange,
}: {
  id: string;
  field: Field;
  value: unknown;
  onChange: (v: string[]) => void;
}) {
  const list = value as string[];
  const long = field.type === "paragraphs";
  const split = (text: string) =>
    text
      .split(long ? /\n\s*\n/ : /[,\n]/)
      .map((t) => t.trim())
      .filter(Boolean);
  const [draft, setDraft] = useState(() => list.join(long ? "\n\n" : ", "));
  const shown = split(draft).join("\0") === list.join("\0") ? draft : list.join(long ? "\n\n" : ", ");
  return (
    <Row id={id} field={field}>
      <textarea
        id={id}
        aria-describedby={field.hint ? `${id}-hint` : undefined}
        rows={long ? 5 : 1}
        value={shown}
        onChange={(e) => {
          setDraft(e.target.value);
          onChange(split(e.target.value));
        }}
        className="input input--long"
      />
    </Row>
  );
}

function ImageInput({ field, value, onChange, onSibling }: Props<Of<"image">>) {
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState("");
  const picture = value as Picture | null;

  const send = async (file?: File) => {
    if (!file || busy) return;
    setProblem("");
    if (file.size > 30 * 1024 * 1024) return setProblem("This picture is larger than 30 MB.");
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", await shrink(file));
      form.set("kind", field.kind);
      const response = await fetch("/admin/upload", { method: "POST", body: form });
      const answer = await response.json().catch(() => ({}));
      if (!response.ok || !answer.image)
        throw new Error(answer.error ?? "The upload did not work. Try again.");
      const image = { ...answer.image, alt: "" };
      if (field.kind === "cover") onSibling?.({ cover: image, background: answer.background });
      else onChange(image);
    } catch (error) {
      setProblem(
        error instanceof Error && error.message ? error.message : "The upload did not work. Try again.",
      );
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = "";
    }
  };

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="field">
      <span id={`${id}-label`} className="field__label">
        {field.label}
        {field.required ? <span className="text-ash"> (needed)</span> : null}
      </span>
      <div
        data-over={over}
        className="picture"
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void send(e.dataTransfer.files[0]);
        }}
      >
        {picture ? (
          <Photo src={picture} alt={picture.alt} sizes="240px" className="picture__image" />
        ) : (
          <span className="picture__empty">Drop a picture here</span>
        )}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => picker.current?.click()} className="button">
              {busy ? "Uploading…" : picture ? "Replace" : "Choose picture"}
            </button>
            {picture && !field.required ? (
              <button type="button" onClick={() => onChange(null)} className="button button--quiet">
                Remove
              </button>
            ) : null}
          </div>
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(e) => void send(e.target.files?.[0])}
          />
          {picture && !field.noAlt ? (
            <label className="field w-full">
              <span className="field__hint">What it shows, for people who cannot see it and for Google</span>
              <input
                type="text"
                value={picture.alt}
                onChange={(e) => onChange({ ...picture, alt: e.target.value })}
                className="input"
              />
            </label>
          ) : null}
          <p role="alert" className="problem empty:hidden">
            {problem}
          </p>
        </div>
      </div>
      {field.hint ? <p className="field__hint">{field.hint}</p> : null}
    </div>
  );
}

let serial = 0;

function List({ field, value, onChange }: Props<Of<"list">>) {
  const entries = value as Entry[];
  /** Entries have no id of their own. These follow them when they move. */
  const [ids, setIds] = useState(() => entries.map(() => serial++));
  const [open, setOpen] = useState<number | null>(null);
  const [asking, setAsking] = useState<number | null>(null);
  const [said, setSaid] = useState("");

  const change = (next: Entry[], nextIds: number[]) => {
    setIds(nextIds);
    setAsking(null);
    onChange(next);
  };
  const move = (i: number, step: number) => {
    const swap = <T,>(list: T[]) => {
      const copy = [...list];
      [copy[i], copy[i + step]] = [copy[i + step], copy[i]];
      return copy;
    };
    change(swap(entries), swap(ids));
    setSaid(`Now at position ${i + step + 1} of ${entries.length}`);
  };
  const add = () => {
    const id = serial++;
    change([...entries, blankEntry(field.fields)], [...ids, id]);
    setOpen(id);
  };
  const nameOf = (entry: Entry, i: number) => {
    const name = entry[field.name];
    if (typeof name === "string" && name) return name;
    const image = (name ?? (entry.photos as Entry[] | undefined)?.[0]?.image) as Picture | null | undefined;
    return (
      (typeof image === "object" && image?.alt) ||
      `${field.noun[0].toUpperCase()}${field.noun.slice(1)} ${i + 1}`
    );
  };
  const thumbOf = (entry: Entry) =>
    (entry.cover ?? entry.image ?? (entry.photos as Entry[] | undefined)?.[0]?.image) as
      Picture | null | undefined;

  return (
    <fieldset className="group">
      <legend className="group__title">{field.label}</legend>
      {field.hint ? <p className="field__hint mb-4">{field.hint}</p> : null}
      <ol className="list">
        {entries.map((entry, i) => {
          const id = ids[i];
          const name = nameOf(entry, i);
          const thumb = thumbOf(entry);
          return (
            <li key={id} className="entry" data-open={open === id}>
              <div className="entry__head">
                <button
                  type="button"
                  aria-expanded={open === id}
                  onClick={() => setOpen(open === id ? null : id)}
                  className="entry__name"
                >
                  {thumb ? <Photo src={thumb} alt="" sizes="48px" className="entry__thumb" /> : null}
                  <span className="truncate">{name}</span>
                  {entry.hidden === true ? <span className="entry__note">Hidden</span> : null}
                  {"cover" in entry && !entry.cover ? (
                    <span className="entry__note">Needs a cover</span>
                  ) : null}
                </button>
                {asking === id ? (
                  <span className="entry__tools">
                    <button
                      type="button"
                      autoFocus
                      onClick={() => setAsking(null)}
                      className="button button--quiet"
                    >
                      Keep
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        change(
                          entries.filter((_, k) => k !== i),
                          ids.filter((_, k) => k !== i),
                        )
                      }
                      className="button button--delete"
                    >
                      Delete
                    </button>
                  </span>
                ) : (
                  <span className="entry__tools">
                    <button
                      type="button"
                      disabled={i === 0}
                      aria-label={`Move ${name} up`}
                      onClick={() => move(i, -1)}
                      className="tool"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={i === entries.length - 1}
                      aria-label={`Move ${name} down`}
                      onClick={() => move(i, 1)}
                      className="tool"
                    >
                      ↓
                    </button>
                    {field.fixed ? null : (
                      <button
                        type="button"
                        disabled={entries.length <= (field.min ?? 0)}
                        aria-label={`Delete ${name}`}
                        onClick={() => setAsking(id)}
                        className="tool"
                      >
                        ×
                      </button>
                    )}
                  </span>
                )}
              </div>
              {open === id ? (
                <div className="entry__body">
                  <FieldSet
                    fields={field.fields}
                    value={entry}
                    onChange={(v) => onChange(entries.map((e, k) => (k === i ? v : e)))}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      {field.fixed ? null : (
        <button type="button" onClick={add} className="button mt-3">
          Add {field.noun}
        </button>
      )}
    </fieldset>
  );
}
