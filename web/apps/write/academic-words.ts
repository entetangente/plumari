/**
 * Word lists for the academic style check, written for plumari, not taken from a corpus or dictionary.
 *
 * One rule per line: pattern => what to write instead. A pattern is a regular expression for whole words.
 * "=" in front keeps the case, for words that also exist as a noun ("halt" and "der Halt").
 * Instead of a replacement a rule can give a reason: "-" leave out, "#" say how much or when,
 * "?" show why, "~" judges instead of describing, "@" speaks to the reader, "_" write it out.
 * Only list what is wrong in nearly every paper: a hint that is often false makes people ignore all of them.
 */
export type Lang = "en" | "de";

export const CASUAL: Record<Lang, string> = {
  de: `
= (?:ge)?kriegt|kriegen|kriege|kriegst|kriegten? => erhalten, bekommen
= hinkriegen|hinzukriegen|hinbekommen|hingekriegt => erreichen, umsetzen
= mitkriegen|mitgekriegt|mitbekommen => bemerken, erfahren
gucken|guckt|guckte|guckten|geguckt|angucken|angeguckt|anzugucken => ansehen, betrachten
= halt => -
= (?<![Ss]eit )eh => ohnehin
sowieso => ohnehin
irgendwie => -
irgendwas => etwas
= nix => nichts
= bloß => nur
= mega|voll krass => sehr
krass(?:e[nmrs]?|er[ens]?)? => stark, deutlich
geil(?:e[nmrs]?)? => ~
= cool(?:e[nmrs]?)? => ~
= super => sehr gut
= toll(?:e[nmrs]?)? => gelungen, überzeugend
= total => vollständig, sehr
blöd(?:e[nmrs]?|erweise)?|doof(?:e[nmrs]?)? => ungünstig
Quatsch|Blödsinn|Schwachsinn => unzutreffend
kaputt(?:e[nmrs]?)?|kaputt(?:gehen|gegangen|machen|gemacht) => defekt, beschädigt
= klappen|klappt|klappte|klappten|geklappt => gelingen, funktionieren
(?:ein )?bisschen => etwas, geringfügig
jede Menge(?! \\p{Lu}(?!\\p{L}))(?= \\p{L}) => zahlreiche, viel
haufenweise|massenhaft|tonnenweise|ein Haufen => zahlreiche, viel
Leuten? => Personen, Menschen
Kids => Kinder
Kram|Zeugs? => Gegenstände, Material
(?<!in )Sachen => Gegenstände, Aspekte
rausfinden|rauszufinden|rausgefunden => herausfinden, ermitteln
= raus(?:kommen|kommt|gekommen|holen|geholt|gehen|geht|suchen|gesucht|nehmen|genommen|lassen|gelassen|stellen|gestellt) => heraus…
= rein(?:kommen|kommt|gekommen|gehen|geht|passen|passt|stecken|gesteckt|schreiben|geschrieben|schauen) => hinein…, herein…
= runter|runter(?:laden|geladen|gehen|geht|gegangen|setzen|gesetzt|brechen|gebrochen|kommen) => herunter…, hinunter…
= rauf|rauf(?:gehen|geht|setzen|gesetzt|laden|geladen) => herauf…, hinauf…
= rum|rum(?:probieren|probiert|kommen|gekommen|spielen|liegen|machen) => herum…
= dran => daran
= drin => darin
= drauf => darauf
= drüber => darüber
= drunter => darunter
= noch ?mal => erneut, noch einmal
= erst ?mal => zunächst
= (?:schon|einfach|gerade|grad|kurz|halt|guck|schau) mal => -
mach(?:e|t|en|te|ten)?(?: \\p{L}+){0,2} Sinn|Sinn (?:gemacht|mach(?:t|en|te|ten)) => sinnvoll sein
okay|= ok => angemessen
= riesig(?:e[nmrs]?)?|riesengroß(?:e[nmrs]?)? => sehr groß
= (?:echt|voll)(?= (?:gut|schlecht|schwer|leicht|viele?|wenige?|krass|cool|spannend|interessant|wichtig|schwierig|nett|schön|teuer)) => sehr
kapier(?:en|t|e|te|ten) => verstehen
= gecheckt|checken|checkt => prüfen, verstehen
Infos? => Informationen
= Unis? => Universität
Handys? => Mobiltelefon, Smartphone
unterm Strich => insgesamt
am Ende des Tages => letztlich
Pi mal Daumen => ungefähr
unter die Lupe (?:genommen|nehmen|nimmt) => untersuchen
unter den Teppich (?:gekehrt|kehren) => verschweigen
auf dem Schirm => berücksichtigen
= (?:geht|gibt|hat|ist|war|wenn|ob|wie|macht|läuft|ging|gab|wär|wäre|wars)['’]s => _
= hab|(?<= )['’]nen?|(?<= )['’]n => _
naja|na ja|tja|ups|hihi|haha|lol|sorry|hey|äh|ähm => -
= (?:verdammt|verflucht)(?:e[nmrs]?)?|Schei(?:ß|ss)e|= schei(?:ß|ss)\\p{Ll}*|beschissen(?:e[nmrs]?)? => ~
= du|dich|dir|dein(?:e[nmrs]?)? => @
`,
  en: `
gonna => going to
wanna => want to
gotta => have to
kinda|sorta => somewhat
a lot of|lots of|loads of|tons of|a bunch of|plenty of => many, much
(?<!not )a lot => considerably, often
a couple of => two, several
(?:a )?(?:little|tiny) bit => slightly
stuff => material, aspects
kids? => child, children
guys? => people, participants
folks => people
(?:got|gotten) => obtained, received, became
= get|gets|getting => obtain, receive, become
awesome|cool(?= (?:thing|idea|way|feature|stuff))|amazing(?:ly)? => ~
crazy|insane(?:ly)? => ~
super(?= (?:easy|hard|important|fast|slow|nice|interesting|useful)) => very
totally => completely
okay|ok => acceptable
anyways? => -
figured? out|figuring out => determine
find out|found out|finding out => determine, discover
(?:looks?|looked|looking) into => investigate, examine
(?:goes|go|going|went) up => increase, rise
(?:goes|go|going|went) down => decrease, fall
(?:comes?|came|coming) up with => develop, propose
(?:gets?|got|getting) rid of => remove, eliminate
(?:messed|mess|screwed|screw) up => fail, disrupt
(?:deals?|dealt) with => address, treat
nowadays|these days => currently, today
at the end of the day => ultimately
in a nutshell => in summary
big deal => important
yeah|yep|nope|lol|haha|wow|hey|oops|sorry => -
damn(?:ed)?|shit(?:ty)?|fuck\\p{L}*|crap(?:py)? => ~
\\p{L}+n['’]t|(?:I|you|we|they)['’](?:m|re|ve|ll|d)|(?:it|that|there|he|she|what|here)['’](?:s|ll|d)|let['’]s => _
you|your|yours|yourself => @
`,
};

