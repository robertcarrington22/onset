// What a line has to be before it goes in the practice bank. One file per sound in
// raw/, one line per row: length <tab> place <tab> text. build.mjs turns them into the
// bank the app ships.
import { initialSound } from "../analyze.mjs";
import { lineProblem, loadedCount, SOUNDS, LENGTH_WORDS } from "../lines.mjs";

export { SOUNDS };
export const PLACES = ["order", "phone", "meet", "work", "shop", "help", "doctor", "home", "out"];

// How many of each length: one word, 2-3 words, 4-8, 9-15, a short paragraph.
const FULL = [230, 450, 720, 420, 110], LESS = [130, 320, 540, 300, 85], FEW = [60, 150, 300, 170, 50];
export const target = (sound) => (sound === "z" ? FEW : ["v", "y", "u", "j", "ch", "sh"].includes(sound) ? LESS : FULL);
// Sounds English doesn't start many words with. Their lines need fewer of them.
const SCARCE = new Set(["z", "v", "y", "u", "j", "ch", "sh", "e", "i"]);
const SCARCE_MIN = [1, 1, 1, 2, 3];

// Words spelled with one sound and said with another. initialSound() goes by spelling,
// so none of these may open a line: the person would be practicing the wrong sound.
const SAID_DIFFERENTLY = /^(one|ones|once|oneself|hour\w*|honest\w*|honou?r\w*|heir\w*|herb\w*|chef\w*|chicago|charlotte|chicago|chiffon|champagne|chandelier|chauffeur|chic|chute|michigan|chris\w*|chord\w*|chorus\w*|choir\w*|chem\w*|chaos|chaotic|character\w*|chrome|chronic\w*|cholesterol|chlorine|giant\w*|gigantic|gym\w*|gentle\w*|gently|gem\w*|gene|genes|genera\w*|generous\w*|genius\w*|genre\w*|genuine\w*|german\w*|germ\w*|george|georgia|gerald|geo\w*|gesture\w*|gin|ginger\w*|gina|giraffe\w*|gist|gypsy|sure\w*|sugar\w*|who|whose|whom|whole\w*|thomas|thai\w*|thames|thyme|theresa|us[aei]\w*|usu\w*|uni[a-z]*|uk|utah|uten\w*|util\w*|uranus|urine|uruguay|europ\w*|euro\w*|eu\w*|ewe|x-?ray\w*|xmas|cello|ciao|czech|schedule\w*x|ouija|tsunami|sean|jose|jalape\w*|juan|julio|quinoa|pneum\w*)$/i;
const OFF_LIMITS = /\b(kill\w*|murder\w*|suicid\w*|gun|guns|shoot\w*|rape\w*|sex\w*|drunk|vodka|whiske?y|beer|wine|cocaine|heroin|god|jesus|church|trump|biden|republican\w*|democrat\w*|abortion|cancer|dead|die|died|dying|death|funeral|hell|damn|crap|stupid|idiot|ugly|fat|nervous|anxious|anxiety|embarrass\w*|asham\w*)\b/i;

// Nothing that comments on how someone talks, or that sounds like a lesson.
const ABOUT_TALKING = /\b(speaking|speak up|speech\w*|practi[cs]\w*|pronounc\w*|mumbl\w*|accent|tongue|lisp|voice|voices|quieter|louder)\b/i;
// Fillers are a way around a block for a lot of people who stutter. Never scripted.
const FILLER = /\b(um+|uh+|er|erm|hmm+|uh-huh|uh-oh)\b/i;

const plain = (s) => s.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean);

export function problem(text, sound, length, place) {
  if (!PLACES.includes(place)) return "place";
  if (!(length >= 0 && length <= 4)) return "length code";
  const why = lineProblem(text, [sound], length);
  if (why === "thin" && SCARCE.has(sound) && loadedCount(text, [sound]) >= (sound === "u" && length === 4 ? 2 : SCARCE_MIN[length])) { /* fine */ } else if (why) return why;
  if (SAID_DIFFERENTLY.test((plain(text)[0] ?? "").replace(/'(s|d|ll|re|ve)$/, ""))) return "said with another sound";
  if (OFF_LIMITS.test(text)) return "off limits";
  if (ABOUT_TALKING.test(text)) return "about talking";
  if (FILLER.test(text)) return "filler word";
  if (length < 4 && /[.!,;:]$/.test(text)) return "ends with punctuation";
  if (length === 4 && !/[.?]$/.test(text)) return "paragraph needs an end";
  if (/[!"“”()_*#/\\\d]|—|–/.test(text)) return "symbols or digits (write numbers as words)";
  if (/'/.test(text)) return "use a curly apostrophe ’";
  if (text[0] !== text[0].toUpperCase()) return "capital";
  return "";
}

/** Drops exact repeats and near copies. Keeps the first of each. */
export function keepFresh(rows) {
  const keys = new Set(), index = new Map(), openers = new Map(), kept = [], dropped = [];
  for (const row of rows) {
    const ws = plain(row.text), key = ws.join(" ").replace(/'/g, ""), set = new Set(ws);
    let why = keys.has(key) ? "repeat" : "";
    if (!why && row.length >= 2) {
      const start = row.sound + row.length + ws.slice(0, 3).join(" ");
      if ((openers.get(start) ?? 0) >= 4) why = "same first three words more than 4 times";
      else {
        const near = new Map();
        for (const w of set) for (const k of index.get(w) ?? []) near.set(k, (near.get(k) ?? 0) + 1);
        for (const [k, same] of near) {
          const other = kept[k].size;
          if (same / (set.size + other - same) >= 0.7) { why = `nearly the same as "${kept[k].row.text}"`; break; }
        }
      }
      if (!why) openers.set(start, (openers.get(start) ?? 0) + 1);
    }
    if (why) { dropped.push({ ...row, why }); continue; }
    keys.add(key);
    if (row.length >= 2) for (const w of set) { if (!index.has(w)) index.set(w, []); index.get(w).push(kept.length); }
    kept.push({ row, size: set.size });
  }
  return { kept: kept.map((k) => k.row), dropped };
}

export function parse(body, sound) {
  return body.split(/\r?\n/).filter((l) => l.trim()).map((l) => {
    const [length, place, ...text] = l.split("\t");
    return { sound, length: Number(length), place: (place ?? "").trim(), text: text.join(" ").replace(/'/g, "’").replace(/\s+/g, " ").trim() };
  });
}
