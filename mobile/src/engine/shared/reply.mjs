// Copied from server/reply.mjs by scripts/sync-engine.mjs. Edit it there.
// The rule that lets a person finish their sentence.
//
// If a turn plainly stops partway through, the partner must not answer it. The
// model signals that by opening its reply with WAIT_TOKEN. The token has to be
// caught before any text reaches the voice, so the gate holds back the start of
// the stream until it can tell a real reply from the token.

export const WAIT_TOKEN = "[[listening]]";

export function createReplyGate() {
  let held = "";
  let open = false;

  return {
    // Returns { text, wait }. `text` is safe to show and speak. `wait` means
    // the model is holding its reply until the person has finished.
    push(delta) {
      if (open) return { text: delta, wait: false };
      held += delta;
      const start = held.trimStart();
      if (start.startsWith(WAIT_TOKEN)) return { text: "", wait: true };
      if (WAIT_TOKEN.startsWith(start)) return { text: "", wait: false };
      open = true;
      const text = held;
      held = "";
      return { text, wait: false };
    },
    // The stream ended with text still held back: a reply shorter than the token.
    flush() {
      const text = open ? "" : held;
      held = "";
      return text;
    },
  };
}