export const VAGUE: Record<Lang, string> = {
  de: `
eigentlich|quasi|sozusagen|gewissermaßen|regelrecht|schlichtweg|schlicht und einfach|ganz einfach => -
= wirklich|geradezu|durchaus => -
ziemlich => #
extrem(?= \\p{L})|unglaublich|unheimlich|wahnsinnig|unfassbar => #
selbstverständlich|offensichtlich|zweifellos|zweifelsohne|logischerweise|ganz klar|ohne Zweifel|= natürlich(?! (?:vorkomm|entst|beding|gewachs|auftret)) => ?
bekanntlich|bekanntermaßen => ?
interessanterweise|leider|glücklicherweise|erstaunlicherweise|überraschenderweise|erfreulicherweise|bedauerlicherweise|komischerweise => ~
wunderbar(?:e[nmrs]?)?|schrecklich(?:e[nmrs]?)?|furchtbar(?:e[nmrs]?)?|genial(?:e[nmrs]?)?|großartig(?:e[nmrs]?)?|fantastisch(?:e[nmrs]?)?|traumhaft(?:e[nmrs]?)? => ~
heutzutage|in der heutigen Zeit|in letzter Zeit|irgendwann|seit langem => #
irgendwo|irgendwelche[nrs]?|irgendein(?:e[nmrs]?)? => genauer benennen
immer mehr (?:Menschen|Personen|Unternehmen|Firmen|Kinder|Jugendliche) => #
(?<!Internet der |Lauf der |Stand der |vor allen )Dingen? => Aspekte, Merkmale
ein Stück weit => teilweise
und so weiter => vollständig aufzählen
`,
  en: `
really|basically|literally|simply put|sort of|kind of(?= \\p{L}+(?:ed|ing|ly)) => -
actually => -
extremely|incredibly|unbelievably|hugely => #
pretty(?= (?:much|good|bad|clear|high|low|large|small|well|strong|weak|obvious|sure|easy|hard)) => #
obviously|of course|clearly|undoubtedly|without (?:a )?doubt|needless to say => ?
interestingly|unfortunately|fortunately|luckily|sadly|surprisingly => ~
wonderful(?:ly)?|terrible|terribly|horribl[ey]|perfectly|brilliant(?:ly)?|fantastic(?:ally)? => ~
somehow|someday|somewhere => be more specific
(?:a )?(?:good|bad) things? => aspect, result
(?:many|some|these|other|several|important) things => aspects, factors
since the dawn of time|throughout history => #
and so on|and so forth => give the full list
more and more (?:people|companies|children) => #
`,
};

