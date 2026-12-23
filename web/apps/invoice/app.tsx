"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, CircleX, FileDown, FilePlus2, Loader2, Paperclip, ReceiptText, TriangleAlert, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { cn, downloadBlob, downloadText, fileText } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments } from "@/platform/documents";
import type { Command } from "@/platform/commands";
import { imageToPdf, pdfText } from "@/apps/pdf/lib";
import { qrSvg } from "@/apps/qr/render";
import { check, dayText, epc, looksLikeInvoice, parseInvoice, profileName, unitName, type Check, type Invoice, type Party, priceText, readTerms } from "./parse";
import { readablePdf } from "./pdf";
import { ReadPanel } from "./read-panel";
import { asInvoice } from "./text";
import { sampleXml } from "./sample";
import { S } from "./strings";

/**
 * plumari e-rechnung: reads ordinary PDF invoices from their text (read.ts), makes XRechnung and ZUGFeRD files readable, checks the arithmetic, compares
 * the visible PDF with the data inside it and offers a payment code. Invoices stay on the device.
 */
type File_ = { id: string; name: string; xml: string; pdf?: Blob; text?: string; /** values of an ordinary PDF, corrected by hand if needed; xml is empty then */ read?: Invoice; scan?: boolean };
const invoiceOf = (f: File_) => f.read ?? parseInvoice(f.xml);
type St = { files: File_[]; sel: string };
const APP = "invoice";
const ACCEPT = ["application/xml", "text/xml", "application/pdf", ".xml", ".pdf", "image/png", "image/jpeg", "image/webp"];
const initial = (): St => ({ files: [], sel: "" });
let seq = 0;

type Row = { f: File_; v: Invoice; checks: Check[]; bad: number };

