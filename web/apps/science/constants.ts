/** CODATA 2022 (NIST) and the standard values fixed by definition. `v` is written with a point, `exact` as set by definition. */
type L = { de: string; en: string };
export type Constant = { id: string; sym: string; name: L; v: string; unit: string; exact?: boolean; group: "general" | "electro" | "particles" | "chemistry"; words?: string };
const c = (id: string, group: Constant["group"], sym: string, de: string, en: string, v: string, unit: string, exact = false, words = ""): Constant => ({ id, group, sym, name: { de, en }, v, unit, exact, words });

export const GROUPS: Record<Constant["group"], L> = {
  general: { de: "Allgemein und Mechanik", en: "General and mechanics" },
  electro: { de: "Elektrizität und Licht", en: "Electricity and light" },
  chemistry: { de: "Chemie und Wärme", en: "Chemistry and heat" },
  particles: { de: "Atome und Teilchen", en: "Atoms and particles" },
};
export const CONSTANTS: Constant[] = [
  c("c", "general", "c", "Lichtgeschwindigkeit im Vakuum", "Speed of light in vacuum", "299792458", "m/s", true),
  c("G", "general", "G", "Gravitationskonstante", "Gravitational constant", "6.67430e-11", "m³/(kg·s²)"),
  c("g", "general", "g", "Normfallbeschleunigung", "Standard gravity", "9.80665", "m/s²", true, "erdbeschleunigung ortsfaktor schwerkraft gravity"),
  c("h", "general", "h", "Planck-Konstante", "Planck constant", "6.62607015e-34", "J·s", true, "wirkungsquantum"),
  c("hbar", "general", "ħ", "Reduzierte Planck-Konstante", "Reduced Planck constant", "1.054571817e-34", "J·s", true, "h quer hbar"),
  c("e", "electro", "e", "Elementarladung", "Elementary charge", "1.602176634e-19", "C", true, "elektronenvolt ev"),
  c("eps0", "electro", "ε_0", "Elektrische Feldkonstante", "Vacuum permittivity", "8.8541878188e-12", "F/m", false, "epsilon permittivität"),
  c("mu0", "electro", "μ_0", "Magnetische Feldkonstante", "Vacuum permeability", "1.25663706127e-6", "N/A²", false, "mu permeabilität"),
  c("alpha", "electro", "α", "Feinstrukturkonstante", "Fine-structure constant", "7.2973525643e-3", "1"),
  c("sigma", "electro", "σ", "Stefan-Boltzmann-Konstante", "Stefan–Boltzmann constant", "5.670374419e-8", "W/(m²·K⁴)", true, "strahlung"),
  c("wien", "electro", "b", "Wien-Konstante", "Wien displacement constant", "2.897771955e-3", "m·K", true, "wiensche verschiebung"),
  c("NA", "chemistry", "N_A", "Avogadro-Konstante", "Avogadro constant", "6.02214076e23", "1/mol", true, "loschmidt teilchen mol"),
  c("R", "chemistry", "R", "Universelle Gaskonstante", "Molar gas constant", "8.314462618", "J/(mol·K)", true, "ideales gas"),
  c("kB", "chemistry", "k_B", "Boltzmann-Konstante", "Boltzmann constant", "1.380649e-23", "J/K", true),
  c("F", "chemistry", "F", "Faraday-Konstante", "Faraday constant", "96485.33212", "C/mol", true, "elektrolyse nernst"),
  c("Vm", "chemistry", "V_m", "Molares Volumen (0 °C, 1013,25 hPa)", "Molar volume (0 °C, 1013.25 hPa)", "22.41396954", "l/mol", true, "normbedingungen gas"),
  c("Vm1", "chemistry", "V_m", "Molares Volumen (0 °C, 1000 hPa)", "Molar volume (0 °C, 1000 hPa)", "22.71095464", "l/mol", true, "standardbedingungen stp gas"),
  c("atm", "chemistry", "p_n", "Normdruck", "Standard atmosphere", "101325", "Pa", true, "luftdruck atm"),
  c("T0", "chemistry", "T_0", "Nullpunkt der Celsius-Skala", "Zero of the Celsius scale", "273.15", "K", true, "celsius kelvin gefrierpunkt"),
  c("u", "particles", "u", "Atomare Masseneinheit", "Atomic mass constant", "1.66053906892e-27", "kg", false, "dalton"),
  c("me", "particles", "m_e", "Masse des Elektrons", "Electron mass", "9.1093837139e-31", "kg", false, "elektronenmasse"),
  c("mp", "particles", "m_p", "Masse des Protons", "Proton mass", "1.67262192595e-27", "kg", false, "protonenmasse"),
  c("mn", "particles", "m_n", "Masse des Neutrons", "Neutron mass", "1.67492750056e-27", "kg", false, "neutronenmasse"),
  c("Rinf", "particles", "R_∞", "Rydberg-Konstante", "Rydberg constant", "10973731.568157", "1/m"),
  c("a0", "particles", "a_0", "Bohrscher Radius", "Bohr radius", "5.29177210544e-11", "m"),
  c("muB", "particles", "μ_B", "Bohrsches Magneton", "Bohr magneton", "9.2740100657e-24", "J/T"),
];