/** Statements that lean on research without naming it. Only shown when the sentence has no reference. */
export const CLAIM: Record<Lang, string> = {
  de: `
(?:Studien|Untersuchungen|Forschungsergebnisse|Forschungen|Statistiken|Umfragen|Expert(?:en|innen)|Forschende|Forscher(?:innen)?|Wissenschaftler(?:innen)?|Fachleute)(?: haben| konnten)? (?:zeigen|belegen|beweisen|bestätigen|sagen|behaupten|gezeigt|bewiesen|belegt|meinen|sind sich einig|gehen davon aus|warnen) => 
(?:Studien|Untersuchungen|Expert(?:en|innen)|Umfragen|Statistiken) zufolge => 
(?:laut|nach) (?:einer Studie|einer Umfrage|Studien|Expert(?:en|innen)|Statistiken|Umfragen|Untersuchungen) => 
(?:eine|die) Studie (?:zeigt|belegt|beweist|bestätigt|ergab) => 
(?:es ist |ist )?(?:allgemein |hinlänglich )bekannt => 
wissenschaftlich (?:bewiesen|erwiesen|belegt)|es ist (?:bewiesen|erwiesen) => 
man weiß|jeder weiß|alle wissen|jeder kennt => 
`,
  en: `
(?:studies|research|surveys|statistics|experts|scientists|researchers)(?: have| has)? (?:shows?|proves?|proven?|shown|suggests?|suggested|says?|claims?|believe|agree|confirms?|confirmed|found|indicates?|demonstrated?) => 
according to (?:studies|research|experts|scientists|a study|a survey|statistics|surveys) => 
(?:a|one) (?:recent )?study (?:shows?|showed|found|proves|suggests) => 
it is (?:well |widely |commonly |generally )?known|it is (?:a )?(?:well-known|widely accepted|proven)(?: fact)? => 
everyone knows|everybody knows|we all know|scientifically proven => 
`,
};

export const PERSON: Record<Lang, string> = {
  de: "ich|mich|mir|mein(?:e[nmrs]?)?|wir|uns|unser(?:e[nmrs]?)?|= man",
  en: "= (?<!(?:Type|War|Part|Phase|Chapter|Table|Figure|Section|Class|Grade|Stage|Level|Group) )I(?= \\p{Ll})|(?<!\\p{L}\\.)me|my|myself|= [Ww]e|us|= [Oo]ur|ourselves",
};

/* ---------- specialist language ---------- */

