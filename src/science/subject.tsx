import { useState } from "react";
import { useLang } from "@/components/providers/lang";
import { Segmented } from "@/components/ui/segmented";
import { Calculator } from "@/apps/science/calculator";
import { Constants } from "@/apps/science/constants-view";
import { useKept } from "@/apps/science/format";
import { Formulas } from "@/apps/science/formulas-view";
import { Reaction } from "@/apps/science/reaction-view";
import { UnitCheck } from "@/apps/science/unit-check";
import { ConvertView, pickQuantity, type Pick } from "@/apps/units/convert-view";
import { SUBJECTS, TABS, type SubjectId, type Tab } from "~/science/subjects";

const last = new Map<SubjectId, Tab>();
/** Recipes, screens and fuel have their place in the converter outside. */
const QUANTITIES = ["temp", "pressure", "length", "mass", "volume", "area", "time", "speed", "force", "energy", "power", "density", "angle"];

/** One subject: its name, its tabs, and nothing else. */
export default function SubjectPage({ id, start }: { id: SubjectId; start?: Tab }) {
  const { lang } = useLang();
  const { name, tabs } = SUBJECTS.find((x) => x.id === id)!;
  const [tab, setTab] = useState<Tab>(() => (start && tabs.includes(start) ? start : (last.get(id) ?? tabs[0])));
  last.set(id, tab);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex min-h-11 flex-wrap items-center gap-x-6 gap-y-3">
        <h1 className="text-[23px] font-bold">{name[lang]}</h1>
        {tabs.length > 1 && <Segmented label={name[lang]} value={tab} onChange={setTab} options={tabs.map((value) => ({ value, label: TABS[value][lang] }))} />}
      </div>
      {tab === "formulas" ? <Formulas key={id} subject={id as "physics" | "chemistry" | "biology"} /> : tab === "units" ? <UnitCheck /> : tab === "reaction" ? <Reaction /> : tab === "calculator" ? <Calculator /> : tab === "constants" ? <Constants /> : <Convert />}
    </div>
  );
}

function Convert() {
  const [st, set] = useKept<Pick>("science:convert", { ...pickQuantity("temp"), from: "C", to: "K", value: "20" });
  return <div className="flex max-w-[820px] flex-col gap-4"><ConvertView st={st} only={QUANTITIES} patch={(p) => set((o) => ({ ...o, ...p }))} /></div>;
}
