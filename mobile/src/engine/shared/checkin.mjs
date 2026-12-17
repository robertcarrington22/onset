// Copied from server/checkin.mjs by scripts/sync-engine.mjs. Edit it there.
// The check-in: eight answers in, a Speech score and a Mind score out.
//
// Rules it has to keep, each one tested in checkin.test.mjs:
//   1. More water is always better. Every question points the same way, so nothing
//      is flipped. Mixing directions makes people misread and lowers reliability.
//   2. Staying quiet must not pay. Effort, worry and bad moments all drop in a week
//      of not talking, so the old questions scored hiding above trying. Speech now asks
//      how much of what you wanted to say got said. Mind asks about the same moments
//      every time (a call tomorrow, someone hearing you), whatever the week held.
//   3. A score is the plain average of its four answers, times ten.
//   4. A skipped question stands in with the person's usual answer, so skipping can't
//      move the score. Fewer than three real answers is no score.
//   5. "Up" and "down" are against the average of their last three check-ins, and only
//      from 10 points (12 when there is one to compare with). Answers wobble by about
//      a point on their own; five points was a coin toss.
//
// This is not a validated clinical scale, and the scores can't be compared between
// people or between the two halves. Only with the person's own earlier ones.

export const WEEK = "Over the past week";
export const NOW = "As you feel right now";

export const ASKS = [
  { ask: "How loose did talking feel", when: WEEK, low: "very tense", high: "fully loose", up: "Talking felt looser", down: "Talking felt tenser" },
  { ask: "When you got stuck, did you stay with the word", when: WEEK, low: "never", high: "every time", up: "You stayed with stuck words more", down: "Staying with stuck words was harder" },
  { ask: "How often did you say the word you meant", when: WEEK, low: "never", high: "always", up: "You said the word you meant more", down: "You swapped words more" },
  { ask: "How much of what you wanted to say did you say", when: WEEK, low: "none of it", high: "all of it", up: "You said more of what you wanted to", down: "More went unsaid" },
  { ask: "How ready are you to make a phone call tomorrow", when: NOW, low: "not at all", high: "completely", up: "You feel readier to make a call", down: "A phone call feels harder" },
  { ask: "How okay is it if someone hears you stutter", when: NOW, low: "not at all", high: "completely", up: "Being heard stuttering feels more okay", down: "Being heard stuttering feels harder" },
  { ask: "If you get stuck tomorrow, how easily could you let it go", when: NOW, low: "not at all", high: "completely", up: "Hard moments feel easier to let go", down: "Hard moments feel harder to let go" },
  { ask: "How okay are you with being someone who stutters", when: NOW, low: "not at all", high: "completely", up: "You’re more okay with stuttering", down: "Stuttering is bothering you more" },
];

const mean = (list) => list.reduce((sum, x) => sum + x, 0) / list.length;
const real = (x) => typeof x === "number" && x >= 0 && x <= 10;

/** One half. `answers` and each of `earlier` hold eight answers, oldest first, null for skipped. */
function half(answers, earlier, start) {
  const at = [0, 1, 2, 3].map((k) => start + k);
  const before = earlier.filter((one) => at.filter((k) => real(one[k])).length >= 3).slice(-3);
  const usual = at.map((k) => {
    const known = before.map((one) => one[k]).filter(real);
    return known.length ? mean(known) : null;
  });
  const given = at.map((k) => (real(answers[k]) ? answers[k] : null));
  if (given.filter(real).length < 3) return { score: null, change: null, says: "Not enough answers for a score" };

  const score = Math.round(mean(given.map((x, k) => x ?? usual[k]).filter(real)) * 10);
  if (!before.length) return { score, change: null, says: "Your starting point" };

  // Only questions answered both now and before can show a change.
  const both = [0, 1, 2, 3].filter((k) => given[k] !== null && usual[k] !== null);
  const moves = both.map((k) => given[k] - usual[k]);
  const moved = (moves.reduce((sum, x) => sum + x, 0) / 4) * 10;
  if (Math.abs(moved) < (before.length === 1 ? 12 : 10) - 1e-9) return { score, change: 0, says: "About your usual" };

  const way = Math.sign(moved);
  const most = both[moves.reduce((best, x, k) => (x * way > moves[best] * way ? k : best), 0)];
  const change = way * Math.round(Math.abs(moved));
  return { score, change, says: `${way > 0 ? "Up" : "Down"} ${Math.abs(change)}. ${ASKS[start + most][way > 0 ? "up" : "down"]}` };
}

export function checkIn(answers, earlier = []) {
  return { speech: half(answers, earlier, 0), mind: half(answers, earlier, 4) };
}
