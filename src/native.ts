import { invoke, isTauri } from "@tauri-apps/api/core";
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";

/** Everything the app asks the system for goes through here. In a plain browser it falls back, for development. */
export const native = isTauri();
/** Windows and Linux: the app draws the window buttons itself. */
export const windows = native && !/Mac/.test(navigator.platform);
export const linux = /Linux/.test(navigator.platform);

/** Small sign that something worked. The bird answers it. */
export type Mood = "happy" | "saved";
export const BIRD = "plumari:bird";
export const cheer = (mood: Mood, detail?: { path?: string; name?: string }) => window.dispatchEvent(new CustomEvent(BIRD, { detail: { mood, ...detail } }));

export async function clipboardText(): Promise<string> {
  try {
    return (native ? await readText() : await navigator.clipboard.readText()) ?? "";
  } catch {
    return ""; // empty, a picture, or not allowed
  }
}

const CHUNK = 4 * 1024 * 1024;
async function save(blob: Blob, name: string) {
  const id = await invoke<number>("save_begin", { name });
  try {
    for (let at = 0; at < blob.size; at += CHUNK) {
      await invoke("save_chunk", new Uint8Array(await blob.slice(at, at + CHUNK).arrayBuffer()), { headers: { "x-save-id": String(id) } });
    }
    const path = await invoke<string>("save_end", { id });
    cheer("saved", { path, name: path.split(/[\\/]/).pop() });
  } catch (e) {
    await invoke("save_cancel", { id }).catch(() => {});
    throw e;
  }
}

/** The tools were written for a browser. Copying and saving are handed to the system instead. */
export function installBridge() {
  if (!native) return;
  // A program is not a web page: no reloading by key, and the page menu only where text can be edited or copied.
  window.addEventListener("keydown", (e) => {
    if (e.key === "F5" || e.key === "F7" || ((e.ctrlKey || e.metaKey) && !e.altKey && /^[rpgju]$/i.test(e.key) && !e.defaultPrevented)) e.preventDefault();
  });
  window.addEventListener("contextmenu", (e) => {
    const t = e.target as HTMLElement;
    if (!t.closest?.("input, textarea, [contenteditable]") && !String(getSelection())) e.preventDefault();
  });
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: Object.assign(Object.create(navigator.clipboard ?? null), {
      readText: () => readText(),
      writeText: async (t: string) => {
        await writeText(t);
        cheer("happy");
      },
      write: async (items: ClipboardItem[]) => {
        if (items.length !== 1 || !items[0].types.includes("image/png")) return Clipboard.prototype.write.call(webClipboard, items);
        // The web view would drop the resolution, so the picture goes through the system.
        const png = await items[0].getType("image/png");
        await invoke("copy_picture", new Uint8Array(await png.arrayBuffer()));
        cheer("happy");
      },
    }),
  });

  // The study timer asks for this like a web page does. The message comes from the system.
  class SystemNotification {
    static permission: NotificationPermission = "default";
    static async requestPermission() {
      return (SystemNotification.permission = await invoke<NotificationPermission>("notify_allowed", { ask: true }));
    }
    constructor(title: string, o?: NotificationOptions) {
      void invoke("notify", { title, body: o?.body ?? "" }).catch(() => {});
    }
  }
  Object.defineProperty(window, "Notification", { configurable: true, value: SystemNotification });
  void invoke<NotificationPermission>("notify_allowed", { ask: false }).then((p) => (SystemNotification.permission = p), () => {});

  const blobs = new Map<string, Blob>();
  const create = URL.createObjectURL.bind(URL);
  const revoke = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (o: Blob | MediaSource) => {
    const url = create(o);
    if (o instanceof Blob) blobs.set(url, o);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    blobs.delete(url);
    revoke(url);
  };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    const blob = this.hasAttribute("download") ? blobs.get(this.href) : undefined;
    if (!blob) return click.call(this);
    save(blob, this.download || "plumari").catch((e) => window.dispatchEvent(new CustomEvent("plumari:save-failed", { detail: String(e) })));
  };
  document.addEventListener(
    "click",
    (e) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[download]") as HTMLAnchorElement | null;
      if (!a || !blobs.has(a.href)) return;
      e.preventDefault();
      a.click();
    },
    true,
  );
}
const webClipboard = navigator.clipboard;

export const reveal = (path: string) => invoke("reveal", { path });
/** Lets the main window appear, once there is something to see. */
let nowShown = () => {};
/** Settles once the window is on screen. The start animation waits for it, so nobody misses the beginning. */
export const shown = new Promise<void>((r) => (nowShown = r));
export const ready = () => void (native ? invoke("ready") : Promise.resolve()).catch(() => {}).then(() => setTimeout(nowShown, windows ? 180 : 0));
export const hideQuick = () => (native ? invoke("hide_quick") : Promise.resolve());
export const openInMain = (payload: Handover) => invoke("open_in_main", { payload });
/** Returns null when it worked, else the reason. */
export async function setShortcut(keys: string): Promise<string | null> {
  if (!native) return null;
  try {
    await invoke("set_shortcut", { keys });
    return null;
  } catch (e) {
    return String(e);
  }
}
export const setTrayLabels = (quick: string, open: string, quit: string) => (native ? invoke("set_labels", { quick, open, quit }) : Promise.resolve());

/** What the quick window passes to the main window. */
export type Handover = { tool: string; mode?: string | null; text?: string | null; mime?: string | null; /** Files wait under this name, see parcel.ts. */ parcel?: string | null };
