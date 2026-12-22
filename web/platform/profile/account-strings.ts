import type { Locale } from "@/lib/i18n";
import type { SyncState } from "../sync/engine";

export const AS = {
  en: {
    title: "Account",
    lead: "An account keeps your setup the same on all your devices. It needs no e-mail address and no password, only a key that your browser makes. Without an account everything works just the same.",
    what: "Your settings, collections, presets and flows are sent, encrypted before they leave this device. Your documents and files stay here.",
    privacy: "Privacy",
    create: "Create account",
    join: "I already have a key",
    keyLabel: "Your key",
    connect: "Connect this device",
    cancel: "Cancel",
    joinHint: "Settings that differ are taken from the account. What only exists here is added to it.",
    linkTitle: "Connect this device to an account?",
    linkText: "This link contains the key of an account. Only continue if the link comes from one of your own devices. Whoever has the key can read the settings you sync.",
    replaces: "This device is already connected to another account. It would be disconnected from it.",
    typo: "This key has a typo. It has 28 letters and digits.",
    unknown: "There is no account for this key. It may have been deleted.",
    failed: "That did not work. Please check your connection and try again.",
    newer: "This account was used with a newer version of plumari. Reload the page and try again.",
    unavailable: "Accounts are not available on this server at the moment. Your settings stay on this device.",
    saveNow: "Keep your key now",
    saveText: "The key is your account. If you lose it and no device is connected any more, nobody can restore the account, not even we.",
    copy: "Copy key",
    download: "Save as file",
    manager: "Save in password manager",
    saved: "I have saved it",
    show: "Show key",
    hide: "Hide key",
    qr: "Connect another device: scan this code with its camera, or enter the key there.",
    sync: "Sync now",
    disconnect: "Disconnect this device",
    renew: "Make a new key",
    renewHint: "If someone else may know your key. Your other devices then have to connect again.",
    renewed: "This is your new key. The old one no longer works.",
    del: "Delete account",
    delHint: "Removes the account from the server. Your settings stay on this device. In backups it disappears after the retention period named in the privacy policy.",
    sure: "Really?",
    fileText: (key: string, url: string) => `plumari account key\n\n${key}\n\nTo connect a device, open ${url} and enter this key.\nKeep this file to yourself: whoever has the key can read your synced settings.\n`,
  },
  de: {
    title: "Konto",
    lead: "Ein Konto hält deine Einstellungen auf all deinen Geräten gleich. Es braucht weder E-Mail-Adresse noch Passwort, nur einen Schlüssel, den dein Browser erzeugt. Ohne Konto funktioniert alles genauso.",
    what: "Übertragen werden deine Einstellungen, Sammlungen, Vorlagen und Abläufe, verschlüsselt, bevor sie dieses Gerät verlassen. Deine Dokumente und Dateien bleiben hier.",
    privacy: "Datenschutz",
    create: "Konto anlegen",
    join: "Ich habe schon einen Schlüssel",
    keyLabel: "Dein Schlüssel",
    connect: "Dieses Gerät verbinden",
    cancel: "Abbrechen",
    joinHint: "Bei Unterschieden gelten die Einstellungen aus dem Konto. Was es nur hier gibt, kommt dazu.",
    linkTitle: "Dieses Gerät mit einem Konto verbinden?",
    linkText: "Dieser Link enthält den Schlüssel eines Kontos. Mach nur weiter, wenn er von einem deiner eigenen Geräte kommt. Wer den Schlüssel hat, kann deine synchronisierten Einstellungen lesen.",
    replaces: "Dieses Gerät ist schon mit einem anderen Konto verbunden und würde davon getrennt.",
    typo: "In diesem Schlüssel steckt ein Tippfehler. Er besteht aus 28 Buchstaben und Ziffern.",
    unknown: "Zu diesem Schlüssel gibt es kein Konto. Vielleicht wurde es gelöscht.",
    failed: "Das hat nicht geklappt. Bitte prüfe deine Verbindung und versuch es noch einmal.",
    newer: "Dieses Konto wurde mit einer neueren Version von plumari benutzt. Lade die Seite neu und versuch es noch einmal.",
    unavailable: "Auf diesem Server gibt es gerade keine Konten. Deine Einstellungen bleiben auf diesem Gerät.",
    saveNow: "Sichere jetzt deinen Schlüssel",
    saveText: "Der Schlüssel ist dein Konto. Wenn du ihn verlierst und kein Gerät mehr verbunden ist, kann niemand das Konto wiederherstellen, auch wir nicht.",
    copy: "Schlüssel kopieren",
    download: "Als Datei sichern",
    manager: "Im Passwortmanager sichern",
    saved: "Ich habe ihn gesichert",
    show: "Schlüssel anzeigen",
    hide: "Schlüssel verbergen",
    qr: "Weiteres Gerät verbinden: Scanne diesen Code mit dessen Kamera oder gib dort den Schlüssel ein.",
    sync: "Jetzt abgleichen",
    disconnect: "Dieses Gerät trennen",
    renew: "Neuen Schlüssel erzeugen",
    renewHint: "Falls jemand anderes deinen Schlüssel kennen könnte. Deine anderen Geräte musst du danach neu verbinden.",
    renewed: "Das ist dein neuer Schlüssel. Der alte funktioniert nicht mehr.",
    del: "Konto löschen",
    delHint: "Entfernt das Konto vom Server. Deine Einstellungen bleiben auf diesem Gerät. Aus Sicherungen verschwindet es nach der Frist, die in der Datenschutzerklärung steht.",
    sure: "Wirklich?",
    fileText: (key: string, url: string) => `plumari Konto-Schlüssel\n\n${key}\n\nUm ein Gerät zu verbinden, öffne ${url} und gib diesen Schlüssel ein.\nGib diese Datei nicht weiter: Wer den Schlüssel hat, kann deine synchronisierten Einstellungen lesen.\n`,
  },
};

export function statusText(s: SyncState, lang: Locale) {
  const time = s.last ? new Intl.DateTimeFormat(lang, { dateStyle: "short", timeStyle: "short" }).format(s.last) : "";
  const de = lang === "de";
  switch (s.status) {
    case "off": return "";
    case "syncing": return de ? "Gleicht ab…" : "Syncing…";
    case "offline": return de ? "Keine Verbindung. Änderungen folgen, sobald du wieder online bist." : "No connection. Changes follow once you are online again.";
    case "locked": return de ? "Pausiert, weil du das Netz für plumari gesperrt hast." : "Paused, because you locked the network for plumari.";
    case "gone": return de ? "Dieses Konto gibt es nicht mehr. Deine Einstellungen sind noch auf diesem Gerät." : "This account no longer exists. Your settings are still on this device.";
    case "newer": return de ? "Eine neuere Version von plumari hat das Konto benutzt. Bitte lade die Seite neu." : "A newer version of plumari has used this account. Please reload the page.";
    case "full": return de ? "Das Konto ist voll. Lösche Vorlagen oder Sammlungen, die du nicht brauchst." : "The account is full. Delete presets or collections you do not need.";
    case "error": return de ? "Abgleich fehlgeschlagen. plumari versucht es später noch einmal." : "Sync failed. plumari will try again later.";
    default: return time ? (de ? `Verbunden, abgeglichen ${time}` : `Connected, synced ${time}`) : de ? "Verbunden" : "Connected";
  }
}
