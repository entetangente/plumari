"use client";

import { Component, useState } from "react";
import { Download, RotateCcw, Trash2 } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { downloadText } from "@/lib/utils";
import { serializeDocs } from "./backup";
import type { Doc } from "./documents";
import { idb, idbAvailable } from "./idb";
import { readPref } from "./prefs";

/**
 * When an app crashes, the rest of the page stays and nothing is lost: retry, save the documents of
 * this app as a file, or remove only the document that caused it.
 */
const T = {
  en: {
    title: "This app ran into an error",
    text: "The rest of the page still works, and your saved documents are still on this device.",
    retry: "Try again",
    save: "Save documents as a file",
    drop: "Remove the open document",
    sure: "Really remove it?",
  },
  de: {
    title: "In dieser App ist ein Fehler aufgetreten",
    text: "Der Rest der Seite funktioniert weiter, und deine gespeicherten Dokumente sind noch auf diesem Gerät.",
    retry: "Erneut versuchen",
    save: "Dokumente als Datei sichern",
    drop: "Geöffnetes Dokument entfernen",
    sure: "Wirklich entfernen?",
  },
};

export class AppErrorBoundary extends Component<{ app?: string; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <Crashed app={this.props.app} retry={() => this.setState({ failed: false })} />;
  }
}

function Crashed({ app, retry }: { app?: string; retry: () => void }) {
  const { lang } = useLang();
  const s = T[lang];
  const [armed, setArmed] = useState(false);
  const load = async () => (app && idbAvailable() ? await idb.byIndex<Doc<unknown>>("docs", "app", app).catch(() => []) : []);
  const save = async () => downloadText(await serializeDocs(await load()), `plumari-${app}.json`, "application/json");
  const drop = async () => {
    if (!armed) return setArmed(true);
    const docs = (await load()).sort((a, b) => a.n - b.n);
    const id = readPref<string>(`active:${app}`, "");
    const bad = docs.find((d) => d.id === id) ?? docs[0];
    if (bad) await idb.del("docs", bad.id);
    retry();
  };
  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-md border border-err/30 bg-surface p-6">
      <div>
        <h2 className="text-lg font-bold">{s.title}</h2>
        <p className="mt-1 text-[15px] text-muted">{s.text}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={retry}><RotateCcw size={16} aria-hidden />{s.retry}</Button>
        {app && <Button onClick={save}><Download size={16} aria-hidden />{s.save}</Button>}
        {app && <Button className="text-err" onClick={drop}><Trash2 size={16} aria-hidden />{armed ? s.sure : s.drop}</Button>}
      </div>
    </div>
  );
}