export default function InvoiceApp() {
  const { lang } = useLang();
  const s = S[lang];
  const docs = useDocuments<St>(APP, { initial, migrate: (x) => {
    const o = { ...initial(), ...(x as Partial<St>) };
    const files = (Array.isArray(o.files) ? o.files : []).filter((f) => f && typeof f.xml === "string" && typeof f.id === "string" && typeof f.name === "string");
    return { ...o, files: files.map((f) => ({ ...f, pdf: f.pdf instanceof Blob ? f.pdf : undefined, text: typeof f.text === "string" ? f.text : undefined, read: f.read ? asInvoice(f.read) : undefined })) };
  } });
  const st = docs.active.state;
  const [msg, setMsg] = useState<string[]>([]);

  const rows = useMemo<Row[]>(
    () =>
      st.files.flatMap((f) => {
        const v = invoiceOf(f);
        if (!v) return [];
        const checks = check(v, f.text);
        return [{ f, v, checks, bad: checks.filter((c) => c.state !== "ok").length }];
      }),
    [st.files],
  );
  const cur = rows.find((r) => r.f.id === st.sel) ?? rows[0];

  const f2 = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (n: number, c: string) => {
    if (!Number.isFinite(n)) return "–";
    try {
      return new Intl.NumberFormat(lang, { style: "currency", currency: c }).format(n);
    } catch {
      return `${f2.format(n)} ${c}`;
    }
  };
  const num = (n: number) => (Number.isFinite(n) ? new Intl.NumberFormat(lang, { maximumFractionDigits: 4 }).format(n) : "–");
  const day = (d: string) => dayText(d, lang);

  const add = (f: Omit<File_, "id">) => {
    const id = `iv${Date.now().toString(36)}${seq++}`;
    docs.store.set((o) => ({ files: [...o.files.filter((x) => (f.xml ? x.xml !== f.xml : x.name !== f.name || x.pdf?.size !== f.pdf?.size)), { ...f, id }], sel: id }));
  };
  const [reading, setReading] = useState<{ i: number; of: number } | null>(null);
  const onOpen = async (f: FileIn) => {
    let px = 0;
    if (f.blob?.type.startsWith("image/")) {
      const made = await imageToPdf(f.blob); // throws for damaged pictures, AppFrame says so
      px = made.px;
      f = { ...f, name: f.name.replace(/\.[a-z0-9]{2,5}$/i, "") + ".pdf", mime: "application/pdf", blob: made.blob };
    }
    const name = f.name || (lang === "de" ? "Rechnung.xml" : "invoice.xml");
    const isPdf = f.mime === "application/pdf" || /\.pdf$/i.test(name);
    let why = s.notInvoice(name);
    try {
      if (isPdf && f.blob) {
        const { readInvoicePdf } = await import("./read");
        let r = await readInvoicePdf(f.blob);
        let blob = f.blob;
        if (r.kind === "scan") {
          // Only a picture: read its text first, then look for the values as in any other invoice.
          const { readPicture } = await import("@/apps/scan/read");
          setReading({ i: 1, of: 1 });
          const read = await readPicture(blob, px ? { px } : undefined, (i, of) => setReading({ i, of })).catch(() => null);
          setReading(null);
          if (read?.words) {
            blob = read.blob;
            r = await readInvoicePdf(blob);
          }
        }
        if (r.kind === "data") {
          add({ name, xml: r.xml, pdf: f.blob, text: await pdfText(f.blob).catch(() => "") });
          return setMsg([]);
        }
        if (r.kind === "scan" || r.sure || r.maybe) {
          add({ name, xml: "", pdf: blob, read: r.invoice, scan: r.kind === "scan" });
          return setMsg([]);
        }
        why = s.plainPdf(name);
      } else {
        const xml = f.text || (f.blob ? await fileText(f.blob) : "");
        if (looksLikeInvoice(xml) && parseInvoice(xml)) {
          add({ name, xml });
          return setMsg([]);
        }
      }
    } catch {
      why = s.encrypted(name);
    }
    setMsg((m) => [...m.slice(-3), why]);
  };
  const pick = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    i.accept = ACCEPT.join();
    i.onchange = async () => {
      setMsg([]);
      for (const f of Array.from(i.files ?? [])) await onOpen({ name: f.name, mime: f.type, text: /\.pdf$/i.test(f.name) || f.type.startsWith("image/") ? "" : await fileText(f), blob: f });
    };
    i.click();
  };

  const q = (x: string) => `"${x.replace(/"/g, '""')}"`;
  const dec = (n: number) => (Number.isFinite(n) ? (lang === "de" ? n.toFixed(2).replace(".", ",") : n.toFixed(2)) : "");
  const sep = lang === "de" ? ";" : ",";
  const listCsv = () =>
    [
      [s.number, s.date, s.seller, s.vatId, s.net, s.vat, s.gross, s.payable, s.currency, s.due, "IBAN", s.status].map(q).join(sep),
      ...rows.map(({ v, bad }) => [q(v.number), v.date, q(v.seller.name), q(v.seller.vatId || v.seller.taxId), q(dec(v.sums.net)), q(dec(v.sums.tax)), q(dec(v.sums.gross)), q(dec(v.sums.payable)), v.currency, v.due, v.pay.iban, bad ? s.look : s.ok].join(sep)),
    ].join("\n");
  const itemsCsv = (v: Invoice) =>
    [[s.item, s.qty, "", s.price, s.vat, s.total].map(q).join(sep), ...v.items.map((i) => [q(i.name), q(String(i.qty).replace(".", lang === "de" ? "," : ".")), q(unitName(i.unit, lang === "de")), q(dec(i.price / i.per)), q(Number.isFinite(i.rate) ? `${num(i.rate)} %` : ""), q(dec(i.total))].join(sep))].join("\n");
  const base = cur ? `${lang === "de" ? "Rechnung" : "invoice"}-${cur.v.number.replace(/[^\w.-]+/g, "-")}` : "";
  const saveList = () => downloadText(listCsv(), lang === "de" ? "rechnungen.csv" : "invoices.csv", "text/csv");
  const readable = async () => cur && downloadBlob(await readablePdf(cur.v, s as (typeof S)["de"], lang, !!cur.f.pdf), `${base}.pdf`);

  const commands: Command[] = [
    { id: "pdf", label: s.readable, keys: "mod+enter", run: readable, disabled: !cur || !!cur.f.read, inInputs: true },
    { id: "add", label: s.pick, run: pick },
    { id: "sample", label: s.sample, run: () => add({ name: "muster.xml", xml: sampleXml() }) },
  ];

  return (
    <AppFrame
      app={APP}
      docs={docs}
      next={rows.length ? "table" : null}
      accept={ACCEPT}
      onOpen={onOpen}
      toTray={() => (rows.length ? { name: "rechnungen.csv", mime: "text/csv", text: rows.length > 1 || !cur.v.items.length ? listCsv() : itemsCsv(cur.v) } : null)}
      exports={
        cur
          ? [
              ...(cur.f.read ? [] : [{ id: "pdf", label: s.readable, run: readable },
              { id: "xml", label: s.xml, run: () => downloadText(cur.f.xml, `${base}.xml`, "application/xml") }]),
              ...(cur.f.pdf ? [{ id: "orig", label: s.original, run: () => downloadBlob(cur.f.pdf!, cur.f.name) }] : []),
              ...(cur.v.items.length ? [{ id: "items", label: s.itemsCsv, run: () => downloadText(itemsCsv(cur.v), `${base}.csv`, "text/csv") }] : []),
              { id: "list", label: s.listCsv, run: saveList },
            ]
          : []
      }
      commands={commands}
      autoTitle={(x) => (x.files.length > 1 ? s.list(x.files.length) : x.files[0] ? invoiceOf(x.files[0])?.seller.name.slice(0, 28) : null)}
    >
      <div className="flex flex-col gap-4">
        <p role="status" className={reading ? "flex items-center gap-2 text-sm font-medium" : "sr-only"}>
          {reading && (
            <>
              <Loader2 size={16} className="animate-spin text-cat" aria-hidden />
              {s.reading(reading.i, reading.of)}
            </>
          )}
        </p>
        {msg.length > 0 && (
          <div role="alert" className="flex items-start gap-3 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
            <TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0 text-warn" />
            <ul className="flex-1">{msg.map((m, i) => <li key={i}>{m}</li>)}</ul>
            <Button size="iconSm" variant="ghost" aria-label={s.remove} onClick={() => setMsg([])}><X size={16} /></Button>
          </div>
        )}

        {!cur ? (
          <div className="flex min-h-[420px] flex-col items-center justify-center gap-4 rounded-md border border-line bg-surface p-8 text-center">
            <span className="tile-shape inline-flex size-14 items-center justify-center bg-cat-tint text-cat"><ReceiptText size={26} aria-hidden /></span>
            <div>
              <h2 className="text-xl font-bold">{s.dropTitle}</h2>
              <p className="mt-1 max-w-[46ch] text-[15px] text-muted">{s.dropText}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" onClick={pick}><FilePlus2 size={17} aria-hidden />{s.pick}</Button>
              <Button onClick={() => add({ name: "muster.xml", xml: sampleXml() })}>{s.sample}</Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <ul className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1" aria-label={s.list(rows.length)}>
                {rows.map(({ f, v, bad }) => {
                  const on = f.id === cur.f.id;
                  return (
                    <li key={f.id} className={cn("flex shrink-0 items-center rounded-md border bg-surface", on ? "border-2 border-cat bg-cat-tint" : "border-line")}>
                      <button type="button" aria-pressed={on} onClick={() => docs.store.setQuiet((o) => ({ ...o, sel: f.id }))} className="flex items-center gap-2.5 py-2 pl-3 text-left">
                        {bad ? <TriangleAlert size={17} className="shrink-0 text-warn" aria-label={s.someBad(bad)} /> : <CheckCircle2 size={17} className="shrink-0 text-ok" aria-label={s.allOk} />}
                        <span className="min-w-0">
                          <span className="block max-w-[190px] truncate text-sm font-semibold">{v.seller.name || f.name}</span>
                          <span className="block text-[13px] text-muted tabular-nums">{money(v.sums.payable, v.currency)}</span>
                        </span>
                      </button>
                      <Button size="iconSm" variant="ghost" aria-label={`${s.remove}: ${v.number}`} onClick={() => docs.store.set((o) => ({ ...o, files: o.files.filter((x) => x.id !== f.id) }))}><X size={15} /></Button>
                    </li>
                  );
                })}
              </ul>
              <Button onClick={pick}><FilePlus2 size={16} aria-hidden />{s.add}</Button>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              {cur.f.read ? (
                <ReadPanel key={cur.f.id} v={cur.v} pdf={cur.f.pdf} scan={!!cur.f.scan} s={s} lang={lang} onSave={saveList}
                  onChange={(read, field) => docs.store.set((o) => ({ ...o, files: o.files.map((x) => (x.id === cur.f.id ? { ...x, read } : x)) }), field)} />
              ) : paper()}
              {side()}
            </div>
          </>
        )}
      </div>
    </AppFrame>
  );

  function paper() {
    const { v, f } = cur!;
    const meta = [[s.date, day(v.date)], [s.due, day(v.due)], [s.delivery, day(v.delivery)], [s.period, v.period ? v.period.map(day).join(" – ") : ""], [s.order, v.order], [s.contract, v.contract], [s.buyerRef, v.buyerRef], [s.preceding, v.preceding]].filter(([, x]) => x);
    return (
      <Panel
        kind="output"
        title={`${s.types[v.type] ?? s.types["380"]} ${v.number}`}
        meta={<span className="truncate">{profileName(v, !!f.pdf)}</span>}
        actions={<Button size="sm" variant="primary" onClick={readable}><FileDown size={16} aria-hidden />{s.readable}</Button>}
      >
        <div className="flex flex-col gap-6 p-5 sm:p-7">
          <div className="grid gap-6 sm:grid-cols-2">
            <PartyBlock label={s.from} p={v.seller} s={s} />
            <PartyBlock label={s.to} p={v.buyer} s={s} />
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-3 border-y border-line py-4">
            {meta.map(([k, x]) => (
              <div key={k}>
                <dt className="text-[13px] text-muted">{k}</dt>
                <dd className="text-[15px] font-medium">{x}</dd>
              </div>
            ))}
          </dl>
          {v.items.length > 0 && (
            <div className="-mx-1 overflow-x-auto px-1">
              <table className="w-full min-w-[520px] border-collapse text-[15px]">
                <thead>
                  <tr className="border-b border-line-strong text-left text-[13px] text-muted">
                    <th className="py-2 pr-3 font-semibold">{s.item}</th>
                    <th className="py-2 pr-3 text-right font-semibold">{s.qty}</th>
                    <th className="py-2 pr-3 text-right font-semibold">{s.price}</th>
                    <th className="py-2 pr-3 text-right font-semibold">{s.vat}</th>
                    <th className="py-2 text-right font-semibold">{s.total}</th>
                  </tr>
                </thead>
                <tbody>
                  {v.items.map((i, k) => (
                    <tr key={k} className="border-b border-line align-top">
                      <td className="py-2.5 pr-3">
                        <span className="font-medium">{i.name}</span>
                        {[i.desc, i.note].filter(Boolean).map((d, j) => <span key={j} className="block text-[13px] whitespace-pre-line text-muted">{d}</span>)}
                        {i.extras.map((e, j) => <span key={j} className="block text-[13px] text-muted">{e.reason}: {e.charge ? "+" : "−"}{money(e.amount, v.currency)}</span>)}
                      </td>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">{Number.isFinite(i.qty) || !i.info ? `${num(i.qty)} ${unitName(i.unit, lang === "de")}` : ""}</td>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">{Number.isFinite(i.price) || !i.info ? priceText(i.price, v.currency, lang) : ""}{i.per !== 1 && <span className="block text-[13px] text-muted">{s.per} {num(i.per)}</span>}</td>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">{Number.isFinite(i.rate) ? `${num(i.rate)} %` : ""}</td>
                      <td className="py-2.5 text-right font-medium whitespace-nowrap tabular-nums">{Number.isFinite(i.total) || !i.info ? money(i.total, v.currency) : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <dl className="ml-auto flex w-full max-w-[380px] flex-col gap-1.5 text-[15px] tabular-nums">
            {v.extras.map((e, i) => <Sum key={i} k={e.reason} x={`${e.charge ? "+" : "−"}${money(e.amount, v.currency)}`} />)}
            <Sum k={s.net} x={money(v.sums.net, v.currency)} />
            {v.taxes.map((t, i) => <Sum key={i} k={s.taxOn(`${num(Number.isFinite(t.rate) ? t.rate : 0)} %`, money(t.basis, v.currency))} x={money(t.amount, v.currency)} />)}
            <Sum k={s.gross} x={money(v.sums.gross, v.currency)} />
            {v.sums.prepaid !== 0 && <Sum k={s.prepaid} x={`−${money(v.sums.prepaid, v.currency)}`} />}
            {v.sums.rounding !== 0 && <Sum k={s.rounding} x={money(v.sums.rounding, v.currency)} />}
            <div className="mt-1 flex items-baseline justify-between gap-4 border-t-2 border-cat pt-2 text-xl font-bold"><dt>{s.payable}</dt><dd>{money(v.sums.payable, v.currency)}</dd></div>
          </dl>
          {[[s.terms, readTerms(v.terms, lang, (n) => money(n, v.currency))], [s.notes, [...v.notes, ...v.taxes.map((t) => t.reason).filter(Boolean)].join("\n")]].filter(([, x]) => x).map(([k, x]) => (
            <div key={k}>
              <h3 className="text-[13px] text-muted">{k}</h3>
              <p className="max-w-[70ch] text-[15px] whitespace-pre-line">{x}</p>
            </div>
          ))}
          {v.files.length > 0 && (
            <div>
              <h3 className="mb-1.5 text-[13px] text-muted">{s.files}</h3>
              <ul className="flex flex-col gap-1.5">
                {v.files.map((a, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
                    <Paperclip size={15} aria-hidden className="text-muted" />
                    <span className="font-medium">{a.name}</span>
                    {a.data ? (
                      <Button size="sm" onClick={() => { try { downloadBlob(new Blob([Uint8Array.from(atob(a.data), (c) => c.charCodeAt(0))], { type: a.mime || "application/octet-stream" }), a.name.replace(/[\\/]/g, "_")); } catch { setMsg([s.encrypted(a.name)]); } }}>{s.save}</Button>
                    ) : (
                      <span className="text-[13px] break-all text-muted" title={s.external}>{a.url}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Panel>
    );
  }

  function side() {
    const { v, checks, bad } = cur!;
    const code = epc(v);
    const credit = v.type === "381" || v.type === "261";
    const label = (c: Check) => {
      if (c.id === "tax") return c.state === "ok" ? s.taxOk : s.taxBad;
      if (c.id === "iban") return c.state === "ok" ? s.ibanGood : s.ibanBad;
      return s.check[c.id]((c.args ?? []).map((a) => (c.id === "due" ? day(a) : /^-?\d+\.\d{2}$/.test(a) ? money(Number(a), v.currency) : a)));
    };
    return (
      <div className="flex min-w-0 flex-col gap-4">
        <section className="rounded-md border border-line bg-surface p-4">
          <h2 className="text-[15px] font-bold">{s.checks}</h2>
          <p className={cn("mb-3 text-sm font-medium", bad ? "text-warn" : "text-ok")} role="status">{bad ? s.someBad(bad) : s.allOk}</p>
          <ul className="flex flex-col gap-2">
            {[...checks].sort((a, b) => ["err", "warn", "ok"].indexOf(a.state) - ["err", "warn", "ok"].indexOf(b.state)).map((c, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-snug">
                {c.state === "ok" ? <CheckCircle2 size={16} aria-hidden className="mt-0.5 shrink-0 text-ok" /> : c.state === "warn" ? <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0 text-warn" /> : <CircleX size={16} aria-hidden className="mt-0.5 shrink-0 text-err" />}
                <span className={c.state === "ok" ? "text-muted" : "font-medium"}>{label(c)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 border-t border-line pt-3 text-[13px] leading-snug text-muted">{s.checksHint}</p>
        </section>
        <section className="rounded-md border border-line bg-surface p-4">
          <h2 className="mb-3 text-[15px] font-bold">{s.pay}</h2>
          {code ? (
            <>
              <div role="img" aria-label="GiroCode" className="mx-auto mb-3 w-full max-w-[220px] overflow-hidden rounded-sm border border-line" dangerouslySetInnerHTML={{ __html: qrSvg(code, { fg: "#17142B", bg: "#FFFFFF", transparent: false, style: "square", ec: "M", margin: 4 }) }} />
              <p className="mb-3 text-[13px] leading-snug text-muted">{s.payHint}</p>
            </>
          ) : (
            <p className="text-sm text-muted">{credit ? s.refund : ["49", "59"].includes(v.pay.code) ? s.debit : v.pay.code === "paid" ? s.paid : cur!.f.read ? s.noCode : s.noPay}</p>
          )}
          {v.pay.iban && (
            <dl className="flex flex-col gap-2 text-sm">
              {[[s.recipient, v.pay.name || v.payee || v.seller.name], ["IBAN", v.pay.iban.replace(/(.{4})/g, "$1 ").trim()], [s.reference, v.pay.reference || v.number]].map(([k, x]) => (
                <div key={k} className="flex items-center justify-between gap-2">
                  <div className="min-w-0"><dt className="text-[13px] text-muted">{k}</dt><dd className="font-medium break-words">{x}</dd></div>
                  <CopyButton iconOnly size="iconSm" variant="ghost" text={k === "IBAN" ? v.pay.iban : x} label={`${k}: ${x}`} />
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
    );
  }
}

function PartyBlock({ label, p, s }: { label: string; p: Party; s: { vatId: string; taxId: string } }) {
  return (
    <div className="min-w-0 text-[15px] leading-relaxed">
      <h3 className="text-[13px] text-muted">{label}</h3>
      <p className="text-base font-bold">{p.name || "–"}</p>
      {p.lines.map((l, i) => <p key={i}>{l}</p>)}
      <div className="mt-2 text-[13px] text-muted">
        {[p.vatId && `${s.vatId} ${p.vatId}`, p.taxId && `${s.taxId} ${p.taxId}`, p.register, p.contact, p.phone, p.email].filter(Boolean).map((l) => <p key={l as string} className="break-words">{l}</p>)}
      </div>
    </div>
  );
}

function Sum({ k, x }: { k: string; x: string }) {
  return <div className="flex items-baseline justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="whitespace-nowrap">{x}</dd></div>;
}
