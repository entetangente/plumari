import { toolById, toolHref } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { resolve } from "@/platform/content";
import { startFlow } from "@/platform/flows";
import { handOff, type Handoff } from "@/platform/handoff";
import type { Target } from "~/catcher";
import { AREAS, taskById } from "@/platform/areas";
import { areaHref, startTask } from "@/platform/areas-view";
import { askHelp } from "~/help";
import { push } from "~/router";

/** Opens a tool and hands it the content. */
export function openTarget(t: Target, lang: Locale) {
  if (t.tool === "help") {
    askHelp(t.text);
    return push(`/${lang}/help`);
  }
  if (t.tool === "settings") return push(`/${lang}/settings`);
  const area = AREAS.find((a) => t.tool === `area:${a.id}`);
  if (area) return push(areaHref(lang, area));
  // "task:wifi": a task from an area, which brings its own settings.
  const task = t.tool.startsWith("task:") ? taskById(t.tool.slice(5)) : undefined;
  if (task) return push(startTask(task, lang));
  const tool = toolById(t.tool);
  if (!tool) return;
  const app = resolve({ tool: t.tool, mode: t.mode, label: { de: "", en: "" } }, lang)?.app ?? `tool:${t.tool}`;
  const content: Handoff[] = t.files.length
    ? t.files.map((f) => ({ app, name: f.name, mime: f.type, text: "", blob: f, mode: t.mode, fresh: true }))
    : t.text
      ? [{ app, name: "", mime: t.mime, text: t.text, mode: t.mode }]
      : [];
  if (t.flow) startFlow(t.flow, content);
  else if (content.length) handOff(content);
  push(toolHref(lang, tool));
}
