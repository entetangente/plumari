"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Popover } from "radix-ui";
import { ShieldCheck, ShieldAlert, WifiOff } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { formatBytes } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { getNet, getNetServer, installNetworkGuard, setNetworkLock, subscribeNet } from "./network";

const T = {
  en: {
    sent: (b: string) => `${b} sent`,
    title: "What this page sent",
    lead: "plumari measures this live on your device. It counts every request that could carry your data: uploads, form data, beacons, and anything sent to another website.",
    rows: { sent: "Requests with your data", bytes: "Data sent", loaded: "Files loaded from plumari (program code, no data from you)", sync: "Encrypted settings sync", blocked: "Blocked by the lock" },
    lock: "Lock the network for plumari",
    lockOn: "Locked. Requests that could carry data are refused, by this page and by the offline worker. Switch off to allow them again.",
    lockOff: "Switch on to prove it: the apps keep working without any network access.",
    noWorker: "Reload the page once so the offline worker can enforce the lock too.",
    locked: "Network locked",
  },
  de: {
    sent: (b: string) => `${b} gesendet`,
    title: "Was diese Seite gesendet hat",
    lead: "plumari misst das live auf deinem Gerät. Gezählt wird jede Anfrage, die deine Daten enthalten könnte: Uploads, Formulardaten, Beacons und alles, was an eine andere Website geht.",
    rows: { sent: "Anfragen mit deinen Daten", bytes: "Gesendete Daten", loaded: "Von plumari geladene Dateien (Programmcode, keine Daten von dir)", sync: "Verschlüsselte Einstellungs-Synchronisierung", blocked: "Von der Sperre abgewiesen" },
    lock: "Netz für plumari sperren",
    lockOn: "Gesperrt. Anfragen, die Daten enthalten könnten, werden abgewiesen, von dieser Seite und vom Offline-Worker. Zum Erlauben wieder ausschalten.",
    lockOff: "Einschalten und selbst prüfen: Die Apps arbeiten ohne jeden Netzzugang weiter.",
    noWorker: "Lade die Seite einmal neu, damit auch der Offline-Worker die Sperre durchsetzt.",
    locked: "Netz gesperrt",
  },
};

/** Live badge in the tool header: bytes this page sent, with details and the network lock. */
export function PrivacyMeter() {
  const { lang } = useLang();
  const s = T[lang];
  useEffect(() => installNetworkGuard(), []);
  const n = useSyncExternalStore(subscribeNet, getNet, getNetServer);
  const clean = n.sent === 0;
  const f = new Intl.NumberFormat(lang);
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={cn("inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-surface px-3 text-sm font-medium tabular-nums hover:ring-1 hover:ring-line", clean ? "text-ok" : "text-warn")}
        >
          {n.locked ? <WifiOff size={16} aria-hidden /> : clean ? <ShieldCheck size={16} aria-hidden /> : <ShieldAlert size={16} aria-hidden />}
          {n.locked ? s.locked : s.sent(n.bytes ? formatBytes(n.bytes, lang) : "0 Bytes")}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} className="menu-pop z-50 flex w-[360px] max-w-[calc(100vw-24px)] flex-col gap-3 rounded-md border border-line bg-surface p-4 shadow-lg">
          <p className="text-[15px] font-semibold">{s.title}</p>
          <p className="text-[13px] leading-snug text-muted">{s.lead}</p>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
            <dt>{s.rows.sent}</dt><dd className="text-right font-mono tabular-nums">{f.format(n.sent)}</dd>
            <dt>{s.rows.bytes}</dt><dd className="text-right font-mono tabular-nums">{formatBytes(n.bytes, lang)}</dd>
            {n.sync > 0 && (<><dt>{s.rows.sync}</dt><dd className="text-right font-mono tabular-nums">{f.format(n.sync)}, {formatBytes(n.syncBytes, lang)}</dd></>)}
            {n.blocked > 0 && (<><dt>{s.rows.blocked}</dt><dd className="text-right font-mono tabular-nums">{f.format(n.blocked)}</dd></>)}
            <dt className="text-muted">{s.rows.loaded}</dt><dd className="text-right font-mono text-muted tabular-nums">{f.format(n.loaded)}</dd>
          </dl>
          <label className="flex cursor-pointer items-start gap-3 rounded-sm border border-line p-3">
            <input type="checkbox" role="switch" checked={n.locked} onChange={(e) => setNetworkLock(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span className="flex flex-col gap-1">
              <span className="text-sm font-semibold">{s.lock}</span>
              <span className="text-[13px] leading-snug text-muted">{n.locked ? s.lockOn : s.lockOff}</span>
              {n.locked && !n.controlled && <span className="text-[13px] leading-snug text-warn">{s.noWorker}</span>}
            </span>
          </label>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
