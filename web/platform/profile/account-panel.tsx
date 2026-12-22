"use client";

import { pageHref } from "@/lib/slugs";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import QRCode from "qrcode";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, Input } from "@/components/ui/field";
import { downloadText } from "@/lib/utils";
import { DangerButton } from "../data-manager";
import { createAccount, deleteAccount, disconnect, joinAccount, renewKey, syncAvailable, syncNow, useSync } from "../sync/engine";
import { AS, statusText } from "./account-strings";

/** Key from a link like /de/profile#connect=XXXX. The part after # never reaches a server. */
function takeLinkKey() {
  const m = /^#connect=([\w-]+)$/.exec(window.location.hash);
  if (!m) return null;
  history.replaceState(null, "", window.location.pathname + "#account");
  return m[1];
}

export function AccountPanel() {
  const { lang } = useLang();
  const s = AS[lang];
  const sync = useSync();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"start" | "join" | "link">("start");
  const [fresh, setFresh] = useState<"" | "new" | "renewed">("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    const link = () => {
      const k = takeLinkKey();
      if (!k) return;
      setText(k);
      setMode("link");
      box.current?.scrollIntoView({ block: "center" });
    };
    syncAvailable().then((ok) => {
      if (!live) return;
      setAvailable(ok);
      link();
    });
    window.addEventListener("hashchange", link);
    return () => {
      live = false;
      window.removeEventListener("hashchange", link);
    };
  }, []);

  const run = async (f: () => Promise<string | void>) => {
    setBusy(true);
    setErr("");
    try {
      setErr((await f()) || "");
    } catch {
      setErr(s.failed);
    }
    setBusy(false);
  };
  const join = () =>
    run(async () => {
      const r = await joinAccount(text);
      if (r !== "ok") return s[r];
      setText("");
      setMode("start");
      setFresh("");
    });

  const error = err && <p role="alert" className="text-sm font-medium text-err">{err}</p>;
  let body: React.ReactNode;

  if (mode === "link") {
    body = (
      <>
        <h3 className="text-lg font-bold">{s.linkTitle}</h3>
        <p className="max-w-[62ch] text-[15px] leading-relaxed">{s.linkText}</p>
        {sync.key && <p className="max-w-[62ch] text-[15px] leading-relaxed font-medium text-warn">{s.replaces}</p>}
        <p className="max-w-[62ch] text-sm text-muted">{s.joinHint}</p>
        {error}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy} onClick={join}>{s.connect}</Button>
          <Button disabled={busy} onClick={() => (setMode("start"), setText(""), setErr(""))}>{s.cancel}</Button>
        </div>
      </>
    );
  } else if (sync.key) {
    body = (
      <>
        <div className="flex flex-wrap items-center gap-3">
          <ShieldCheck size={20} aria-hidden className="text-ok" />
          <p role="status" className="mr-auto text-[15px] font-medium">{statusText(sync, lang)}</p>
          {sync.status !== "gone" && <Button size="sm" disabled={busy || sync.status === "syncing"} onClick={() => syncNow()}><RefreshCw size={15} aria-hidden />{s.sync}</Button>}
        </div>
        {sync.status !== "gone" && <KeyCard key={sync.key + fresh} value={sync.key} fresh={fresh} onSaved={() => setFresh("")} />}
        {error}
        <div className="grid gap-4 border-t border-line pt-5 sm:grid-cols-[1fr_auto] sm:items-center">
          {sync.status !== "gone" && (
            <>
              <p className="text-sm leading-relaxed text-muted">{s.renewHint}</p>
              <DangerButton icon={<KeyRound size={16} aria-hidden />} label={s.renew} sure={s.sure} onConfirm={() => run(async () => ((await renewKey()) ? setFresh("renewed") : s.failed))} />
              <p className="text-sm leading-relaxed text-muted">{s.delHint}</p>
              <DangerButton label={s.del} sure={s.sure} onConfirm={() => run(async () => ((await deleteAccount()) ? undefined : s.failed))} />
            </>
          )}
          <Button size="sm" className="sm:col-start-2" onClick={() => disconnect()}>{s.disconnect}</Button>
        </div>
      </>
    );
  } else if (available === false) {
    body = <p className="text-[15px] text-muted">{s.unavailable}</p>;
  } else {
    body = (
      <>
        <p className="max-w-[62ch] text-[15px] leading-relaxed">
          {s.what} <Link href={pageHref(lang, "privacy")} className="font-semibold text-primary underline underline-offset-4">{s.privacy}</Link>
        </p>
        {mode === "join" ? (
          <form
            className="flex max-w-[460px] flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              join();
            }}
          >
            {/* Lets password managers fill in the saved key. */}
            <input type="text" name="username" autoComplete="username" value="plumari" readOnly hidden />
            <Field label={s.keyLabel} htmlFor="account-key" hint={s.joinHint}>
              <Input id="account-key" name="password" type="password" autoComplete="current-password" autoFocus spellCheck={false} className="font-mono" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!!err} />
            </Field>
            {error}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" type="submit" disabled={busy || !text.trim()}>{s.connect}</Button>
              <Button type="button" onClick={() => (setMode("start"), setErr(""), setText(""))}>{s.cancel}</Button>
            </div>
          </form>
        ) : (
          <>
            {error}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={busy || available === null || !sync.ready} onClick={() => run(async () => (await createAccount(), setFresh("new")))}><KeyRound size={16} aria-hidden />{s.create}</Button>
              <Button disabled={busy || available === null} onClick={() => (setMode("join"), setErr(""))}>{s.join}</Button>
            </div>
          </>
        )}
      </>
    );
  }
  return <div ref={box} className="flex flex-col gap-5">{body}</div>;
}

