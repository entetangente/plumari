"use client";

import { pageHref } from "@/lib/slugs";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/components/providers/lang";
import { toolById, toolHref } from "@/lib/catalog";
import { useCommands, type Command } from "../commands";
import { onPrefChange } from "../prefs";
import { startSync } from "../sync/engine";
import { migrateTheme, useKeys } from "./model";
import { switchProfile, useProfiles } from "./profiles";

const T = {
  en: { open: (n: string) => `Open ${n}`, mine: "My plumari", profile: (n: string) => `Switch to profile “${n || "Standard"}”` },
  de: { open: (n: string) => `${n} öffnen`, mine: "Mein plumari", profile: (n: string) => `Zu Profil „${n || "Standard"}“ wechseln` },
};

/** Makes the personal profile take effect on every page: look, own shortcuts, profile switch, sync. */
export function ProfileRuntime() {
  const { lang } = useLang();
  const router = useRouter();
  const s = T[lang];
  const [keys] = useKeys();
  const { list, active } = useProfiles();

  useEffect(() => {
    migrateTheme();
    const apply = () => window.__plumari?.();
    apply();
    const off = onPrefChange((k) => (k === null || k === "look" || k === "home") && apply());
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    startSync();
    return () => {
      off();
      mq.removeEventListener("change", apply);
    };
  }, []);

  const cmds: Command[] = [
    ...Object.entries(keys.open ?? {}).flatMap(([id, k]) => {
      const t = toolById(id);
      return t && k ? [{ id: `open-${id}`, label: s.open(t.name[lang]), keys: k, run: () => router.push(toolHref(lang, t)) }] : [];
    }),
    ...list.filter((p) => p.id !== active.id).map((p) => ({ id: `profile-${p.id}`, label: s.profile(p.name), run: () => switchProfile(p.id) })),
    { id: "my-plumari", label: s.mine, run: () => router.push(pageHref(lang, "profile")) },
  ];
  useCommands(cmds, "site");
  return null;
}
