import { dimOf, names, read, ReadError, UnitError, work, type How, type Node, type UnitTrouble } from "./expr";
import { dimText, NONE, parseUnit, same, times, type Dim } from "./units";

/** Does the right unit come out? Reads an equation, gives every letter its usual unit and compares the sides. */
type L = { de: string; en: string };
export type Meaning = { unit: string; name: L };
const M = (unit: string, de: string, en: string): Meaning => ({ unit, name: { de, en } });

/** What a letter usually stands for, the most common meaning first. */
export const USUAL: Record<string, Meaning[]> = {
  F: [M("N", "Kraft", "Force"), M("C/mol", "Faraday-Konstante", "Faraday constant")], m: [M("kg", "Masse", "Mass")], a: [M("m/s²", "Beschleunigung", "Acceleration")], g: [M("m/s²", "Fallbeschleunigung", "Gravity"), M("m", "Gegenstandsweite", "Object distance")],
  v: [M("m/s", "Geschwindigkeit", "Speed"), M("mol/(l·s)", "Reaktionsgeschwindigkeit", "Rate of reaction")], s: [M("m", "Strecke", "Distance")], t: [M("s", "Zeit", "Time")], r: [M("m", "Radius", "Radius")], d: [M("m", "Abstand", "Distance")], h: [M("m", "Höhe", "Height"), M("J·s", "Planck-Konstante", "Planck constant")], l: [M("m", "Länge", "Length")], x: [M("m", "Ort", "Position")], y: [M("m", "Ort", "Position")], b: [M("m", "Breite", "Width")],
  E: [M("J", "Energie", "Energy"), M("V/m", "Elektrische Feldstärke", "Electric field"), M("V", "Potential", "Potential"), M("1", "Extinktion", "Absorbance")], W: [M("J", "Arbeit", "Work")], P: [M("W", "Leistung", "Power")], p: [M("Pa", "Druck", "Pressure"), M("kg·m/s", "Impuls", "Momentum")],
  V: [M("m³", "Volumen", "Volume")], A: [M("m²", "Fläche", "Area"), M("1/s", "Vorfaktor", "Factor")], U: [M("V", "Spannung", "Voltage")], I: [M("A", "Stromstärke", "Current")], R: [M("Ω", "Widerstand", "Resistance"), M("J/(mol·K)", "Gaskonstante", "Gas constant")], Q: [M("C", "Ladung", "Charge"), M("J", "Wärme", "Heat")], q: [M("C", "Ladung", "Charge"), M("J/kg", "Spezifische Wärme", "Specific heat")],
  C: [M("F", "Kapazität", "Capacitance"), M("J/K", "Wärmekapazität", "Heat capacity")], L: [M("H", "Induktivität", "Inductance"), M("kg·m²/s", "Drehimpuls", "Angular momentum")], B: [M("T", "Magnetische Flussdichte", "Magnetic flux density"), M("m", "Bildgröße", "Image size")], D: [M("N/m", "Federkonstante", "Spring constant")], k: [M("J/K", "Boltzmann-Konstante", "Boltzmann constant"), M("N/m", "Federkonstante", "Spring constant"), M("1/s", "Geschwindigkeitskonstante", "Rate constant"), M("1", "Zahl", "Number")],
  T: [M("K", "Temperatur", "Temperature"), M("s", "Periodendauer", "Period")], n: [M("mol", "Stoffmenge", "Amount"), M("1", "Zahl", "Number")], N: [M("1", "Anzahl", "Number")], c: [M("m/s", "Lichtgeschwindigkeit", "Speed of light"), M("mol/l", "Konzentration", "Concentration"), M("J/(kg·K)", "Spezifische Wärmekapazität", "Specific heat capacity")], M: [M("N·m", "Drehmoment", "Torque"), M("kg/mol", "Molare Masse", "Molar mass"), M("kg", "Masse", "Mass")], G: [M("m³/(kg·s²)", "Gravitationskonstante", "Gravitational constant"), M("m", "Gegenstandsgröße", "Object size"), M("J/mol", "Freie Enthalpie", "Gibbs energy")], H: [M("J/mol", "Enthalpie", "Enthalpy")], S: [M("J/(mol·K)", "Entropie", "Entropy")], K: [M("1", "Gleichgewichtskonstante", "Equilibrium constant")], J: [M("kg·m²", "Trägheitsmoment", "Moment of inertia")], z: [M("1", "Zahl", "Number")], e: [M("C", "Elementarladung", "Elementary charge")], f: [M("Hz", "Frequenz", "Frequency"), M("m", "Brennweite", "Focal length")], u: [M("m/s", "Geschwindigkeit", "Speed")], w: [M("1", "Massenanteil", "Mass fraction")],
  "ρ": [M("kg/m³", "Dichte", "Density"), M("Ω·m", "Spezifischer Widerstand", "Resistivity")], "λ": [M("m", "Wellenlänge", "Wavelength"), M("1/s", "Zerfallskonstante", "Decay constant"), M("W/(m·K)", "Wärmeleitfähigkeit", "Thermal conductivity")], "ν": [M("Hz", "Frequenz", "Frequency")], "ω": [M("1/s", "Winkelgeschwindigkeit", "Angular speed")], "φ": [M("1", "Winkel", "Angle"), M("V", "Potential", "Potential")], "α": [M("1", "Winkel", "Angle"), M("1/s²", "Winkelbeschleunigung", "Angular acceleration"), M("1/K", "Ausdehnungskoeffizient", "Expansion coefficient")], "β": [M("1", "Winkel", "Angle"), M("g/l", "Massenkonzentration", "Mass concentration")], "γ": [M("1", "Winkel", "Angle")], "θ": [M("1", "Winkel", "Angle")], "η": [M("1", "Wirkungsgrad", "Efficiency"), M("Pa·s", "Viskosität", "Viscosity")], "μ": [M("1", "Reibungszahl", "Friction coefficient"), M("V·s/(A·m)", "Permeabilität", "Permeability")], "ε": [M("1", "Permittivitätszahl", "Relative permittivity"), M("F/m", "Permittivität", "Permittivity"), M("l/(mol·cm)", "Extinktionskoeffizient", "Absorption coefficient")], "σ": [M("Pa", "Mechanische Spannung", "Stress"), M("W/(m²·K⁴)", "Stefan-Boltzmann-Konstante", "Stefan–Boltzmann constant")], "τ": [M("s", "Zeitkonstante", "Time constant")], "Φ": [M("Wb", "Magnetischer Fluss", "Magnetic flux")],
  "ħ": [M("J·s", "Reduzierte Planck-Konstante", "Reduced Planck constant")],
};
const EXACT: Record<string, Meaning[]> = {
  "ε0": [M("F/m", "Elektrische Feldkonstante", "Vacuum permittivity")], "μ0": [M("N/A²", "Magnetische Feldkonstante", "Vacuum permeability")], N_A: [M("1/mol", "Avogadro-Konstante", "Avogadro constant")], k_B: [M("J/K", "Boltzmann-Konstante", "Boltzmann constant")], V_m: [M("m³/mol", "Molares Volumen", "Molar volume")], W_A: [M("J", "Austrittsarbeit", "Work function")], E_A: [M("J/mol", "Aktivierungsenergie", "Activation energy"), M("J", "Aktivierungsenergie", "Activation energy")], E0: [M("J", "Energie", "Energy"), M("V", "Standardpotential", "Standard potential"), M("V/m", "Elektrische Feldstärke", "Electric field")],
  "ΔT": [M("K", "Temperaturänderung", "Change in temperature")],
};
export function meanings(name: string): Meaning[] {
  if (Object.hasOwn(EXACT, name)) return EXACT[name];
  const base = name.replace(/^Δ/, "").replace(/(?:_.*|\d+)$/, "");
  return Object.hasOwn(USUAL, base) ? USUAL[base] : [];
}

