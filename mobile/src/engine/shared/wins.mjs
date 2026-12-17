// Copied from server/wins.mjs by scripts/sync-engine.mjs. Edit it there.
// Win count, opened: how many wins, over a stretch of time, as bars.
//
// Days come in as { "2026-12-16": 2 }. A bar is a day for a week or a month, a week for
// three or six months, a month for a year. "All" picks whichever keeps it readable.
// Days with no wins are left empty. Nothing here averages, ranks, sets a goal or
// compares one stretch with the last: a quiet week is not a worse one.

export const RANGES = ["week", "month", "3m", "6m", "year", "all"];
const DAY = 86400000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Day keys are handled in UTC so a clock change can never drop or double a day.
const at = (key) => Date.parse(`${key}T00:00:00Z`);
const keyOf = (t) => new Date(t).toISOString().slice(0, 10);
const short = (t) => { const d = new Date(t); return `${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}`; };

function everyDays(days, end, size, count) {
  return Array.from({ length: count }, (_, i) => {
    const from = end - (size * (count - i) - 1) * DAY;
    let n = 0;
    for (let k = 0; k < size; k++) n += days[keyOf(from + k * DAY)] ?? 0;
    const d = new Date(from);
    return { n, from, name: size === 1 ? `on ${DAYS[d.getUTCDay()]}, ${short(from)}` : `in the week of ${short(from)}` };
  });
}

function everyMonth(days, end, count) {
  const e = new Date(end), sums = {};
  for (const [k, n] of Object.entries(days)) sums[k.slice(0, 7)] = (sums[k.slice(0, 7)] ?? 0) + n;
  return Array.from({ length: count }, (_, i) => {
    const from = Date.UTC(e.getUTCFullYear(), e.getUTCMonth() - (count - 1 - i), 1), d = new Date(from);
    const far = d.getUTCFullYear() !== e.getUTCFullYear() ? ` ${d.getUTCFullYear()}` : "";
    return { n: sums[keyOf(from).slice(0, 7)] ?? 0, from, name: `in ${MONTHS[d.getUTCMonth()]}${far}`, month: d.getUTCMonth() };
  });
}

export function winBars(days, today, range) {
  const end = at(today), first = Object.keys(days).filter((k) => days[k] > 0 && k <= today).sort()[0] ?? today;
  if (range === "week") return everyDays(days, end, 1, 7);
  if (range === "month") return everyDays(days, end, 1, 30);
  if (range === "3m") return everyDays(days, end, 7, 13);
  if (range === "6m") return everyDays(days, end, 7, 26);
  if (range === "year") return everyMonth(days, end, 12);
  const age = Math.round((end - at(first)) / DAY) + 1;
  if (age <= 30) return everyDays(days, end, 1, Math.max(7, age));
  if (age <= 182) return everyDays(days, end, 7, Math.ceil(age / 7));
  const a = new Date(at(first)), b = new Date(end);
  return everyMonth(days, end, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() + 1);
}

// Two whole-number marks on the side, never more: the top and halfway.
const ceiling = (n) => [2, 4, 6, 10, 20, 30, 40, 60, 80, 100, 200, 400].find((x) => x >= n) ?? Math.ceil(n / 500) * 500;

/**
 * Everything the page shows for one range. `pick` is the bar under a finger, or null.
 * Bars are drawn in a w by h box, side marks to the right of it.
 */
export function winView(days, today, range, pick = null, w = 312, h = 190) {
  const bars = winBars(days, today, range), total = bars.reduce((n, b) => n + b.n, 0);
  const top = ceiling(Math.max(1, ...bars.map((b) => b.n))), step = w / bars.length;
  const wide = Math.min(30, Math.max(3, step * (bars.length > 20 ? 0.62 : 0.56)));
  const shape = (b, i) => {
    if (!b.n) return "";
    const tall = Math.max(5, (h * b.n) / top), x = step * i + (step - wide) / 2, y = h - tall, r = Math.min(wide / 2, 7, tall);
    const f = (v) => +v.toFixed(1);
    return `M${f(x)} ${h}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}H${f(x + wide - r)}Q${f(x + wide)} ${f(y)} ${f(x + wide)} ${f(y + r)}V${h}Z`;
  };
  const on = pick !== null && bars[pick]?.n ? pick : null;

  const labels = [];
  bars.forEach((b, i) => {
    const d = new Date(b.from), prev = i ? new Date(bars[i - 1].from) : null, middle = step * (i + 0.5);
    if (b.month !== undefined) { if (bars.length <= 12 || i % Math.ceil(bars.length / 12) === 0) labels.push([middle, MONTHS[b.month][0]]); }
    else if (bars.length <= 7 && range !== "3m") labels.push([middle, DAYS[d.getUTCDay()][0]]);
    else if (b.name.startsWith("on ")) { if ((bars.length - 1 - i) % 7 === 0) labels.push([middle, String(d.getUTCDate())]); }
    else if (prev && d.getUTCMonth() !== prev.getUTCMonth()) labels.push([middle, MONTHS[d.getUTCMonth()].slice(0, 3)]);
  });

  const n = on === null ? total : bars[on].n, since = range === "all" ? Object.keys(days).filter((k) => days[k] > 0).sort()[0] ?? today : keyOf(bars[0].from);
  return {
    n, total, top, labels,
    says: `${n === 1 ? "win" : "wins"} ${on === null ? `since ${short(at(since))}` : bars[on].name}`,
    rest: bars.map((b, i) => (on === null ? i !== bars.length - 1 : i !== on) ? shape(b, i) : "").join(""),
    lit: shape(bars[on ?? bars.length - 1], on ?? bars.length - 1),
    read: bars.filter((b) => b.n).map((b) => `${b.n} ${b.name}`).join(", "),
  };
}

/** The bar nearest a finger that has something in it, or null when there are none. */
export function winNear(days, today, range, x, w = 312) {
  const bars = winBars(days, today, range), at_ = x / (w / bars.length) - 0.5;
  let best = null;
  bars.forEach((b, i) => { if (b.n && (best === null || Math.abs(i - at_) < Math.abs(best - at_))) best = i; });
  return best;
}
