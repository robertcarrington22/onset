// Their own lines, kept on the phone. Newest first, the same line never twice.
import { dayKey } from "@/plan";
import { update } from "@/store";

const KEEP = 40;

export function addLine(raw: string): boolean {
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return false;
  update((s) => {
    const rest = (s.myLines ?? []).filter((l) => l.text.toLowerCase() !== text.toLowerCase());
    return { myLines: [{ id: `l${Date.now().toString(36)}`, text, on: dayKey() }, ...rest].slice(0, KEEP) };
  });
  return true;
}
