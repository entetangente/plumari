/** Password app logic: random passwords, passphrases, PINs and a strength check that never leaves the device. */
const rnd = (n: number) => {
  // Rejection sampling avoids modulo bias.
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
};

export const SETS = { upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", lower: "abcdefghijklmnopqrstuvwxyz", digits: "0123456789", symbols: "!@#$%^&*()-_=+[]{};:,.?/" };
export type CharOpts = { length: number; upper: boolean; lower: boolean; digits: boolean; symbols: boolean; ambig: boolean; exclude: string };

export function pool(o: CharOpts) {
  const sets = (Object.keys(SETS) as (keyof typeof SETS)[]).filter((k) => o[k]).map((k) => [...SETS[k]].filter((c) => !(o.ambig && /[lI1O0o|]/.test(c)) && !o.exclude.includes(c)).join("")).filter(Boolean);
  return sets;
}
/** Every chosen set appears at least once, the rest is drawn from all of them, then shuffled. */
export function password(o: CharOpts) {
  const sets = pool(o);
  if (!sets.length) return "";
  const all = sets.join("");
  const n = Math.max(sets.length, Math.min(256, o.length));
  const out = sets.map((s) => s[rnd(s.length)]);
  while (out.length < n) out.push(all[rnd(all.length)]);
  for (let i = out.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join("");
}
export const charBits = (o: CharOpts) => Math.max(pool(o).length, Math.min(256, o.length)) * Math.log2(Math.max(1, pool(o).join("").length));

/* About 400 to 500 short, common, easy to type words per language: almost 9 bits each. */
const DE = "abend acker adler affe alarm alpen ampel angel anker apfel april arena arm armut atem atlas auge august auto axt bach backe bad bahn ball band bank bar bart bass bau bauch baum beere beet berg besen bett biene bier bild birne bitte blatt blau blei blick blitz blume boden bogen bohne boot brot bruder brust buch bude bund burg busch butter dach dame damm dampf dank datum daumen decke deich dichter dienst ding docht dolch donner dorf dose draht drache duft dunst ecke efeu ehre eiche eimer eis eisen elch ende engel ente erbse erde esel essig eule fabel faden fahne falke farbe fass faust feder fee feld fell fels fenster ferne fest feuer fichte figur film fisch flagge flamme flasche fleck flocke floh flur fluss fohlen form forst frage frau frost frucht fuchs funke gabel gans garten gast geige geld gemse gerste geist gipfel glas glocke glut gold gras griff grube gruss gurke gurt hafen hafer hagel hahn haken halle hals hammer hand harfe hase haus haut hecht hecke hefe heide held helm hemd herbst herz heu hexe himmel hirsch hitze hobel hof honig horn hose huhn hund hut hutte igel insel jacke jagd jahr juli juni kabel kaffee kahn kakao kalb kamel kamm kanne kante kappe karte kater katze kegel keller kerze kessel kette kiefer kind kino kirche kissen kiste klang klee knopf koch koffer kohl komet kopf korb korn kran kranz kraut krebs kreide kreis krone krug kuchen kugel kuh kurve lachs lager lamm lampe land lanze laterne laub lauch leder lehm leiter lerche licht lied linde linse liste loch loewe luchs luft lunge mais mantel marder markt maske mauer maus meer mehl meise messer milch minze mittag mond moor moos morgen motte mowe muehle mund muschel musik mutter nabel nacht nadel nagel name nase nebel nest netz nixe norden nudel nuss oase ofen ohr onkel oper orgel osten otter paket palme panda papier park pass pech pelz perle pfad pfanne pfau pferd pflaume pilz pinsel planet platz pokal pony post preis puder pult puppe quark quelle rabe rad rahmen rakete rasen rast rauch raum regen reh reif reis rinde ring rippe robbe rock rose rost rotor ruder ruhe saal sack saft sage salz samen sand sattel satz schaf schal schatz schiff schild schnee schrank schuh schule see segel seife seil senf sessel sieb silber sirup sofa sohn sommer sonne spatz spiegel spinne sport stadt stahl stall stamm stern stiefel stier stift stock storch strand strom stuhl sturm suppe tafel tag tal tanne tante tasche tasse tau taube teich teller tiger tisch toast tomate topf tor torte traum treppe tropfen tuch tulpe turm uhr ufer ulme vase vater veilchen vogel volk wabe wagen wal wald wand wange wanne wasser watte weber weg weide wein weizen welle welt wespe wetter wiese wind winter wolke wolle wort wurm wurst zahl zahn zange zaun zebra zelt zettel ziege ziel zimmer zitrone zucker zug zunge zweig zwerg";
const EN = "acid acorn actor adult agent alarm album alley amber angel ankle apple apron arena armor arrow aspen atlas attic aunt award bacon badge bagel baker bamboo banjo barn basil basin beach beard beast bench berry bison blade blank blaze blend bloom board boat bonus booth boots bowl brain brass bread brick bride brook broom brush bucket buddy bugle bunny cabin cable cactus camel candy canoe canyon cargo carpet carrot castle cedar chain chalk charm cheek chess chief chimney cider cinema circle citrus clam cliff cloak clock cloud clover coach coast cobra cocoa comet coral cork couch cousin crane crayon cream creek crown crumb crystal cube cupid curtain cushion daisy dance dawn delta denim desert diary dingo dinner dolphin donkey dragon drawer dream drum duck dune eagle earth easel echo eel elbow elder elk ember engine fable falcon fancy feast fern ferry fiber field finch flame flask fleet flint flour flute foam forest fossil fox frame frost fruit fudge galaxy garden garlic gecko giant ginger glacier glass globe glove goat goose grain grape gravy grove guitar gull habit hammer harbor harp hawk hazel heart hedge helmet herb heron hill hippo honey hoof horse hotel hound house igloo inlet iris island ivory jacket jaguar jelly jewel jockey judge juice kayak kettle kitten kiwi koala ladder lagoon lake lamp lantern lark laser lava lemon lily lime linen lion lizard llama lobster locket lodge lotus lunar lynx magnet mango maple marble market meadow melon metal meteor mint mirror mitten mole monkey moose moss motor mouse mule music nectar needle nest nickel noodle north nut oak oasis ocean olive onion opera orbit orchid otter owl oyster paddle palace panda paper parade parrot pasta peach pearl pebble pecan pencil pepper piano pickle pillow pilot pine pirate pizza planet plum pocket polar pony poppy potato prism pumpkin puppy quail quartz quilt rabbit radar radio raft rain raven reef ribbon rice river robin rocket rose ruby saddle safari salad salmon salt sand satin scarf school scout seal shadow shark shell shore silver sketch skunk sloth snail snow socket sofa spark spider spoon spring squid stamp star stone storm stove straw stream sugar summer sunset swan sweater syrup table taco tango tapir tea tent thunder tiger timber toast tomato torch tower trail train tree trout tulip tuna turtle tutor umbrella unicorn valley vapor velvet violin volcano wagon walnut walrus water wave wheat whale willow window winter wizard wolf wombat wool yacht yarn yeti yogurt zebra zero";
export const WORDS = { de: [...new Set(DE.split(" "))], en: [...new Set(EN.split(" "))] };

export type PhraseOpts = { words: number; sep: string; caps: boolean; number: boolean; lang: "de" | "en" };
export function passphrase(o: PhraseOpts) {
  const list = WORDS[o.lang];
  const w = Array.from({ length: Math.min(12, Math.max(3, o.words)) }, () => list[rnd(list.length)]).map((x) => (o.caps ? x[0].toUpperCase() + x.slice(1) : x));
  if (o.number) w[rnd(w.length)] += String(rnd(100));
  return w.join(o.sep);
}
export const phraseBits = (o: PhraseOpts) => Math.min(12, Math.max(3, o.words)) * Math.log2(WORDS[o.lang].length) + (o.number ? Math.log2(100 * Math.min(12, Math.max(3, o.words))) : 0);

const WEAK_PINS = /^(\d)\1+$|^(0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)|^(19|20)\d\d$/;
export function pin(len: number) {
  const n = Math.min(12, Math.max(4, len));
  for (;;) {
    const p = Array.from({ length: n }, () => rnd(10)).join("");
    if (!WEAK_PINS.test(p) && new Set(p).size > 2) return p;
  }
}

/* Strength check: entropy of the character pool, lowered for what attackers try first. */
const COMMON = "123456 123456789 12345678 password passwort qwerty qwertz 111111 12345 1234567 hallo hallo123 schatz ficken iloveyou admin welcome letmein monkey dragon sunshine master football fussball baseball shadow superman michael daniel jessica 000000 abc123 password1 passwort1 123123 654321 1q2w3e4r test test123 lol123 killer starwars princess login geheim sommer winter berlin hamburg muenchen bayern schalke dortmund".split(" ");
const KEYROWS = ["qwertzuiop", "qwertyuiop", "asdfghjkl", "yxcvbnm", "zxcvbnm", "1234567890", "abcdefghijklmnopqrstuvwxyz"];
export type Finding = "common" | "word" | "sequence" | "repeat" | "date" | "short" | "oneClass" | "leet";
export function check(input: string) {
  const pw = input.slice(0, 256);
  const findings: Finding[] = [];
  const low = pw.toLowerCase();
  const unleet = low.replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!]/g, "i").replace(/0/g, "o").replace(/[$5]/g, "s").replace(/7/g, "t");
  let size = 0;
  if (/[a-z]/.test(pw)) size += 26;
  if (/[A-Z]/.test(pw)) size += 26;
  if (/\d/.test(pw)) size += 10;
  if (/[^a-zA-Z0-9]/.test(pw)) size += 33;
  // "aaaaaaaa" or "abcabcabc" only counts the part that is repeated, twice.
  const core = pw.replace(/(.{1,40}?)\1+/g, (all, part: string) => (all.length > 2 ? part + part : all));
  let bits = core.length * Math.log2(Math.max(size, 1));
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((r) => r.test(pw)).length;
  if (COMMON.includes(low) || COMMON.includes(low.replace(/[\d\W_]+$/, "")) || COMMON.some((c) => c.length > 4 && /[a-z]/.test(c) && low.includes(c))) {
    findings.push("common");
    bits = Math.min(bits, 10);
  } else if (unleet !== low && COMMON.some((c) => c.length > 4 && unleet.includes(c))) {
    findings.push("leet");
    bits = Math.min(bits, 18);
  }
  const words = [...WORDS.de, ...WORDS.en].filter((w) => w.length >= 4 && unleet.includes(w));
  if (words.length && !findings.length) {
    findings.push("word");
    // A word counts like one pick from a big dictionary, not like its letters.
    const covered = words.reduce((n, w) => n + w.length, 0);
    bits -= Math.max(0, covered * Math.log2(Math.max(size, 1)) - words.length * 15);
  }
  for (const row of KEYROWS)
    for (let i = 0; i + 4 <= row.length; i++) {
      const run = row.slice(i, i + 4);
      if (low.includes(run) || low.includes([...run].reverse().join(""))) {
        if (!findings.includes("sequence")) findings.push("sequence");
        bits -= 8;
      }
    }
  if (/(.)\1{2,}/.test(pw) || /^(.+)\1+$/.test(pw)) {
    findings.push("repeat");
    bits -= 10;
  }
  if (/(19|20)\d\d|\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(pw)) {
    findings.push("date");
    bits -= 8;
  }
  if (pw.length < 10) findings.push("short");
  if (pw && classes === 1) findings.push("oneClass");
  bits = Math.max(0, Math.round(bits));
  return { bits, score: bits < 28 ? 0 : bits < 45 ? 1 : bits < 65 ? 2 : bits < 90 ? 3 : 4, findings };
}
/** Seconds to try half of all options at 10 billion guesses per second (a strong offline attack on a fast hash). */
export const crackSeconds = (bits: number) => Math.pow(2, bits - 1) / 1e10;