type PwCredential = new (d: { id: string; password: string; name?: string }) => Credential;

function KeyCard({ value, fresh, onSaved }: { value: string; fresh: "" | "new" | "renewed"; onSaved: () => void }) {
  const { lang } = useLang();
  const s = AS[lang];
  const [open, setOpen] = useState(!!fresh);
  const [qr, setQr] = useState("");
  const url = () => `${window.location.origin}${pageHref(lang, "profile")}`;
  useEffect(() => {
    if (!open) return;
    let live = true;
    QRCode.toString(`${window.location.origin}${pageHref(lang, "profile")}#connect=${value}`, { type: "svg", margin: 2, errorCorrectionLevel: "M" }).then((x) => live && setQr(x));
    return () => {
      live = false;
    };
  }, [open, value, lang]);
  const Pw = typeof window !== "undefined" ? (window as unknown as { PasswordCredential?: PwCredential }).PasswordCredential : undefined;

  if (!open) return <div><Button size="sm" onClick={() => setOpen(true)}><KeyRound size={15} aria-hidden />{s.show}</Button></div>;
  return (
    <div className="grid gap-6 rounded-md border border-primary/40 bg-primary-soft p-5 sm:grid-cols-[1fr_168px]">
      <div className="flex min-w-0 flex-col gap-3">
        <h3 className="text-lg font-bold">{fresh ? s.saveNow : s.keyLabel}</h3>
        {fresh === "renewed" && <p className="text-[15px] font-medium">{s.renewed}</p>}
        <p className="text-[15px] leading-relaxed">{s.saveText}</p>
        <code className="rounded-sm border border-line bg-surface px-3 py-2.5 font-mono text-[15px] leading-relaxed font-semibold break-words select-all">{value}</code>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={value} label={s.copy} size="sm" variant="secondary" />
          <Button size="sm" onClick={() => downloadText(s.fileText(value, url()), "plumari-key.txt", "text/plain")}><Download size={15} aria-hidden />{s.download}</Button>
          {Pw && <Button size="sm" onClick={() => navigator.credentials.store(new Pw({ id: "plumari", password: value, name: "plumari" })).catch(() => {})}><KeyRound size={15} aria-hidden />{s.manager}</Button>}
        </div>
        <div><Button size="sm" variant={fresh ? "primary" : "ghost"} onClick={() => (setOpen(false), onSaved())}>{fresh ? s.saved : s.hide}</Button></div>
      </div>
      <div className="flex flex-col gap-2">
        <div aria-hidden className="size-[168px] overflow-hidden rounded-sm bg-white [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="text-[13px] leading-snug text-muted">{s.qr}</p>
      </div>
    </div>
  );
}