export type Letter = { name: string; unit: string; dim: Dim | null; meaning?: L; others: Meaning[]; /** has another size than the SI unit */ scaled: boolean };
export type Side = { node: Node; dim?: Dim; trouble?: UnitTrouble; value?: number };
export type Verdict = {
  state: "ok" | "bad" | "sum" | "unit" | "open";
  sides: Side[];
  letters: Letter[];
  /** left through right, when they differ */
  off?: Dim;
  /** both sides are plain values: do they agree within a hundredth? */
  numbers?: { left: number; right: number; ok: boolean };
  unsure: boolean;
};

/** Units people write on their own: when one of them stands in "N = kg·m/s²", every letter is a unit. */
const SURE = /(?:^|[^\p{L}])(?:kg|km|cm|mm|µm|nm|Pa|hPa|kPa|kN|kJ|kW|MW|MJ|mol|mmol|Hz|kHz|MHz|bar|mbar|min|kWh|Wh|eV|Ω|ml|mA|mV|kV)(?![\p{L}\d_])/u;
export function onlyUnits(text: string) {
  const runs = text.match(/°[CF]|[\p{L}Ω]+/gu) ?? [];
  return !/(?:^|[^\^\d⁻-])\d*[2-9.,]\d*\s*[\p{L}]/u.test(text.replace(/\^-?\d+/g, "")) && SURE.test(text) && runs.every((r) => parseUnit(r));
}