/** Endings that Greek and Latin terms share. EVERYDAY below holds the ones everybody uses. */
export const TERM_ENDING: Record<Lang, RegExp> = {
  de: /(?:ism(?:us|en)|ität(?:en)?|logien?|logisch|gra(?:ph|f)ien?|gra(?:ph|f)isch|metrien?|metrisch|skopien?|skopisch|genesen?|synthes(?:en?|is)|hypothesen?|analysen?|lysen?|lytisch|kinasen?|(?:er|et|ox|ept|lip|in|yl)asen?|(?:kos|br|yt|ir|ar|kr|kl|ph|ps|ch|ul|yl|el|un|in|en|ur|os)osen?|itis|itiden|isierung(?:en)?|ifizierung(?:en)?|ifikation(?:en)?|[ae]tion(?:en)?|[ktpus]tion(?:en)?|sion(?:en)?|(?:[mlt]|(?<!g)r)enz(?:en)?|[inrlpdt]anz(?:en)?|[tds]iv|istisch|amisch|atisch|etisch|otisch|omisch|orisch|onal|oide?|ophyll|plasma|nomien?|pathien?|therapien?|parameter|koeffizient(?:en)?|index|quotient(?:en)?|matri(?:x|zen)|operator(?:en)?|vektor(?:en)?|faktor(?:en)?|ismen)$/,
  en: /(?:olog(?:y|ies|ical|ically|ist|ists)|ometr(?:y|ic|ical|ies)|(?<!photo)graph(?:ic|ical)|i[sz]ations?|ification|osis|oses|itis|lys[ie]s|lytic|synthes[ie]s|hypothes[ie]s|genesis|(?:[tl]|s)ivity|icity|istic(?:al|ally)?|isms?|omial|scop(?:y|ic)|otropic|ynamics?|(?:kin|mer|lip|te|ox)ase|ation|ational|ential|entials|ative|etic|omic|omics|onomy|opath(?:y|ic)|oids?|coefficients?|parameters?|matri(?:x|ces)|vectors?|quotients?|variance)$/,
};

const set = (s: string) => new Set(s.trim().split(/\s+/));
/** They have such an ending and are still everyday words. Compared without inflection, see base(). */
export const EVERYDAY: Record<Lang, Set<string>> = {
  de: set(`information situation station nation generation aktion option position portion tradition million funktion produktion diskussion version pension mission passion reaktion kombination dekoration reservation organisation
    region religion infektion operation lektion redaktion konzentration motivation gratulation kommunikation präsentation reklamation auktion attraktion saison sensation emotion illusion explosion aggression depression kommission
    konkurrenz konferenz frequenz tendenz lizenz residenz intelligenz existenz differenz grenz tanz ganz glanz kranz schwanz bilanz distanz finanz allianz instanz distanz toleranz arroganz eleganz pflanz schanz lanz ferienz
    aktiv positiv negativ relativ intensiv attraktiv massiv kreativ exklusiv effektiv definitiv motiv objektiv kollektiv primitiv naiv inklusive alternativ fiktiv sportiv initiativ detektiv
    dramatisch automatisch praktisch romantisch sympathisch fantastisch politisch historisch theoretisch komisch organisatorisch musikalisch telefonisch optimistisch pessimistisch touristisch realistisch problematisch systematisch diplomatisch asiatisch demokratisch
    international national regional emotional professionell personal original optional traditional
    qualität realität universität aktivität kapazität nationalität elektrizität spezialität identität normalität publizität stabilität solidarität kriminalität mentalität priorität autorität
    tourismus journalismus mechanismus organismus fotografie geografie biografie grafisch fotografisch biologie technologie psychologie technologisch logisch therapie sympathie theologie
    phase nase base rose dose hose vase blase analyse faktor traktor index tourismus realisierung ausgrenz`),
  en: set(`information situation station nation generation education organization organisation application location vacation conversation relation relational foundation donation reservation national international association population publication
    presentation communication combination operation operational celebration decoration invitation reputation motivation imagination destination transportation registration consideration expectation explanation education educational recreation recreational
    creative native alternative negative relative relatives initiative representative decorative essential potential presidential residential confidential influential energetic athletic magnetic graphic graphical economic comic comics technology technologies
    technological activity electricity publicity simplicity realistic optimistic artistic statistic characteristic tourism criticism journalism mechanism mechanisms organism prism inclination observation preparation determination dedication occupation occupational
    synthetic pathetic sympathetic genetic poetic cosmetic domestic aviation plantation taxation hesitation exploration obligation temptation accusation limitation sensation sensational stagnation graduation elevation relaxation salvation illustration citation variation inspiration administration cooperation separation evaluation creation duration ration nation vocation frustration irritation admiration congregation legislation negotiation conservation reservation restoration`),
};

