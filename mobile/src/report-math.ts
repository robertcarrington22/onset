import type { Report } from "@/store";

export const tried = (reports: Report[]) => reports.filter((r) => r.went !== "no").length;

// "It didn't happen" and "some of it" count as better than predicted. This never
// falls, so a hard week can't take anything away.
export function hitsBetter(reports: Report[]) {
  const answered = reports.filter((r) => r.happened);
  return {
    predicted: answered.length,
    better: answered.filter((r) => r.happened === "no" || r.happened === "some").length,
  };
}
