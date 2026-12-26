import type { Lang } from "./academic-words";

/**
 * Word lists for "Kürzen", written for plumari.
 *
 * One rule per line: pattern => what to write instead, "-" leaves it out. $1 is the ending that was found.
 * plumari puts the replacement into the text with one click, so it has to fit the sentence whatever stands
 * around it: same gender, same case, same word order. Where the sentence has to be rebuilt, "? " in front
 * makes it a tip without a button.
 */
const E = "(e[nmrs]?|er|es)?";
const NUMBER = "(?= (?:\\d|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwölf|mehreren))";
/** "die Geschwindigkeit der Reaktion, die …": the rest would lose what it belongs to. */
const END = "(?!, (?:d[aei]\\p{Ll}* |welche))";
const DONE = "(?: [\\p{L}\\d-]+){0,5} (?:durchgeführt|durchführen|durchzuführen|vorgenommen|vorzunehmen|vornehmen)";
const doing = (noun: string, verb: string) => `(?:${noun})${DONE} => ? ${verb}`;

export const SHORTER: Record<Lang, string> = {
  de: `
(?:aufgrund|auf Grund|wegen|infolge|angesichts) der Tatsache, dass|bedingt durch die Tatsache, dass => weil
(?:trotz|ungeachtet) der Tatsache, dass => obwohl
unter der (?:Voraussetzung|Bedingung), dass|für den Fall, dass|im Falle?, dass => wenn
zum (?:jetzigen|gegenwärtigen|heutigen|aktuellen) Zeitpunkt => derzeit
zu einem späteren Zeitpunkt => später
zu einem früheren Zeitpunkt => früher
(?:zu keiner Zeit|zu keinem Zeitpunkt) => nie
zu jeder Zeit|zu jedem Zeitpunkt => jederzeit
unter (?:Zuhilfenahme|Verwendung) von|mit Hilfe von|mithilfe von => mit
im Rahmen (?:der vorliegenden|dieser) Arbeit|in der vorliegenden Arbeit => in dieser Arbeit
zum Zwecke? der(?= (?:\\p{Ll}+en )?\\p{Lu}[\\p{Ll}-]*(?:ung|ion|tät|heit|keit|yse)(?!\\p{L})) => zur
nichtsdesto(?:trotz|weniger) => trotzdem
darüber hinaus|des Weiteren|des weiteren => außerdem
im Anschluss (?:daran|hieran) => danach
aus diesem Grunde? => deshalb
an dieser Stelle => hier
im Laufe der Zeit|im Verlauf der Zeit => mit der Zeit
(?:im Großen und Ganzen|alles in allem|insgesamt gesehen) => insgesamt
in kein(?:st)?er Weise => nicht
in der Regel|in den meisten Fällen(?!,| der| des| von| in) => meist
in vielen Fällen(?!,| der| des| von| in) => oft
in (?:manchen|einigen) Fällen(?!,| der| des| von| in) => manchmal
die Art und Weise => die Art
voll und ganz => völlig
einzig und allein => allein
nach und nach => allmählich
mit Ausnahme von => außer
in der Nähe von => nahe
in Höhe von(?= \\d) => von
über einen Zeitraum von${NUMBER}|für einen Zeitraum von${NUMBER} => für
bei einer Temperatur von(?= \\d) => bei
auf eine Temperatur von(?= \\d) => auf
bereits schon|schon bereits => bereits
(?:nochmals|wieder) erneut|erneut (?:nochmals|wieder) => erneut
ebenfalls auch|auch ebenfalls => ebenfalls
lediglich nur|nur lediglich => nur
(?:ungefähr|etwa|circa) (?:ungefähr|etwa|circa|ca\\.)(?= )|ca\\. (?:ungefähr|etwa|circa)(?= ) => etwa
weiter fortgesetzt => fortgesetzt
gemeinsam zusammen|zusammen gemeinsam => gemeinsam
neu renoviert => renoviert
am optimalsten => optimal
Zukunftsprognose(n)? => Prognose$1
Endresultat(en|e|s)? => Resultat$1
Gesamtsumme(n)? => Summe$1
Zeitdauer => Dauer
Rückantwort(en)? => Antwort$1
Testversuch(en|es|e|s)? => Versuch$1
Einzelindividu(um|en|ums) => Individu$1
(?:es )?(?:ist|sei|muss|soll|sollte)(?: es)?(?: (?:hier|hierbei|dabei|auch|noch|an dieser Stelle|wichtig|jedoch|zudem|außerdem))*,? (?:darauf hinzuweisen|darauf hingewiesen(?: werden)?|zu erwähnen|erwähnt(?: werden)?|anzumerken|angemerkt(?: werden)?|zu beachten|festzuhalten|festgehalten werden|gesagt werden), dass => ? !
es lässt sich (?:festhalten|sagen|feststellen), dass|es kann (?:gesagt|festgehalten|festgestellt) werden, dass => ? !
eine (?:Vielzahl|große Anzahl|große Zahl|große Menge) (?:von|an) => ? viele
in der Lage(?: \\p{L}+){0,6} zu|(?:ist|sind|war|waren) in der Lage => ? können
${doing("Untersuchung(?:en)?", "untersuchen")}
${doing("Messung(?:en)?", "messen")}
${doing("Berechnung(?:en)?", "berechnen")}
${doing("Bestimmung(?:en)?", "bestimmen")}
${doing("Analysen?", "analysieren")}
${doing("Befragung(?:en)?", "befragen")}
${doing("Auswertung(?:en)?", "auswerten")}
${doing("Titration(?:en)?", "titrieren")}
${doing("Änderung(?:en)?|Veränderung(?:en)?", "ändern")}
(?:Verwendung|Anwendung) (?:finden|findet|fand|fanden|gefunden)|zu[rm] (?:Anwendung|Einsatz) (?:kommen|kommt|kam|kamen|gekommen) => ? verwenden
unter Beweis (?:stellen|stellt|stellte|gestellt) => ? beweisen
zum Ausdruck (?:bringen|bringt|brachte|gebracht) => ? ausdrücken
in (?:Erwägung|Betracht) (?:ziehen|zieht|zog|gezogen) => ? erwägen
(?:eine|die) Entscheidung(?: \\p{L}+){0,3} (?:treffen|trifft|traf|getroffen) => ? entscheiden
`,
  en: `
(?:due to|because of|owing to|in view of|in light of) the fact that => because
(?:despite|in spite of|regardless of) the fact that => although
in order to => to
in the event that|under the condition that => if
until such time as => until
at (?:this|the present|the current) (?:point in time|time|moment)(?! of) => currently
at a later (?:date|time|point in time) => later
prior to => before
subsequent to => after
by means of|with the (?:help|aid) of|through the use of => with
in the absence of => without
in close proximity to|in the vicinity of => near
for the purpose of => for
with regards? to|in relation to|in regard to => about
(?:is|are) able to|(?:has|have) the ability to => can
(?:was|were) able to|had the ability to => could
a (?:large|great|high) number of|a multitude of => many
the (?:vast )?majority of(?! (?:the|these|those|them|this|that|our|their|its|his|her|my|all)(?!\\p{L})) => most
(?:it is (?:important|interesting|worth|necessary) (?:to note|noting|to mention|mentioning|to point out)|it should be (?:noted|mentioned|pointed out)|it (?:must|can) be (?:noted|said)|note) that => -
on a (daily|weekly|monthly|yearly) basis => $1
in many cases(?!,| of| where) => often
in most cases(?!,| of| where) => usually
in some cases(?!,| of| where) => sometimes
for this reason => therefore
over a period of(?= \\d)|for a period of(?= \\d) => for
at a temperature of(?= \\d) => at
to a temperature of(?= \\d) => to
each and every => every
first and foremost => first
past history => history
end result(s)? => result$1
final outcome => outcome
basic fundamentals => fundamentals
future (plans?|predictions?) => $1
repeat again => repeat
combined together => combined
(?:investigation|analysis|measurement|examination|evaluation|calculation)s? (?:of|on)?(?: \\p{L}+){0,5} (?:was|were) (?:carried out|conducted|performed|made) => ? investigate, analyse, measure
(?:carr(?:y|ied) out|conduct(?:ed)?|perform(?:ed)?) an? (?:\\p{L}+ )?(?:investigation|analysis|examination|evaluation) => ? investigate, analyse, examine
(?:made|make|makes) (?:a|the) decision => ? decide
(?:gives?|gave) an indication => ? indicate
`,
};

