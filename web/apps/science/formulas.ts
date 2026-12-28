import { read, type Node } from "./expr";

/** The collection of formulas. Every one is checked by a test: units fit, and each value can be found from the others. */
type L = { de: string; en: string };
export type Subject = "physics" | "chemistry" | "biology";
/** units: the first one is shown at the start, all have the same dimension. */
export type Var = { name: L; units: string[]; start?: string };
export type Formula = {
  id: string; subjects: Subject[]; topic: string; name: L; eq: string;
  vars: Record<string, Var>;
  /** fixed values, in the unit given: [value, unit, name] */
  fixed?: Record<string, [number, string, L]>;
  /** where a letter stands in two places, the way to it is written out */
  solved?: Record<string, string>;
  /** letters that always have to be given */
  given?: string[];
  note?: L; words?: string;
};

const l = (de: string, en: string): L => ({ de, en });
const V = (de: string, en: string, units: string, start?: string): Var => ({ name: { de, en }, units: units.split(" "), start });

export const TOPICS: Record<string, L> = {
  motion: l("Bewegung", "Motion"), force: l("Kraft und Druck", "Force and pressure"), energy: l("Arbeit und Energie", "Work and energy"), waves: l("Schwingungen, Wellen, Optik", "Oscillations, waves, optics"),
  electric: l("Elektrizität", "Electricity"), heat: l("Wärme und Gase", "Heat and gases"), quantum: l("Atome und Quanten", "Atoms and quanta"),
  amount: l("Stoffmenge und Konzentration", "Amount and concentration"), acid: l("Säuren und Basen", "Acids and bases"), react: l("Reaktion und Energie", "Reaction and energy"), electro: l("Elektrochemie", "Electrochemistry"),
  cell: l("Mikroskop und Labor", "Microscope and lab"), growth: l("Wachstum und Ökologie", "Growth and ecology"), enzyme: l("Enzyme und Stoffwechsel", "Enzymes and metabolism"), genetics: l("Genetik", "Genetics"), body: l("Körper", "Body"),
};

const LEN = "m km cm mm", AREA = "m² cm² mm² km²", VOL = "l ml m³ cm³", TIME = "s min h ms", SPEED = "m/s km/h", MASS = "kg g mg t", FORCE = "N kN mN", ENERGY = "J kJ MJ kWh", POWER = "W kW MW mW", PRESS = "Pa hPa kPa bar mbar atm mmHg", ACC = "m/s²", FREQ = "Hz kHz MHz GHz", TEMP = "K °C", VOLT = "V mV kV", AMP = "A mA µA", OHM = "Ω kΩ MΩ mΩ", CHARGE = "C mC µC nC mAh Ah", MOL = "mol mmol µmol", CONC = "mol/l mmol/l µmol/l", MOLAR = "g/mol kg/mol", SMALL = "nm µm mm m", RATIO = "1 %", MOLE = "kJ/mol J/mol";
const X = {
  s: V("Strecke", "Distance", LEN), t: V("Zeit", "Time", TIME), v: V("Geschwindigkeit", "Speed", SPEED), v0: V("Anfangsgeschwindigkeit", "Initial speed", SPEED, "0"), a: V("Beschleunigung", "Acceleration", ACC),
  m: V("Masse", "Mass", MASS), F: V("Kraft", "Force", FORCE), g: V("Fallbeschleunigung", "Gravitational acceleration", ACC, "9.81"), r: V("Radius", "Radius", LEN), h: V("Höhe", "Height", LEN),
  W: V("Arbeit", "Work", ENERGY), E: V("Energie", "Energy", ENERGY), P: V("Leistung", "Power", POWER), D: V("Federkonstante", "Spring constant", "N/m N/cm"),
  U: V("Spannung", "Voltage", VOLT), I: V("Stromstärke", "Current", AMP), R: V("Widerstand", "Resistance", OHM), Q: V("Ladung", "Charge", CHARGE), T: V("Temperatur", "Temperature", TEMP), dT: V("Temperaturänderung (K oder °C)", "Change in temperature (K or °C)", "K"),
  p: V("Druck", "Pressure", PRESS), V: V("Volumen", "Volume", VOL), n: V("Stoffmenge", "Amount of substance", MOL), A: V("Fläche", "Area", AREA), rho: V("Dichte", "Density", "g/cm³ kg/m³ kg/l"), M: V("Molare Masse", "Molar mass", MOLAR), c: V("Stoffmengenkonzentration", "Concentration", CONC),
  lam: V("Wellenlänge", "Wavelength", SMALL), f: V("Frequenz", "Frequency", FREQ),
};
type Extra = Partial<Pick<Formula, "fixed" | "solved" | "given" | "note" | "words">> & { also?: Subject };
const F = (id: string, s: Subject, topic: string, de: string, en: string, eq: string, vars: Record<string, Var>, { also, ...x }: Extra = {}): Formula => ({ id, subjects: also ? [s, also] : [s], topic, name: l(de, en), eq, vars, ...x });