/** Words of academic writing in every subject, without inflection. */
export const ACADEMIC: Record<Lang, Set<string>> = {
  de: set(`hypothese these theorie theorem axiom methodik methodisch methodologie empirisch empirie signifikant signifikanz korrelation korrelieren kausal kausalität variable varianz median stichprobe befund paradigma diskurs diskursiv
    operationalisieren konstrukt validität reliabilität objektivität evidenz evident deskriptiv induktiv deduktiv normativ kognitiv qualitativ quantitativ interdisziplinär implizit explizit implizieren inhärent heuristik heuristisch
    postulieren postulat falsifizieren verifizieren validieren konstatieren resultieren differenzieren klassifizieren kategorisieren quantifizieren aggregieren determinieren induzieren katalysieren synthetisieren interpretieren rekonstruieren approximieren
    subsumieren tradieren etablieren generieren manifestieren modellieren simulieren extrapolieren kodieren
    hinsichtlich bezüglich diesbezüglich demnach folglich infolgedessen demzufolge mithin mittels anhand demgegenüber nachfolgend vorliegend zugrunde insofern sofern wohingegen gleichwohl indes respektive hingegen
    untersuchungsgegenstand forschungsfrage forschungsstand forschungslücke erkenntnisinteresse datenerhebung datenauswertung datengrundlage versuchsaufbau versuchsperson kontrollgruppe wirkungsgrad grenzwert messwert messunsicherheit standardabweichung mittelwert grundgesamtheit
    konsolidierung konsolidieren osmose enzym substrat protein molekül katalysator membran reagenz rezeptor ligand isotop polymer elektron photon entropie enthalpie kinetik thermodynamik algorithmus topologie semantik syntax syntaktisch semantisch ontologie epistemologie hermeneutik exegese dialektik ästhetik metapher narrativ
    norm rechtsnorm tatbestand rechtsprechung judikatur anspruchsgrundlage inflation deflation elastizität rendite liquidität aggregat dichotomie ambivalenz ambivalent heterogen homogen stringent kohärent kohärenz konsistent konsistenz plausibel plausibilität redundant
    synthese genese symptom ätiologie pathogenese diagnostik chronisch akut therapeutisch klinisch prävalenz inzidenz kohorte placebo integral derivat funktional differential matrix eigenwert konvergenz konvergieren
    sozialisation habitus milieu hegemonie partizipation intervention legitimation legitimität institution soziologisch ökonomisch ökonometrisch juristisch linguistisch rezeption intertextualität konnotation denotation`),
  en: set(`hypothesis hypotheses theorem axiom framework methodology empirical empirically significant significantly significance correlation correlate causal causality variable variables variance median sample findings paradigm discourse construct validity reliability evidence evident
    descriptive inductive deductive normative cognitive qualitative quantitative interdisciplinary implicit explicit imply implies inherent heuristic heuristics postulate falsify verify validate assess constitute constitutes comprise comprises facilitate derive derived denote denotes infer inferred inference
    respectively furthermore moreover therefore thus hence whereas thereby consequently nevertheless nonetheless notwithstanding albeit regarding concerning aforementioned preceding subsequent subsequently
    underlying predominantly approximately substantially considerable considerably notably
    enzyme substrate protein molecule catalyst membrane reagent receptor ligand isotope polymer electron photon entropy enthalpy kinetics thermodynamics algorithm algorithms topology semantics syntax syntactic semantic ontology epistemology epistemic hermeneutics exegesis dialectic aesthetics metaphor narrative
    jurisdiction statute inflation elasticity liquidity aggregate dichotomy ambivalence ambivalent heterogeneous homogeneous stringent coherent coherence consistent consistency plausible redundant
    genesis symptom aetiology etiology pathogenesis diagnostic chronic acute therapeutic clinical prevalence incidence cohort placebo integral derivative functional differential matrix eigenvalue convergence convergent equilibrium stochastic asymptotic
    socialisation socialization habitus milieu hegemony participation intervention legitimacy institutional sociological econometric linguistic reception connotation phenomenon phenomena spectrum spectra coefficient equation equations stimulus stimuli cortex neural tissue specimen specimens threshold`),
};

/** Short forms that need no explanation in a paper. */
export const KNOWN_SHORT = set("EU USA US UK UN UNO NATO WHO UNESCO OECD DDR BRD DNA DNS RNA RNS ATP HIV AIDS PC CD DVD TV USB PDF HTML URL DOI ISBN ISSN GPS IT KI AI SMS CDU CSU SPD FDP AFD ARD ZDF BMW VW BGB STGB GG DIN ISO ID OK AG GMBH LTD NS IQ CEO VOL NO ET AL UV PH AM PM BC AD CE BCE NASA FBI CIA BBC HTTP HTTPS WWW QR NRW TU FU HU LMU ETH MIT");