/** Left out only in the middle of a sentence; "Eigentlich ist …" would lose its first place. */
export const FILLER: Record<Lang, string> = {
  de: "eigentlich|quasi|sozusagen|gewissermaßen|regelrecht|schlichtweg|schlicht und einfach|ganz einfach|irgendwie|durchaus|geradezu|im Grunde genommen|im Grunde|im Endeffekt|an und für sich|letzten Endes|im Prinzip|natürlich(?= (?:auch|sehr|nicht|nur|die|der|das))",
  en: "really|basically|actually|literally|essentially|quite|in fact|as a matter of fact|sort of|kind of(?= \\p{L}+(?:ed|ing|ly))",
};

/** The word of the subject for something that is described in everyday words. */
export const TERMS: Record<Lang, string> = {
  de: `
(?:Geschwindigkeit|Schnelligkeit) der (?:chemischen )?Reaktion${END} => Reaktionsgeschwindigkeit
Aufnahme von Elektronen|Elektronenaufnahme => Reduktion
Abgabe von Elektronen|Elektronenabgabe => Oxidation
Aufnahme von Protonen => Protonierung
Abgabe von Protonen => Deprotonierung
(?:Spaltung|Aufspaltung|Zersetzung|Zerlegung) (?:durch|mit) Wasser => Hydrolyse
(?:Spaltung|Aufspaltung|Zersetzung|Zerlegung) (?:durch|mit) (?:elektrische[mn] )?Strom => Elektrolyse
(?:Spaltung|Zersetzung) durch (?:Hitze|Wärme) => Thermolyse
Säure-Basen?-Reaktion => Protolyse
(?:Übertragung|Weitergabe) (?:der|von) Wärme${END} => Wärmeübertragung
Änderung der Temperatur${END} => Temperaturänderung
(?:Erhöhung|Steigerung) der Temperatur${END} => Temperaturerhöhung
Änderung des Volumens${END} => Volumenänderung
Änderung der Konzentration${END} => Konzentrationsänderung
Menge (?:an|der|von) Energie${END} => Energiemenge
Gehalt an (Wasser|Sauerstoff|Stickstoff|Alkohol|Eisen) => $1gehalt
wärmeabgebend${E} => exotherm$1
wärmeaufnehmend${E} => endotherm$1
wasserliebend${E} => hydrophil$1
(?:wasserabweisend|wassermeidend|wasserabstoßend)${E} => hydrophob$1
fettliebend${E} => lipophil$1
giftig${E} => toxisch$1
durchsichtig${E} => transparent$1
krebserregend${E} => karzinogen$1
ansteckend${E} => infektiös$1
wurde fest(?=[.,;]) => erstarrte
wird fest(?=[.,;]) => erstarrt
Erdanziehung(?:skraft)? => Gravitation
Fehler (?:bei der Messung|beim Messen)${END} => Messfehler
Ergebnis(sen|se|ses)? der Messung(?:en)?${END} => Messergebnis$1
Wert(en|es|e|s)? der Messung(?:en)?${END} => Messwert$1
Aufbau des Versuch(?:e?s)${END} => Versuchsaufbau
Durchführung des Versuch(?:e?s)${END} => Versuchsdurchführung
Durchschnittswert(en|es|e|s)? => Mittelwert$1
im Durchschnitt => im Mittel
Vermutung => Hypothese
Vermutungen => Hypothesen
Vorhersage(n)? => Prognose$1
ausgerechnet(?=[.,;]| (?:werden|wurden?|wird|haben|hat|worden)(?!\\p{L})) => berechnet
herausgefunden => ermittelt
Herzinfarkt(en|es|e|s)? => Myokardinfarkt$1
Lungenentzündung => Pneumonie
Lungenentzündungen => Pneumonien
Blutvergiftung => Sepsis
Blutarmut => Anämie
Preissteigerungsrate(n)? => Inflationsrate$1
Bluthochdruck|hohe[rmn]? Blutdruck => ? Hypertonie
Zuckerkrankheit => ? Diabetes mellitus
Knochenbr(?:uch|üche[n]?|uchs) => ? Fraktur
Blutgerinnseln?s? => ? Thrombus
Bauchspeicheldrüse => ? Pankreas
Temperatur, bei der(?: [\\p{L}-]+){1,5} (?:siedet|kocht|verdampft) => ? Siedepunkt
Temperatur, bei der(?: [\\p{L}-]+){1,5} (?:schmilzt|flüssig wird) => ? Schmelzpunkt
Stoff, der(?: [\\p{L}-]+){1,5} Reaktion(?: [\\p{L}-]+)? beschleunigt => ? Katalysator
Energie, die(?: [\\p{L}-]+){1,6} (?:Start|Starten|Auslösen|Beginn)(?: [\\p{L}-]+){0,4} (?:nötig|notwendig|erforderlich|gebraucht|benötigt)(?: (?:ist|wird))? => ? Aktivierungsenergie
`,
  en: `
(?:speed|rate) of (?:the )?(?:chemical )?reaction => reaction rate
(?:gain|uptake) of electrons => reduction
loss of electrons => oxidation
splitting (?:by|with) water => hydrolysis
splitting (?:by|with) (?:electricity|electric current) => electrolysis
change (?:in|of) (?:the )?temperature => temperature change
transfer of heat => heat transfer
heat-releasing => exothermic
heat-absorbing => endothermic
water-loving => hydrophilic
water-(?:hating|repellent|repelling) => hydrophobic
fat-loving => lipophilic
poisonous => toxic
see-through => transparent
cancer-causing => carcinogenic
error(s)? (?:in|of) the measurements? => measurement error$1
average value(s)? => mean$1
worked out(?= (?:the|as|by|from|using)) => calculated
heart attack(s)? => myocardial infarction$1
high blood pressure => hypertension
blood poisoning => sepsis
broken bones? => ? fracture
blood clots? => ? thrombus
temperature at which(?: [\\p{L}-]+){1,5} boils => ? boiling point
temperature at which(?: [\\p{L}-]+){1,5} melts => ? melting point
`,
};
