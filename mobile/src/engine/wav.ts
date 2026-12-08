// iOS puts an FLLR padding chunk before the audio, so the data chunk has to be
// found by walking the file rather than assumed to sit at byte 44.
export function samplesFrom(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
    const length = view.getUint32(at + 4, true);
    if (id === "data") {
      const count = Math.floor(Math.min(length, bytes.length - at - 8) / 2);
      const out = new Float32Array(count);
      for (let i = 0; i < count; i++) out[i] = view.getInt16(at + 8 + i * 2, true) / 32768;
      return out;
    }
    at += 8 + length + (length % 2);
  }
  return new Float32Array(0);
}
