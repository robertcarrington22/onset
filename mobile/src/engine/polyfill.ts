// profile.mjs clones plain JSON with structuredClone, which Hermes doesn't have.
if (typeof globalThis.structuredClone !== "function") {
  globalThis.structuredClone = (<T,>(value: T): T => JSON.parse(JSON.stringify(value))) as typeof structuredClone;
}
