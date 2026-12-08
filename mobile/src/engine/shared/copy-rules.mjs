// Copied from server/copy-rules.mjs by scripts/sync-engine.mjs. Edit it there.
// What Onset never says, enforced in code because a prompt alone will leak.
// The list comes from design/UX-SPEC.md section 4. Each phrase either comments
// on how someone is speaking or fills a silence that belongs to them.
//
// Replies are checked one sentence at a time, before any of it reaches the
// voice. A sentence that breaks a rule is dropped, and the rest still goes out.

const BANNED = [
  // Pace and nerves
  /\btake your time\b/i,
  /\bno rush\b/i,
  /\bslow down\b/i,
  /\btake a (deep |big |slow )?(breath|moment)\b/i,
  /\bbreathe\b/i,
  /\bcalm down\b/i,
  /\bwhenever you'?re ready\b/i,
  /\bno pressure\b/i,
  /\bit'?s (okay|ok)\b/i,
  /\bdon'?t worry\b/i,
  /\b(just|try to|need to|should|can|please)\s+relax\b/i,
  /^\s*relax\b/i,
  /\bjust (say|speak|try|get it out|spit it out)\b/i,
  // Checking on a silence
  /\bare you still there\b/i,
  /\bstill with me\b/i,
  /\bwhat are you trying to say\b/i,
  // Filling in
  /\bdid you mean\b/i,
  // Praise for speaking
  /\bgood job\b/i,
  /\byou'?re doing great\b/i,
  /\byou did it\b/i,
  /\bthat was smooth\b/i,
  /\bsmoothly\b/i,
  /\bfluent(ly)?\b/i,
  /\b(speech|speaking|talking|stutter\w*)\b[^.!?]*\bbetter\b/i,
];

export function breaksCopyRules(text) {
  const plain = text.replace(/[‘’]/g, "'");
  return BANNED.some((rule) => rule.test(plain));
}

const SENTENCE_END = /[.!?…]+["')\]]*\s+/g;

// Buffers a stream into sentences and passes on only the ones that are allowed.
export function createSentenceFilter(emit) {
  let buffer = "";
  const check = (sentence) => {
    if (breaksCopyRules(sentence)) {
      console.warn("[onset] dropped a sentence under the copy rules");
      return;
    }
    emit(sentence);
  };

  return {
    push(delta) {
      buffer += delta;
      let cut = 0;
      for (const match of buffer.matchAll(SENTENCE_END)) {
        const end = match.index + match[0].length;
        check(buffer.slice(cut, end));
        cut = end;
      }
      buffer = buffer.slice(cut);
    },
    flush() {
      const rest = buffer;
      buffer = "";
      if (rest.trim()) check(rest);
    },
  };
}
