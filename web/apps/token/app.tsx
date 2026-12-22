"use client";

import { useEffect, useMemo, useState } from "react";
import { KeyRound } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { ErrorNote, Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { AppFrame, isText, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { ALGS, claims, newKey, parse, sign, status, verify, type Alg } from "./lib";
import { S } from "./strings";

/**
 * plumari token: read a JWT with every claim explained, check its signature, sign new tokens.
 * Keys and secrets stay in memory only: never in the document, its versions or share links.
 */
type Mode = "decode" | "sign";
type St = { mode: Mode; token: string; alg: Alg; payload: string };
const APP = "token";
const SAMPLE = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const initial = (mode: Mode = "decode"): St => ({ mode, token: SAMPLE, alg: "HS256", payload: JSON.stringify({ sub: "1234", name: "Anna", role: "admin" }, null, 2) });

export default function TokenApp({ mode = "decode" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, ["decode", "sign"] as const, "decode");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(entry);
      return { mode: oneOf(o.mode, ["decode", "sign"] as const, d.mode), token: typeof o.token === "string" ? o.token : d.token, alg: oneOf(o.alg, ALGS, d.alg), payload: typeof o.payload === "string" ? o.payload : d.payload };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);

  const [key, setKey] = useState(entry === "decode" ? "your-256-bit-secret" : "");
  const [pub, setPub] = useState("");
  const [b64, setB64] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const parsed = useMemo(() => parse(st.token), [st.token]);
  const [check, setCheck] = useState<{ for: string; r: Awaited<ReturnType<typeof verify>> } | null>(null);
  const checkKey = `${st.token}|${key}|${b64}`;
  useEffect(() => {
    if (st.mode !== "decode" || !key.trim() || parsed.error) return;
    let live = true;
    verify(st.token, key, b64).then((r) => live && setCheck({ for: checkKey, r }));
    return () => {
      live = false;
    };
  }, [st.mode, st.token, key, b64, parsed.error, checkKey]);

  const payloadObj = useMemo(() => {
    try {
      const v = JSON.parse(st.payload);
      return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }, [st.payload]);
  const [made, setMade] = useState<{ for: string; token?: string; err?: string } | null>(null);
  const signKey = `${st.alg}|${st.payload}|${key}|${b64}`;
  useEffect(() => {
    if (st.mode !== "sign" || !key.trim() || !payloadObj) return;
    let live = true;
    sign(st.alg, payloadObj, key, b64).then((token) => live && setMade({ for: signKey, token }), () => live && setMade({ for: signKey, err: s.badKey }));
    return () => {
      live = false;
    };
  }, [st.mode, st.alg, payloadObj, key, b64, signKey, s]);

  const genKey = async () => {
    const k = await newKey(st.alg);
    setKey(k.priv);
    setPub(k.pub);
    setB64(st.alg.startsWith("HS"));
  };
  const addClaims = (secs: number) => {
    try {
      const p = JSON.parse(st.payload);
      const t = Math.floor(Date.now() / 1000);
      patch({ payload: JSON.stringify({ ...p, iat: t, exp: t + secs }, null, 2) });
    } catch {}
  };

  const onOpen = (f: FileIn) => {
    if (isText(f.mime, f.name)) docs.store.newDoc({ ...st, mode: "decode", token: f.text.trim() }, f.name);
  };
  const dt = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
  const rel = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  const ago = (d: Date) => {
    const m = Math.round((d.getTime() - now) / 60000);
    return Math.abs(m) < 90 ? rel.format(m, "minute") : Math.abs(m) < 48 * 60 ? rel.format(Math.round(m / 60), "hour") : rel.format(Math.round(m / 1440), "day");
  };
  const alg = !parsed.error ? String(parsed.header.alg ?? "") : "";
  const symmetric = st.mode === "sign" ? st.alg.startsWith("HS") : alg.startsWith("HS");
  const stat = !parsed.error ? status(parsed.payload, now) : null;
  const signed = !payloadObj ? { err: s.badJson, token: undefined } : made?.for === signKey ? made : null;

  const keyField = (
    <Panel title={symmetric ? s.secret : st.mode === "sign" ? s.privKey : s.pubKey} titleFor="tk-key"
      actions={st.mode === "sign" ? <Button size="sm" variant="ghost" onClick={genKey}><KeyRound size={16} aria-hidden />{s.genKey}</Button> : null}>
      <div className="flex flex-col gap-2 p-3">
        <textarea id="tk-key" value={key} onChange={(e) => setKey(e.target.value)} spellCheck={false} autoComplete="off" placeholder={symmetric ? s.secretHint : s.pemHint}
          className="code-area block h-[110px] w-full resize-y rounded-md border border-control bg-surface p-3 outline-none" />
        {symmetric && <Checkbox label={s.b64} checked={b64} onChange={(e) => setB64(e.target.checked)} />}
        {pub && st.mode === "sign" && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between"><span className="text-[13px] font-semibold">{s.pubKey}</span><CopyButton size="sm" variant="ghost" text={pub} /></div>
            <pre tabIndex={0} className="code-area max-h-[90px] overflow-auto rounded-md bg-surface-2 p-2 text-[12px]">{pub}</pre>
          </div>
        )}
        <p className="text-[12px] text-muted">{s.keyNote}</p>
      </div>
    </Panel>
  );

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/plain"]}
      onOpen={onOpen}
      shareSettings={() => ({ mode: st.mode, alg: st.alg })}
      toTray={() => (st.mode === "decode" && !parsed.error ? { name: "token.json", mime: "application/json", text: JSON.stringify({ header: parsed.header, payload: parsed.payload }, null, 2) } : signed?.token ? { name: "token.txt", mime: "text/plain", text: signed.token } : null)}
      next={st.mode === "decode" && !parsed.error ? "json" : null}
      autoTitle={(x) => (x.mode === "sign" ? `${S[lang].modes.sign} ${x.alg}` : S[lang].modes.decode)}
      commands={[
        { id: "mode-decode", label: `${s.mode}: ${s.modes.decode}`, run: () => patch({ mode: "decode" }) },
        { id: "mode-sign", label: `${s.mode}: ${s.modes.sign}`, run: () => patch({ mode: "sign" }) },
        { id: "gen-key", label: s.genKey, run: genKey },
      ]}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={[{ value: "decode", label: s.modes.decode }, { value: "sign", label: s.modes.sign }]} className="self-start" />

        {st.mode === "decode" ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              <Panel title={s.token} titleFor="tk-in">
                <textarea id="tk-in" value={st.token} onChange={(e) => patch({ token: e.target.value }, "token")} spellCheck={false}
                  className="code-area block h-[180px] w-full resize-y bg-surface p-4 break-all outline-none" />
              </Panel>
              {keyField}
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              {parsed.error ? <ErrorNote>{s.errors[parsed.error]}</ErrorNote> : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    {stat && <Badge tone={stat === "valid" ? "ok" : stat === "noExp" ? "warn" : "err"}>{s.status[stat]}</Badge>}
                    {key.trim() && check?.for === checkKey && <Badge tone={check.r === "ok" ? "ok" : "err"}>{s.verify[check.r]}</Badge>}
                    {alg === "none" && <Badge tone="err">{s.algNone}</Badge>}
                  </div>
                  <Panel kind="output" title={s.payload} actions={<CopyButton size="sm" text={JSON.stringify(parsed.payload, null, 2)} />}>
                    <table className="w-full text-left text-[13px]">
                      <tbody>
                        {claims(parsed.payload).map((c) => (
                          <tr key={c.key} className="border-b border-line align-top last:border-0">
                            <th className="w-[38%] px-4 py-2 font-semibold">
                              <code className="font-mono">{c.key}</code>
                              {s.claims[c.key as keyof typeof s.claims] && <span className="block text-[12px] font-normal text-muted">{s.claims[c.key as keyof typeof s.claims]}</span>}
                            </th>
                            <td className="px-4 py-2 font-mono break-all">
                              {typeof c.value === "object" ? JSON.stringify(c.value) : String(c.value)}
                              {c.time && <span className={cn("block font-sans text-[12px]", c.key === "exp" && c.time.getTime() < now ? "text-err" : "text-muted")}>{dt.format(c.time)}, {ago(c.time)}</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Panel>
                  <Panel title={s.header} actions={<CopyButton size="sm" variant="ghost" text={JSON.stringify(parsed.header, null, 2)} />}>
                    <pre tabIndex={0} className="code-area overflow-auto p-4">{JSON.stringify(parsed.header, null, 2)}</pre>
                  </Panel>
                </>
              )}
            </div>
          </div>
        ) : (
          <>
            <Toolbar>
              <label className="flex items-center gap-2 text-sm">{s.alg}
                <Select value={st.alg} onChange={(e) => (patch({ alg: e.target.value as Alg }), setKey(""), setPub(""))} className="h-9 w-auto">{ALGS.map((a) => <option key={a}>{a}</option>)}</Select>
              </label>
              <Button size="sm" variant="ghost" onClick={() => addClaims(3600)}>{s.valid1h}</Button>
              <Button size="sm" variant="ghost" onClick={() => addClaims(86400)}>{s.valid1d}</Button>
            </Toolbar>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-4">
                <Panel title={s.payload} titleFor="tk-payload">
                  <textarea id="tk-payload" value={st.payload} onChange={(e) => patch({ payload: e.target.value }, "payload")} spellCheck={false}
                    className="code-area block h-[200px] w-full resize-y bg-surface p-4 outline-none" />
                </Panel>
                {keyField}
              </div>
              <Panel kind="output" title={s.token} actions={signed?.token ? <CopyButton size="sm" text={signed.token} /> : null}>
                <div className="p-4">
                  {!key.trim() ? <p className="text-sm text-muted">{s.needKey}</p> : signed?.err ? <ErrorNote>{signed.err}</ErrorNote> : (
                    <p className="font-mono text-[13px] break-all">
                      {(signed?.token ?? "").split(".").map((part, i) => <span key={i} className={["text-err", "text-primary", "text-ok"][i]}>{i ? "." : ""}{part}</span>)}
                    </p>
                  )}
                </div>
              </Panel>
            </div>
          </>
        )}
      </div>
    </AppFrame>
  );
}
