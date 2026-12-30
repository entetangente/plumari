export const S = {
  en: {
    add: "Add files", addFolder: "Add folder", openOther: "Open archive",
    emptyOpen: "Drop an archive here", emptyOpenText: "ZIP, TAR, TGZ and GZ open right here, also Word, Excel and e-book files, which are ZIP archives inside. Other files are packed into a new archive.",
    emptyPack: "Drop files or folders here", emptyPackText: "They become one ZIP or TGZ archive, with a password if you like. An existing archive can be opened and changed.",
    content: "Contents", count: (n: number, size: string) => `${n} ${n === 1 ? "file" : "files"}, ${size}`, filter: "Search in archive", noHit: "No file with that name.", more: (n: number) => `${n} more. Use the search to narrow the list.`,
    remove: "Remove", removeDir: (p: string) => `Remove folder ${p}`, clear: "Remove all",
    junk: (n: number) => `${n} hidden system ${n === 1 ? "file" : "files"} from macOS or Windows.`, junkRemove: "Remove them",
    locked: "This archive has a password.", password: "Password", unlock: "Unlock", unlocked: "Password accepted", wrong: "That password does not fit.",
    preview: "Preview", pick: "Choose a file on the left to look at it.", noPreview: "There is no preview for this kind of file.", big: "This file is too large for a preview.", openIn: "Continue with", openHere: "Open this archive", download: "Download", path: "Name and folder", cut: "Beginning of the file",
    pack: "Save archive", name: "File name", format: "Format", newPass: "Password for the new archive", newPassHint: "Encrypted with AES-256. The Windows Explorer cannot open such files, 7-Zip and Keka can. File names stay visible.", noPassTar: "Only ZIP archives can have a password.", save: "Download archive", folder: "Unpack into a folder", working: (a: number, b: number) => `${a} of ${b}`, saved: "Archive downloaded", unpacked: (n: number) => `${n} files unpacked`,
    err: { unsupported: (x: string) => `.${x} archives cannot be opened here yet. ZIP, TAR, TGZ and GZ work.`, broken: () => "The file is damaged or not an archive.", password: () => "Enter the password first.", large: () => "There is not enough memory for this file.", bomb: () => "Unpacked, this archive would be unusually large. plumari does not open it, because such files can bring a computer to a standstill." },
  },
  de: {
    add: "Dateien hinzufügen", addFolder: "Ordner hinzufügen", openOther: "Archiv öffnen",
    emptyOpen: "Archiv hier ablegen", emptyOpenText: "ZIP, TAR, TGZ und GZ öffnen sich direkt hier, auch Word, Excel und E-Books, denn das sind innen ZIP-Archive. Andere Dateien werden in ein neues Archiv gepackt.",
    emptyPack: "Dateien oder Ordner hier ablegen", emptyPackText: "Daraus wird ein ZIP- oder TGZ-Archiv, auf Wunsch mit Passwort. Auch ein vorhandenes Archiv lässt sich öffnen und ändern.",
    content: "Inhalt", count: (n: number, size: string) => `${n} ${n === 1 ? "Datei" : "Dateien"}, ${size}`, filter: "Im Archiv suchen", noHit: "Keine Datei mit diesem Namen.", more: (n: number) => `${n} weitere. Mit der Suche lässt sich die Liste eingrenzen.`,
    remove: "Entfernen", removeDir: (p: string) => `Ordner ${p} entfernen`, clear: "Alle entfernen",
    junk: (n: number) => `${n} versteckte ${n === 1 ? "Systemdatei" : "Systemdateien"} von macOS oder Windows.`, junkRemove: "Entfernen",
    locked: "Dieses Archiv hat ein Passwort.", password: "Passwort", unlock: "Entsperren", unlocked: "Passwort stimmt", wrong: "Dieses Passwort passt nicht.",
    preview: "Vorschau", pick: "Wähle links eine Datei, um sie anzusehen.", noPreview: "Für diese Art Datei gibt es keine Vorschau.", big: "Diese Datei ist zu groß für eine Vorschau.", openIn: "Weiter mit", openHere: "Dieses Archiv öffnen", download: "Herunterladen", path: "Name und Ordner", cut: "Anfang der Datei",
    pack: "Archiv speichern", name: "Dateiname", format: "Format", newPass: "Passwort für das neue Archiv", newPassHint: "Verschlüsselt mit AES-256. Der Windows-Explorer kann solche Dateien nicht öffnen, 7-Zip und Keka schon. Dateinamen bleiben sichtbar.", noPassTar: "Nur ZIP-Archive können ein Passwort haben.", save: "Archiv herunterladen", folder: "In einen Ordner entpacken", working: (a: number, b: number) => `${a} von ${b}`, saved: "Archiv heruntergeladen", unpacked: (n: number) => `${n} Dateien entpackt`,
    err: { unsupported: (x: string) => `.${x}-Archive lassen sich hier noch nicht öffnen. ZIP, TAR, TGZ und GZ gehen.`, broken: () => "Die Datei ist beschädigt oder kein Archiv.", password: () => "Zuerst das Passwort eingeben.", large: () => "Für diese Datei reicht der Speicher nicht.", bomb: () => "Dieses Archiv wäre entpackt ungewöhnlich groß. plumari öffnet es nicht, weil solche Dateien den Computer lahmlegen können." },
  },
};
export type Strings = (typeof S)["en"];
