export const S = {
  en: {
    mode: "Editor", modes: { gradient: "Gradient", shadow: "Shadow", motion: "Motion", type: "Type sizes", radius: "Corners", format: "Format" },
    paste: "Have CSS already? Paste it and it opens in the right editor.", preview: "Preview", code: "CSS", tailwind: "Tailwind", color: "Colour", add: "Add", remove: "Remove", flip: "Reverse",
    kinds: { linear: "Linear", radial: "Radial", conic: "Conic" }, angle: "Angle", stops: "Colours", pos: "Position", space: "Blend in", spaces: { srgb: "sRGB", oklch: "OKLCH", oklab: "OKLab" }, spaceHint: "OKLab avoids the grey middle, OKLCH goes around the colour wheel. Older browsers get the plain line.", stop: (n: number) => `Colour ${n}`, barHint: "Click the bar to add a colour, drag or use the arrow keys to move one.",
    soft: "Build a soft shadow", height: "Height", strength: "Strength", layers: "Layers", layer: (n: number) => `Layer ${n}`, x: "Right", y: "Down", blur: "Blur", spread: "Spread", alpha: "Opacity", inset: "Inside", bg: "Background", box: "Surface",
    curve: "Curve", spring: "Spring", bounce: "Bounce", ms: "Duration", play: "Play again", presets: "Starting point", handle: (n: number) => `Handle ${n}`, springHint: "Written with linear(), which all current browsers know.", moves: { slide: "Move", grow: "Grow", fade: "Fade" },
    vw: "Screen width", from: "smallest", to: "largest", base: "Body text", ratio: "Step factor", up: "Sizes above", down: "Sizes below", unit: "Unit", at: (n: number) => `At ${n} pixels wide`, sample: "Small tools. Big possibilities.", zoomBad: (l: string) => `${l}: grows by more than 2.5 times. Browser zoom may then not reach 200 % for people with low vision.`, zoomOk: "Text can still be zoomed to 200 %.",
    corners: ["Top left", "Top right", "Bottom right", "Bottom left"], split: "Set width and height separately", link: "All the same", across: "across", downw: "down",
    input: "Your CSS", output: "Result", tidy: "Readable", min: "Minified", inPh: "Paste CSS here", saved: (a: string, b: string, p: string) => `${a} to ${b}, ${p} less`, broken: "A bracket is missing or left over. Please check the result.", sampleBtn: "Load example",
  },
  de: {
    mode: "Editor", modes: { gradient: "Verlauf", shadow: "Schatten", motion: "Bewegung", type: "Schriftgrößen", radius: "Ecken", format: "Formatieren" },
    paste: "Schon CSS da? Einfügen, dann öffnet es sich im passenden Editor.", preview: "Vorschau", code: "CSS", tailwind: "Tailwind", color: "Farbe", add: "Hinzufügen", remove: "Entfernen", flip: "Umkehren",
    kinds: { linear: "Linear", radial: "Kreisförmig", conic: "Kegel" }, angle: "Winkel", stops: "Farben", pos: "Position", space: "Mischen in", spaces: { srgb: "sRGB", oklch: "OKLCH", oklab: "OKLab" }, spaceHint: "OKLab vermeidet die graue Mitte, OKLCH geht um den Farbkreis. Ältere Browser bekommen die einfache Zeile.", stop: (n: number) => `Farbe ${n}`, barHint: "Auf den Balken klicken fügt eine Farbe hinzu, ziehen oder Pfeiltasten verschieben sie.",
    soft: "Weichen Schatten bauen", height: "Höhe", strength: "Stärke", layers: "Ebenen", layer: (n: number) => `Ebene ${n}`, x: "Rechts", y: "Unten", blur: "Unschärfe", spread: "Ausdehnung", alpha: "Deckkraft", inset: "Innen", bg: "Hintergrund", box: "Fläche",
    curve: "Kurve", spring: "Feder", bounce: "Schwingen", ms: "Dauer", play: "Noch einmal", presets: "Ausgangspunkt", handle: (n: number) => `Griff ${n}`, springHint: "Geschrieben mit linear(), das alle aktuellen Browser kennen.", moves: { slide: "Bewegen", grow: "Wachsen", fade: "Einblenden" },
    vw: "Bildschirmbreite", from: "kleinste", to: "größte", base: "Fließtext", ratio: "Stufenfaktor", up: "Größen darüber", down: "Größen darunter", unit: "Einheit", at: (n: number) => `Bei ${n} Pixeln Breite`, sample: "Kleine Tools. Große Möglichkeiten.", zoomBad: (l: string) => `${l}: wächst um mehr als das 2,5-Fache. Der Browserzoom erreicht dann für Menschen mit Sehschwäche eventuell keine 200 %.`, zoomOk: "Text lässt sich weiter auf 200 % vergrößern.",
    corners: ["Oben links", "Oben rechts", "Unten rechts", "Unten links"], split: "Breite und Höhe getrennt", link: "Alle gleich", across: "Breite", downw: "Höhe",
    input: "Dein CSS", output: "Ergebnis", tidy: "Lesbar", min: "Verkleinert", inPh: "CSS hier einfügen", saved: (a: string, b: string, p: string) => `${a} auf ${b}, ${p} weniger`, broken: "Eine Klammer fehlt oder ist zu viel. Bitte das Ergebnis prüfen.", sampleBtn: "Beispiel laden",
  },
};
export type Strings = (typeof S)["en"];