const GAS = { R: [8.314462618, "J/(mol·K)", l("Gaskonstante", "gas constant")] as [number, string, L] };
const FARADAY = { F: [96485.33212, "C/mol", l("Faraday-Konstante", "Faraday constant")] as [number, string, L] };
const LIGHT = { c: [299792458, "m/s", l("Lichtgeschwindigkeit", "speed of light")] as [number, string, L] };
const PLANCK = { h: [6.62607015e-34, "J·s", l("Planck-Konstante", "Planck constant")] as [number, string, L] };
const angle = (de: string, en: string) => V(de, en, "° rad");

export const FORMULAS: Formula[] = [
  /* Physics */
  F("speed", "physics", "motion", "Gleichförmige Bewegung", "Uniform motion", "v = s/t", { v: X.v, s: X.s, t: X.t }, { words: "tempo" }),
  F("accel-v", "physics", "motion", "Geschwindigkeit bei Beschleunigung", "Speed under acceleration", "v = v0 + a*t", { v: X.v, v0: X.v0, a: X.a, t: X.t }),
  F("accel-s", "physics", "motion", "Weg bei Beschleunigung", "Distance under acceleration", "s = v0*t + 1/2*a*t^2", { s: X.s, v0: X.v0, a: X.a, t: X.t }, { solved: { t: "2*s/(v0 + sqrt(v0^2 + 2*a*s))" }, words: "freier fall bremsweg" }),
  F("accel-vs", "physics", "motion", "Geschwindigkeit nach einer Strecke", "Speed after a distance", "v^2 = v0^2 + 2*a*s", { v: X.v, v0: X.v0, a: X.a, s: X.s }, { words: "bremsweg" }),
  F("circle", "physics", "motion", "Kreisbewegung", "Circular motion", "v = 2*π*r/T", { v: X.v, r: X.r, T: V("Umlaufdauer", "Period", TIME) }, { words: "bahngeschwindigkeit" }),
  F("newton", "physics", "force", "Kraft (2. Newtonsches Gesetz)", "Force (Newton's second law)", "F = m*a", { F: X.F, m: X.m, a: X.a }),
  F("weight", "physics", "force", "Gewichtskraft", "Weight", "F_G = m*g", { F_G: V("Gewichtskraft", "Weight", FORCE), m: X.m, g: X.g }),
  F("friction", "physics", "force", "Reibungskraft", "Friction", "F_R = μ*F_N", { F_R: V("Reibungskraft", "Friction", FORCE), "μ": V("Reibungszahl", "Coefficient of friction", "1"), F_N: V("Normalkraft", "Normal force", FORCE) }),
  F("hooke", "physics", "force", "Federkraft (Hookesches Gesetz)", "Spring force (Hooke's law)", "F = D*s", { F: X.F, D: X.D, s: V("Auslenkung", "Extension", "cm mm m") }),
  F("slope", "physics", "force", "Hangabtriebskraft", "Force down a slope", "F_H = m*g*sin(α)", { F_H: V("Hangabtriebskraft", "Force down the slope", FORCE), m: X.m, g: X.g, "α": angle("Neigungswinkel", "Angle of the slope") }, { words: "schiefe ebene" }),
  F("centripetal", "physics", "force", "Zentripetalkraft", "Centripetal force", "F_Z = m*v^2/r", { F_Z: V("Zentripetalkraft", "Centripetal force", FORCE), m: X.m, v: X.v, r: X.r }, { words: "zentrifugalkraft kreis" }),
  F("torque", "physics", "force", "Drehmoment", "Torque", "M = F*r", { M: V("Drehmoment", "Torque", "N·m"), F: X.F, r: V("Hebelarm", "Lever arm", LEN) }, { words: "hebel hebelgesetz", note: l("Gilt, wenn die Kraft senkrecht zum Hebelarm steht.", "Holds when the force is at right angles to the lever arm.") }),
  F("gravity", "physics", "force", "Gravitation", "Gravitation", "F = G*m1*m2/r^2", { F: X.F, m1: V("Masse 1", "Mass 1", "kg t g"), m2: V("Masse 2", "Mass 2", "kg t g"), r: V("Abstand", "Distance", "m km") }, { fixed: { G: [6.6743e-11, "m³/(kg·s²)", l("Gravitationskonstante", "gravitational constant")] } }),
  F("density", "physics", "force", "Dichte", "Density", "ρ = m/V", { "ρ": X.rho, m: V("Masse", "Mass", "g kg mg t"), V: V("Volumen", "Volume", "cm³ ml l m³") }, { also: "chemistry" }),
  F("pressure", "physics", "force", "Druck", "Pressure", "p = F/A", { p: X.p, F: X.F, A: X.A }),
  F("depth", "physics", "force", "Druck in einer Flüssigkeit", "Pressure in a liquid", "p = ρ*g*h", { p: X.p, "ρ": X.rho, g: X.g, h: V("Tiefe", "Depth", LEN) }, { words: "schweredruck hydrostatisch" }),
  F("buoyancy", "physics", "force", "Auftriebskraft", "Buoyancy", "F_A = ρ*V*g", { F_A: V("Auftriebskraft", "Buoyancy", FORCE), "ρ": V("Dichte der Flüssigkeit", "Density of the liquid", X.rho.units.join(" ")), V: V("Verdrängtes Volumen", "Displaced volume", VOL), g: X.g }, { words: "archimedes" }),
  F("work", "physics", "energy", "Mechanische Arbeit", "Mechanical work", "W = F*s", { W: X.W, F: X.F, s: X.s }, { note: l("Gilt, wenn die Kraft in Richtung des Weges wirkt.", "Holds when the force points along the path.") }),
  F("kinetic", "physics", "energy", "Kinetische Energie", "Kinetic energy", "E_kin = 1/2*m*v^2", { E_kin: V("Kinetische Energie", "Kinetic energy", ENERGY), m: X.m, v: X.v }, { words: "bewegungsenergie" }),
  F("potential", "physics", "energy", "Potentielle Energie", "Potential energy", "E_pot = m*g*h", { E_pot: V("Potentielle Energie", "Potential energy", ENERGY), m: X.m, g: X.g, h: X.h }, { words: "lageenergie höhenenergie" }),
  F("spring-energy", "physics", "energy", "Spannenergie", "Elastic energy", "E = 1/2*D*s^2", { E: X.E, D: X.D, s: V("Auslenkung", "Extension", "cm mm m") }, { words: "feder" }),
  F("momentum", "physics", "energy", "Impuls", "Momentum", "p = m*v", { p: V("Impuls", "Momentum", "kg·m/s"), m: X.m, v: X.v }),
  F("power", "physics", "energy", "Leistung", "Power", "P = W/t", { P: X.P, W: X.W, t: X.t }),
  F("efficiency", "physics", "energy", "Wirkungsgrad", "Efficiency", "η = E_nutz/E_zu", { "η": V("Wirkungsgrad", "Efficiency", "% 1"), E_nutz: V("Nutzbare Energie", "Useful energy", ENERGY), E_zu: V("Zugeführte Energie", "Energy put in", ENERGY) }),
  F("frequency", "physics", "waves", "Frequenz und Periodendauer", "Frequency and period", "f = 1/T", { f: X.f, T: V("Periodendauer", "Period", "s ms µs ns") }),
  F("wave", "physics", "waves", "Ausbreitung einer Welle", "Speed of a wave", "c = λ*f", { c: V("Ausbreitungsgeschwindigkeit", "Speed of the wave", SPEED), "λ": V("Wellenlänge", "Wavelength", "m cm mm µm nm km"), f: X.f }, { words: "schall licht wellengleichung" }),
  F("pendulum", "physics", "waves", "Fadenpendel", "Pendulum", "T = 2*π*sqrt(l/g)", { T: V("Periodendauer", "Period", "s ms"), l: V("Länge", "Length", LEN), g: X.g }, { note: l("Gilt für kleine Auslenkungen.", "Holds for small swings.") }),
  F("spring-pendulum", "physics", "waves", "Federpendel", "Mass on a spring", "T = 2*π*sqrt(m/D)", { T: V("Periodendauer", "Period", "s ms"), m: X.m, D: X.D }),
  F("snell", "physics", "waves", "Brechungsgesetz", "Snell's law", "n1*sin(α) = n2*sin(β)", { n1: V("Brechungsindex 1", "Refractive index 1", "1"), "α": angle("Einfallswinkel", "Angle of incidence"), n2: V("Brechungsindex 2", "Refractive index 2", "1"), "β": angle("Brechungswinkel", "Angle of refraction") }, { words: "snellius optik", note: l("Winkel werden zum Lot gemessen. Ohne Lösung wird das Licht vollständig reflektiert.", "Angles are measured from the normal. Without a solution the light is totally reflected.") }),
  F("lens", "physics", "waves", "Linsengleichung", "Lens equation", "1/f = 1/g + 1/b", { f: V("Brennweite", "Focal length", "cm mm m"), g: V("Gegenstandsweite", "Object distance", "cm mm m"), b: V("Bildweite", "Image distance", "cm mm m") }, { words: "optik abbildung" }),
  F("grating", "physics", "waves", "Beugung am Gitter", "Diffraction grating", "k*λ = d*sin(α)", { k: V("Ordnung", "Order", "1", "1"), "λ": X.lam, d: V("Gitterkonstante", "Grating spacing", "µm nm mm m"), "α": angle("Beugungswinkel", "Angle of diffraction") }, { words: "interferenz doppelspalt" }),
  F("ohm", "physics", "electric", "Ohmsches Gesetz", "Ohm's law", "U = R*I", { U: X.U, R: X.R, I: X.I }, { words: "uri" }),
  F("electric-power", "physics", "electric", "Elektrische Leistung", "Electric power", "P = U*I", { P: X.P, U: X.U, I: X.I }),
  F("electric-energy", "physics", "electric", "Elektrische Energie", "Electric energy", "E = U*I*t", { E: V("Energie", "Energy", "J kJ kWh Wh"), U: X.U, I: X.I, t: X.t }, { words: "stromverbrauch arbeit" }),
  F("charge", "physics", "electric", "Ladung und Stromstärke", "Charge and current", "Q = I*t", { Q: X.Q, I: X.I, t: X.t }),
  F("wire", "physics", "electric", "Widerstand eines Drahts", "Resistance of a wire", "R = ρ*l/A", { R: X.R, "ρ": V("Spezifischer Widerstand", "Resistivity", "Ω·mm²/m Ω·m"), l: V("Länge", "Length", LEN), A: V("Querschnitt", "Cross-section", "mm² cm² m²") }, { words: "leiter spezifisch" }),
  F("series", "physics", "electric", "Reihenschaltung", "Resistors in series", "R = R1 + R2", { R: V("Gesamtwiderstand", "Total resistance", OHM), R1: V("Widerstand 1", "Resistance 1", OHM), R2: V("Widerstand 2", "Resistance 2", OHM) }),
  F("parallel", "physics", "electric", "Parallelschaltung", "Resistors in parallel", "1/R = 1/R1 + 1/R2", { R: V("Gesamtwiderstand", "Total resistance", OHM), R1: V("Widerstand 1", "Resistance 1", OHM), R2: V("Widerstand 2", "Resistance 2", OHM) }),
  F("capacitor", "physics", "electric", "Kondensator", "Capacitor", "C = Q/U", { C: V("Kapazität", "Capacitance", "µF nF pF mF F"), Q: X.Q, U: X.U }),
  F("capacitor-energy", "physics", "electric", "Energie im Kondensator", "Energy in a capacitor", "E = 1/2*C*U^2", { E: V("Energie", "Energy", "J mJ kJ"), C: V("Kapazität", "Capacitance", "µF nF pF mF F"), U: X.U }),
  F("field", "physics", "electric", "Feld im Plattenkondensator", "Field between plates", "E = U/d", { E: V("Elektrische Feldstärke", "Electric field", "V/m kV/m"), U: X.U, d: V("Plattenabstand", "Distance of the plates", "mm cm m") }),
  F("coulomb", "physics", "electric", "Coulombsches Gesetz", "Coulomb's law", "F = Q1*Q2/(4*π*ε_0*r^2)", { F: X.F, Q1: V("Ladung 1", "Charge 1", "µC nC mC C"), Q2: V("Ladung 2", "Charge 2", "µC nC mC C"), r: V("Abstand", "Distance", "cm mm m") }, { fixed: { "ε_0": [8.8541878188e-12, "F/m", l("Elektrische Feldkonstante", "vacuum permittivity")] } }),
  F("lorentz", "physics", "electric", "Lorentzkraft", "Lorentz force", "F = Q*v*B", { F: X.F, Q: X.Q, v: X.v, B: V("Magnetische Flussdichte", "Magnetic flux density", "T mT") }, { note: l("Gilt, wenn die Bewegung senkrecht zum Magnetfeld verläuft.", "Holds when the motion is at right angles to the field."), words: "magnetfeld" }),
  F("conductor", "physics", "electric", "Kraft auf einen Leiter", "Force on a conductor", "F = B*I*l", { F: X.F, B: V("Magnetische Flussdichte", "Magnetic flux density", "T mT"), I: X.I, l: V("Länge im Feld", "Length in the field", "cm mm m") }, { note: l("Gilt, wenn der Leiter senkrecht zum Magnetfeld liegt.", "Holds when the conductor is at right angles to the field."), words: "magnetfeld" }),
  F("heat", "physics", "heat", "Wärme", "Heat", "Q = m*c*ΔT", { Q: V("Wärme", "Heat", ENERGY), m: X.m, c: V("Spezifische Wärmekapazität", "Specific heat capacity", "J/(g·K) J/(kg·K) kJ/(kg·K)"), "ΔT": X.dT }, { also: "chemistry", words: "kalorimeter erwärmen", note: l("Wasser: 4,18 J/(g·K)", "Water: 4.18 J/(g·K)") }),
  F("latent", "physics", "heat", "Schmelzen und Verdampfen", "Melting and boiling", "Q = m*q", { Q: V("Wärme", "Heat", ENERGY), m: X.m, q: V("Spezifische Schmelz- oder Verdampfungswärme", "Specific latent heat", "kJ/kg J/g J/kg") }),
  F("gas", "physics", "heat", "Ideales Gas", "Ideal gas", "p*V = n*R*T", { p: X.p, V: X.V, n: X.n, T: X.T }, { fixed: GAS, also: "chemistry", words: "gasgesetz zustandsgleichung" }),
  F("gas-change", "physics", "heat", "Gas vorher und nachher", "Gas before and after", "p1*V1/T1 = p2*V2/T2", { p1: V("Druck vorher", "Pressure before", PRESS), V1: V("Volumen vorher", "Volume before", VOL), T1: V("Temperatur vorher", "Temperature before", TEMP), p2: V("Druck nachher", "Pressure after", PRESS), V2: V("Volumen nachher", "Volume after", VOL), T2: V("Temperatur nachher", "Temperature after", TEMP) }, { also: "chemistry", words: "boyle mariotte gay-lussac" }),
  F("photon", "physics", "quantum", "Energie eines Photons", "Energy of a photon", "E = h*c/λ", { E: V("Energie", "Energy", "eV J kJ"), "λ": X.lam }, { fixed: { ...PLANCK, ...LIGHT }, words: "licht quant" }),
  F("photon-f", "physics", "quantum", "Photon aus der Frequenz", "Photon from its frequency", "E = h*f", { E: V("Energie", "Energy", "eV J"), f: V("Frequenz", "Frequency", "THz Hz GHz MHz") }, { fixed: PLANCK }),
  F("photoeffect", "physics", "quantum", "Photoeffekt", "Photoelectric effect", "E_kin = h*f - W_A", { E_kin: V("Energie der Elektronen", "Energy of the electrons", "eV J"), f: V("Frequenz", "Frequency", "THz Hz"), W_A: V("Austrittsarbeit", "Work function", "eV J") }, { fixed: PLANCK }),
  F("de-broglie", "physics", "quantum", "De-Broglie-Wellenlänge", "De Broglie wavelength", "λ = h/(m*v)", { "λ": V("Wellenlänge", "Wavelength", "pm nm µm m"), m: V("Masse", "Mass", "kg u"), v: X.v }, { fixed: PLANCK, note: l("Gilt für Geschwindigkeiten weit unter der des Lichts.", "Holds far below the speed of light.") }),
  F("mass-energy", "physics", "quantum", "Masse und Energie", "Mass and energy", "E = m*c^2", { E: V("Energie", "Energy", "J kJ TJ MeV eV"), m: V("Masse", "Mass", "kg g mg u") }, { fixed: LIGHT, words: "einstein" }),
  F("decay", "physics", "quantum", "Radioaktiver Zerfall", "Radioactive decay", "N = N0*(1/2)^(t/T_H)", { N: V("Anzahl oder Menge danach", "Number or amount left", "1"), N0: V("Anzahl oder Menge am Anfang", "Number or amount at the start", "1"), t: V("Zeit", "Time", "a d h min s"), T_H: V("Halbwertszeit", "Half-life", "a d h min s") }, { also: "biology", words: "halbwertszeit c14 altersbestimmung" }),
  /* Chemistry */
  F("moles", "chemistry", "amount", "Stoffmenge aus der Masse", "Amount from mass", "n = m/M", { n: X.n, m: V("Masse", "Mass", "g mg kg"), M: X.M }, { words: "mol" }),
  F("particles", "chemistry", "amount", "Teilchenzahl", "Number of particles", "N = n*N_A", { N: V("Teilchenzahl", "Number of particles", "1"), n: X.n }, { fixed: { N_A: [6.02214076e23, "1/mol", l("Avogadro-Konstante", "Avogadro constant")] } }),
  F("concentration", "chemistry", "amount", "Stoffmengenkonzentration", "Concentration", "c = n/V", { c: X.c, n: X.n, V: X.V }, { also: "biology", words: "molarität molar" }),
  F("weigh-in", "chemistry", "amount", "Einwaage für eine Lösung", "Mass for a solution", "m = c*V*M", { m: V("Einwaage", "Mass to weigh in", "g mg kg"), c: X.c, V: X.V, M: X.M }, { also: "biology", words: "lösung ansetzen herstellen puffer" }),
  F("mass-concentration", "chemistry", "amount", "Massenkonzentration", "Mass concentration", "β = m/V", { "β": V("Massenkonzentration", "Mass concentration", "g/l mg/l mg/ml µg/ml"), m: V("Masse", "Mass", "g mg µg kg"), V: X.V }),
  F("mass-fraction", "chemistry", "amount", "Massenanteil", "Mass fraction", "w = m_x/m_ges", { w: V("Massenanteil", "Mass fraction", "% 1"), m_x: V("Masse des Stoffs", "Mass of the substance", "g mg kg"), m_ges: V("Gesamtmasse", "Total mass", "g mg kg") }, { words: "prozent" }),
  F("dilution", "chemistry", "amount", "Verdünnung", "Dilution", "c1*V1 = c2*V2", { c1: V("Konzentration vorher", "Concentration before", CONC), V1: V("Volumen vorher", "Volume before", "ml l µl"), c2: V("Konzentration nachher", "Concentration after", CONC), V2: V("Volumen nachher", "Volume after", "ml l µl") }, { also: "biology", words: "verdünnen stammlösung titration" }),
  F("gas-volume", "chemistry", "amount", "Gasvolumen bei Normbedingungen", "Gas volume at 0 °C and 1013 hPa", "V = n*V_m", { V: X.V, n: X.n }, { fixed: { V_m: [22.41396954, "l/mol", l("Molares Volumen bei 0 °C und 1013,25 hPa", "molar volume at 0 °C and 1013.25 hPa")] } }),
  F("yield", "chemistry", "amount", "Ausbeute", "Yield", "η = n_real/n_max", { "η": V("Ausbeute", "Yield", "% 1"), n_real: V("Erhaltene Stoffmenge", "Amount obtained", MOL), n_max: V("Größte mögliche Stoffmenge", "Largest possible amount", MOL) }),
  F("ph", "chemistry", "acid", "pH-Wert", "pH", "pH = -log(c/c°)", { pH: V("pH-Wert", "pH", "1"), c: V("Konzentration der H₃O⁺-Ionen", "Concentration of H₃O⁺", CONC) }, { fixed: { "c°": [1, "mol/l", l("Bezugswert", "reference value")] }, words: "säure" }),
  F("poh", "chemistry", "acid", "pH und pOH", "pH and pOH", "pH + pOH = 14", { pH: V("pH-Wert", "pH", "1"), pOH: V("pOH-Wert", "pOH", "1") }, { note: l("Gilt für Wasser bei 25 °C.", "Holds for water at 25 °C."), words: "base lauge" }),
  F("buffer", "chemistry", "acid", "Puffer (Henderson-Hasselbalch)", "Buffer (Henderson–Hasselbalch)", "pH = pK_S + log(c_A/c_HA)", { pH: V("pH-Wert", "pH", "1"), pK_S: V("pKs-Wert der Säure", "pKa of the acid", "1"), c_A: V("Konzentration der Base A⁻", "Concentration of the base A⁻", CONC), c_HA: V("Konzentration der Säure HA", "Concentration of the acid HA", CONC) }, { also: "biology" }),
  F("rate", "chemistry", "react", "Reaktionsgeschwindigkeit", "Rate of reaction", "v = Δc/t", { v: V("Reaktionsgeschwindigkeit", "Rate of reaction", "mol/(l·s) mmol/(l·s) mol/(l·min)"), "Δc": V("Änderung der Konzentration", "Change in concentration", CONC), t: X.t }),
  F("gibbs", "chemistry", "react", "Freie Enthalpie (Gibbs-Helmholtz)", "Gibbs free energy", "ΔG = ΔH - T*ΔS", { "ΔG": V("Freie Reaktionsenthalpie", "Gibbs free energy", MOLE), "ΔH": V("Reaktionsenthalpie", "Enthalpy of reaction", MOLE), T: V("Temperatur", "Temperature", TEMP, "298.15"), "ΔS": V("Reaktionsentropie", "Entropy of reaction", "J/(mol·K) kJ/(mol·K)") }),
  F("equilibrium", "chemistry", "react", "Gleichgewichtskonstante", "Equilibrium constant", "ΔG = -R*T*ln(K)", { "ΔG": V("Freie Standardreaktionsenthalpie", "Standard Gibbs free energy", MOLE), T: V("Temperatur", "Temperature", TEMP, "298.15"), K: V("Gleichgewichtskonstante", "Equilibrium constant", "1") }, { fixed: GAS }),
  F("arrhenius", "chemistry", "react", "Arrhenius-Gleichung", "Arrhenius equation", "k = A*exp(-E_A/(R*T))", { k: V("Geschwindigkeitskonstante", "Rate constant", "1/s"), A: V("Präexponentieller Faktor", "Pre-exponential factor", "1/s"), E_A: V("Aktivierungsenergie", "Activation energy", MOLE), T: X.T }, { fixed: GAS, note: l("Für Reaktionen erster Ordnung.", "For first-order reactions.") }),
  F("lambert-beer", "chemistry", "react", "Lambert-Beersches Gesetz", "Beer–Lambert law", "E = ε*c*d", { E: V("Extinktion", "Absorbance", "1"), "ε": V("Molarer Extinktionskoeffizient", "Molar absorption coefficient", "l/(mol·cm)"), c: X.c, d: V("Schichtdicke", "Path length", "cm mm", "1") }, { also: "biology", words: "photometrie absorption photometer" }),
  F("nernst", "chemistry", "electro", "Nernst-Gleichung", "Nernst equation", "E = E0 + R*T/(z*F)*ln(c_Ox/c_Red)", { E: V("Potential", "Potential", "V mV"), E0: V("Standardpotential", "Standard potential", "V mV"), T: V("Temperatur", "Temperature", TEMP, "298.15"), z: V("Zahl der Elektronen", "Number of electrons", "1"), c_Ox: V("Konzentration oxidierte Form", "Concentration of the oxidised form", CONC), c_Red: V("Konzentration reduzierte Form", "Concentration of the reduced form", CONC) }, { fixed: { ...GAS, ...FARADAY } }),
  F("electrolysis", "chemistry", "electro", "Elektrolyse (Faradaysches Gesetz)", "Electrolysis (Faraday's law)", "m = M*I*t/(z*F)", { m: V("Abgeschiedene Masse", "Mass deposited", "g mg kg"), M: X.M, I: X.I, t: X.t, z: V("Zahl der Elektronen", "Number of electrons", "1") }, { fixed: FARADAY }),
  F("cell-energy", "chemistry", "electro", "Zellspannung und freie Enthalpie", "Cell voltage and free energy", "ΔG = -z*F*E", { "ΔG": V("Freie Reaktionsenthalpie", "Gibbs free energy", MOLE), z: V("Zahl der Elektronen", "Number of electrons", "1"), E: V("Zellspannung", "Cell voltage", "V mV") }, { fixed: FARADAY }),
  /* Biology */
  F("magnification", "biology", "cell", "Vergrößerung einer Abbildung", "Magnification of a picture", "V = B/G", { V: V("Vergrößerung", "Magnification", "1"), B: V("Größe im Bild", "Size in the picture", "mm cm µm"), G: V("Wirkliche Größe", "Real size", "µm nm mm") }, { words: "maßstab mikroskop zeichnung" }),
  F("microscope", "biology", "cell", "Gesamtvergrößerung am Mikroskop", "Total magnification", "V = V_Obj*V_Ok", { V: V("Gesamtvergrößerung", "Total magnification", "1"), V_Obj: V("Objektiv", "Objective", "1"), V_Ok: V("Okular", "Eyepiece", "1", "10") }),
  F("surface", "biology", "cell", "Oberfläche zu Volumen (Kugel)", "Surface to volume (sphere)", "q = 3/r", { q: V("Oberfläche je Volumen", "Surface per volume", "1/µm 1/mm 1/m"), r: V("Radius", "Radius", "µm mm nm m") }, { words: "zelle zellgröße" }),
  F("dna", "biology", "cell", "DNA-Gehalt aus der Photometrie", "DNA from absorbance", "β = E_260*k*f", { "β": V("Konzentration der DNA", "Concentration of DNA", "µg/ml ng/µl"), E_260: V("Extinktion bei 260 nm", "Absorbance at 260 nm", "1"), f: V("Verdünnungsfaktor", "Dilution factor", "1", "1") }, { fixed: { k: [50, "µg/ml", l("Doppelsträngige DNA bei 1 cm Schichtdicke", "double-stranded DNA at 1 cm path length")] }, words: "nanodrop" }),
  F("osmosis", "biology", "cell", "Osmotischer Druck", "Osmotic pressure", "Π = i*c*R*T", { "Π": V("Osmotischer Druck", "Osmotic pressure", "bar kPa Pa MPa"), i: V("Teilchen je Formeleinheit", "Particles per formula unit", "1", "1"), c: X.c, T: X.T }, { fixed: GAS, words: "osmose van't hoff" }),
  F("growth", "biology", "growth", "Exponentielles Wachstum", "Exponential growth", "N = N0*exp(r*t)", { N: V("Anzahl nach der Zeit t", "Number after time t", "1"), N0: V("Anzahl am Anfang", "Number at the start", "1"), r: V("Wachstumsrate", "Growth rate", "1/h 1/d 1/a 1/min"), t: V("Zeit", "Time", "h min d a") }, { words: "bakterien population" }),
  F("doubling", "biology", "growth", "Verdopplungszeit", "Doubling time", "t_D = ln(2)/r", { t_D: V("Verdopplungszeit", "Doubling time", "h min d a"), r: V("Wachstumsrate", "Growth rate", "1/h 1/d 1/a 1/min") }, { words: "generationszeit bakterien" }),
  F("generations", "biology", "growth", "Zellteilungen", "Cell divisions", "N = N0*2^n", { N: V("Anzahl danach", "Number after", "1"), N0: V("Anzahl am Anfang", "Number at the start", "1"), n: V("Zahl der Teilungen", "Number of divisions", "1") }, { words: "bakterien" }),
  F("logistic", "biology", "growth", "Logistisches Wachstum", "Logistic growth", "w = r*N*(K - N)/K", { w: V("Zuwachs je Zeit", "Growth per time", "1/h 1/d 1/a"), r: V("Wachstumsrate", "Growth rate", "1/h 1/d 1/a"), N: V("Aktuelle Anzahl", "Current number", "1"), K: V("Kapazität des Lebensraums", "Carrying capacity", "1") }, { solved: { K: "r*N^2/(r*N - w)" }, given: ["N"], words: "population kapazitätsgrenze" }),
  F("recapture", "biology", "growth", "Fang und Wiederfang", "Mark and recapture", "N = M*C/R", { N: V("Größe der Population", "Size of the population", "1"), M: V("Markierte Tiere", "Animals marked", "1"), C: V("Tiere im zweiten Fang", "Animals in the second catch", "1"), R: V("Davon markiert", "Of these marked", "1") }, { words: "lincoln petersen population schätzen" }),
  F("michaelis", "biology", "enzyme", "Michaelis-Menten", "Michaelis–Menten", "v = v_max*S/(K_M + S)", { v: V("Reaktionsgeschwindigkeit", "Rate of reaction", "µmol/(l·min) µmol/(l·s) mmol/(l·min)"), v_max: V("Maximale Geschwindigkeit", "Maximum rate", "µmol/(l·min) µmol/(l·s) mmol/(l·min)"), S: V("Konzentration des Substrats", "Substrate concentration", "mmol/l µmol/l mol/l"), K_M: V("Michaelis-Konstante", "Michaelis constant", "mmol/l µmol/l mol/l") }, { solved: { S: "K_M*v/(v_max - v)" }, words: "enzymkinetik km vmax", also: "chemistry" }),
  F("q10", "biology", "enzyme", "RGT-Regel (Q10-Wert)", "Q10 temperature coefficient", "Q_10 = (v2/v1)^(ΔT_10/(T2 - T1))", { Q_10: V("Q10-Wert", "Q10", "1"), v1: V("Geschwindigkeit bei T1", "Rate at T1", "1"), v2: V("Geschwindigkeit bei T2", "Rate at T2", "1"), T1: V("Niedrigere Temperatur", "Lower temperature", "°C K"), T2: V("Höhere Temperatur", "Higher temperature", "°C K") }, { fixed: { "ΔT_10": [10, "K", l("Temperaturschritt", "step in temperature")] }, words: "reaktionsgeschwindigkeit temperatur" }),
  F("rq", "biology", "enzyme", "Respiratorischer Quotient", "Respiratory quotient", "RQ = V_CO2/V_O2", { RQ: V("Respiratorischer Quotient", "Respiratory quotient", "1"), V_CO2: V("Abgegebenes CO₂", "CO₂ given off", "ml l"), V_O2: V("Aufgenommenes O₂", "O₂ taken up", "ml l") }, { words: "atmung" }),
  F("alleles", "biology", "genetics", "Allelfrequenzen", "Allele frequencies", "p + q = 1", { p: V("Häufigkeit von A", "Frequency of A", "1 %"), q: V("Häufigkeit von a", "Frequency of a", "1 %") }, { words: "hardy weinberg" }),
  F("recessive", "biology", "genetics", "Hardy-Weinberg: Genotyp aa", "Hardy–Weinberg: genotype aa", "h_aa = q^2", { h_aa: V("Häufigkeit von aa", "Frequency of aa", RATIO), q: V("Häufigkeit von a", "Frequency of a", RATIO) }, { words: "rezessiv allel" }),
  F("carriers", "biology", "genetics", "Hardy-Weinberg: Genotyp Aa", "Hardy–Weinberg: genotype Aa", "h_Aa = 2*p*q", { h_Aa: V("Häufigkeit von Aa", "Frequency of Aa", RATIO), p: V("Häufigkeit von A", "Frequency of A", RATIO), q: V("Häufigkeit von a", "Frequency of a", RATIO) }, { words: "heterozygot überträger allel" }),
  F("pcr", "biology", "genetics", "PCR-Kopien", "PCR copies", "N = N0*(1 + E)^n", { N: V("Kopien am Ende", "Copies at the end", "1"), N0: V("Kopien am Anfang", "Copies at the start", "1"), E: V("Effizienz", "Efficiency", "% 1", "100"), n: V("Zahl der Zyklen", "Number of cycles", "1") }),
  F("cardiac", "biology", "body", "Herzzeitvolumen", "Cardiac output", "HZV = f*SV", { HZV: V("Herzzeitvolumen", "Cardiac output", "l/min ml/min"), f: V("Herzfrequenz", "Heart rate", "1/min"), SV: V("Schlagvolumen", "Stroke volume", "ml l") }, { words: "puls" }),
];

const parsed = new Map<string, { left: Node; right: Node }>();
export function equation(f: Formula) {
  let e = parsed.get(f.id);
  if (!e) {
    const [a, b] = f.eq.split(" = ");
    parsed.set(f.id, (e = { left: read(a, { words: true }).node, right: read(b, { words: true }).node }));
  }
  return e;
}
