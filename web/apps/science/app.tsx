"use client";

import { Calculator } from "./calculator";
import { Constants } from "./constants-view";
import { Formulas } from "./formulas-view";
import { Reaction } from "./reaction-view";
import { UnitCheck } from "./unit-check";

/** plumari science: small tools for the sciences. In the desktop app they are sorted by subject in the science mode. */
const VIEWS: Record<string, React.ComponentType> = { calculator: Calculator, units: UnitCheck, reaction: Reaction, formulas: Formulas, constants: Constants };
export default function ScienceToolsApp({ mode = "calculator" }: { mode?: string }) {
  const View = Object.hasOwn(VIEWS, mode) ? VIEWS[mode] : Calculator;
  return <View />;
}
