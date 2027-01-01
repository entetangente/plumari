import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { linux, native } from "~/native";
import { readItem, type Item } from "~/opened";

/**
 * On Linux the web view keeps dropped and pasted files from every page (webkit.org/b/271957). plumari gets
 * them from the system instead and sends the same events again, this time with the files in them. So every
 * field of every tool works as on the other systems, without knowing about this.
 */
export function startHand() {
  if (!native || !linux) return;
  let dragging = false;
  void getCurrentWebviewWindow().listen<boolean>("hand", ({ payload }) => void (dragging = payload)).catch(() => {});

  const pack = (files: File[]) => {
    const data = new DataTransfer();
    for (const f of files) data.items.add(f);
    return data;
  };
  const files = async (items: Item[]) => {
    const list: File[] = [];
    for (const x of items) await readItem(x).then((f) => list.push(f), () => {});
    return list;
  };
  const at = (e: Event) => (e.target instanceof Node && e.target.isConnected ? e.target : document.body);

  const drag = (e: DragEvent) => {
    if (!dragging || !e.isTrusted) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    const again = (data: DataTransfer) =>
      at(e).dispatchEvent(new DragEvent(e.type, { bubbles: true, cancelable: true, composed: true, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, relatedTarget: e.relatedTarget, dataTransfer: data }));
    // Until it is let go, a page may only know that it is a file.
    if (e.type !== "drop") return void again(pack([new File([], "file")]));
    dragging = false;
    void invoke<Item[]>("hand_dropped").then(files).then((list) => again(pack(list)));
  };
  for (const k of ["dragenter", "dragover", "dragleave", "drop"] as const) window.addEventListener(k, drag, true);

  window.addEventListener(
    "paste",
    (e) => {
      const data = e.clipboardData;
      if (!e.isTrusted || !data || data.files.length) return;
      const text = data.getData("text/plain");
      // Copied text is left alone. Files come as a list without any text, pictures without anything.
      if (text && !data.types.includes("text/uri-list")) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      const again = (to: DataTransfer) => at(e).dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, composed: true, clipboardData: to }));
      void (async () => {
        const list = await files(await invoke<Item[]>("hand_pasted"));
        if (!list.length) {
          const png = await invoke<ArrayBuffer>("hand_picture");
          if (png.byteLength) list.push(new File([png], "image.png", { type: "image/png" }));
        }
        if (list.length) return void again(pack(list));
        const words = text || (await navigator.clipboard.readText().catch(() => ""));
        if (!words) return;
        const to = new DataTransfer();
        to.setData("text/plain", words);
        if (again(to)) document.execCommand("insertText", false, words);
      })().catch(() => {});
    },
    true,
  );
}
