"use client";

import { pageHref } from "@/lib/slugs";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { Check, Database, SlidersHorizontal } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { cn } from "@/lib/utils";
import { useSync } from "../sync/engine";
import { PersonalFeather } from "./personal-feather";
import { switchProfile, useProfiles } from "./profiles";
import { statusText } from "./account-strings";

const T = {
  en: { label: "My plumari", standard: "Standard", mine: "Set up my plumari", data: "Your data", profiles: "Profiles", local: "Only on this device" },
  de: { label: "Mein plumari", standard: "Standard", mine: "Mein plumari einrichten", data: "Deine Daten", profiles: "Profile", local: "Nur auf diesem Gerät" },
};
const item = "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-sm px-3 text-[15px] outline-none data-[highlighted]:bg-surface-2";

export function ProfileMenu({ bare = false }: { bare?: boolean }) {
  const { lang } = useLang();
  const s = T[lang];
  const { list, active } = useProfiles();
  const sync = useSync();
  const trouble = ["gone", "error", "newer", "full"].includes(sync.status);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger aria-label={active.name ? `${s.label}: ${active.name}` : s.label} title={s.label} className={cn("relative inline-flex items-center justify-center text-ink transition-colors hover:bg-surface-2", bare ? "size-11 rounded-sm" : "size-10 rounded-[10px] border border-line bg-surface hover:border-line-strong")}>
        <PersonalFeather size={24} plain />
        {trouble && <span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-err" />}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="menu-pop z-50 w-[260px] rounded-md border border-line bg-surface p-1.5 shadow-lg">
          {list.length > 1 && (
            <>
              <DropdownMenu.RadioGroup value={active.id} onValueChange={switchProfile} aria-label={s.profiles}>
                {list.map((p) => (
                  <DropdownMenu.RadioItem key={p.id} value={p.id} data-cat={p.cat} className={item}>
                    <span aria-hidden className="size-2.5 rounded-full bg-cat-solid" />
                    <span className="min-w-0 flex-1 truncate font-medium">{p.name || s.standard}</span>
                    <DropdownMenu.ItemIndicator><Check size={16} aria-hidden /></DropdownMenu.ItemIndicator>
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
              <DropdownMenu.Separator className="my-1.5 h-px bg-line" />
            </>
          )}
          <DropdownMenu.Item asChild><Link href={pageHref(lang, "profile")} className={item}><SlidersHorizontal size={17} aria-hidden className="text-muted" />{s.mine}</Link></DropdownMenu.Item>
          <DropdownMenu.Item asChild><Link href={pageHref(lang, "data")} className={item}><Database size={17} aria-hidden className="text-muted" />{s.data}</Link></DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1.5 h-px bg-line" />
          <DropdownMenu.Item asChild>
            <Link href={`${pageHref(lang, "profile")}#account`} className="block rounded-sm px-3 py-2 text-[13px] leading-snug text-muted outline-none data-[highlighted]:bg-surface-2">
              {sync.key ? statusText(sync, lang) : s.local}
            </Link>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