export function check(text: string, own: Record<string, string>, lang: string, letters: How["letters"] = "auto"): Verdict {
  const v = compare(text, own, lang, letters, letters !== "symbols" && onlyUnits(text));
  // "J = N·m": every letter is also a unit, and only read that way it makes sense.
  if (v.state === "ok" || letters !== "auto" || Object.keys(own).length || /\d/.test(text.replace(/\^-?\d+/g, "")) || !(text.match(/°[CF]|[\p{L}Ω]+/gu) ?? []).every((r) => parseUnit(r))) return v;
  const u = compare(text, own, lang, letters, true);
  return u.state === "ok" ? u : v;
}
function compare(text: string, own: Record<string, string>, lang: string, letters: How["letters"], allUnits: boolean): Verdict {
  const parts = text.replace(/≈|≙|≡/g, "=").split("=");
  if (parts.some((p) => !p.trim())) throw new ReadError("syntax");
  const got = parts.map((p) => read(p, { lang, letters, allUnits }));
  const nodes = got.map((g) => g.node);
  const all: string[] = [];
  nodes.forEach((n) => names(n, all));

  const lists = all.map((n) => (own[n] !== undefined ? [{ unit: own[n], name: { de: "", en: "" } }] : meanings(n)));
  // Several letters have more than one meaning. The combination that fits is the one meant, the usual one otherwise.
  const pick = all.map(() => 0);
  const env = (p: number[]) => Object.fromEntries(all.map((n, i) => [n, parseUnit(lists[i][p[i]]?.unit ?? "")?.d ?? NONE]));
  const fits = (p: number[]) => {
    try {
      const d = nodes.map((n) => dimOf(n, env(p)));
      return d.every((x) => same(x, d[0]));
    } catch {
      return false;
    }
  };
  const total = lists.reduce((n, l) => n * Math.max(1, l.length), 1);
  const open = all.some((_, i) => !lists[i].length || (own[all[i]] !== undefined && !parseUnit(own[all[i]])));
  if (!open && parts.length > 1 && total <= 5000) {
    const p = [...pick];
    let best: { p: number[]; cost: number } | null = null;
    for (let i = 0; i < total; i++) {
      const cost = p.reduce((a, b) => a + b, 0);
      if ((!best || cost < best.cost) && fits(p)) best = { p: [...p], cost };
      for (let k = 0; k < p.length; k++) {
        if (++p[k] < lists[k].length) break;
        p[k] = 0;
      }
    }
    if (best) pick.splice(0, pick.length, ...best.p);
  }
  const table: Letter[] = all.map((name, i) => {
    const m = lists[i][pick[i]];
    const u = m ? parseUnit(m.unit) : null;
    const usual = meanings(name);
    return { name, unit: m?.unit ?? "", dim: m?.unit.trim() ? (u?.d ?? null) : null, meaning: (own[name] !== undefined ? usual.find((x) => x.unit === own[name]) : m)?.name, others: usual.filter((x) => x.unit !== m?.unit), scaled: !!u && (Math.abs(u.f - 1) > 1e-12 || !!u.off) };
  });
  const unsure = got.some((g) => g.unsure) && !allUnits;
  if (table.some((l) => !l.dim)) return { state: "open", sides: nodes.map((node) => ({ node })), letters: table, unsure };

  const dims = Object.fromEntries(table.map((l) => [l.name, l.dim!]));
  const sides: Side[] = nodes.map((node) => {
    try {
      return { node, dim: dimOf(node, dims), ...(all.length ? {} : { value: work(node) }) };
    } catch (e) {
      if (!(e instanceof UnitError)) throw e;
      return { node, trouble: e.at };
    }
  });
  const base = { sides, letters: table, unsure };
  if (sides.some((s) => s.trouble)) return { state: "sum", ...base };
  if (sides.length === 1) return { state: "unit", ...base };
  const wrong = sides.find((s) => !same(s.dim!, sides[0].dim!));
  if (wrong) return { state: "bad", ...base, off: times(sides[0].dim!, wrong.dim!, -1) };
  if (all.length || allUnits) return { state: "ok", ...base };
  const left = sides[0].value!, far = sides.find((s) => Math.abs(s.value! - left) > 0.01 * Math.max(Math.abs(left), Math.abs(s.value!)));
  return { state: "ok", ...base, numbers: { left, right: (far ?? sides[1]).value!, ok: !far } };
}
export { dimText };
