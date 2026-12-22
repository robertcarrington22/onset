// The browser build exists to check screens. Nothing is recorded here, so a turn
// comes back with the sample transcript in src/engine/api.web.ts. The voice line
// is the one thing that listens: see src/voice-line-view.web.tsx.
export type Permission = "granted" | "denied" | "undetermined";

export type LineStatus = { source: "wave" | "meter" | "none"; tries: number; trouble: string };

export default {
  permission: async (): Promise<Permission> => "granted",
  requestPermission: async () => true,
  start: async () => "sample://turn",
  stop: async (): Promise<string | null> => "sample://turn",
  next: async (): Promise<string | null> => "sample://turn",
  cancel: async () => {},
  showLine: async () => {},
  lineStatus: undefined as undefined | (() => Promise<LineStatus>),
  play: async (_uri: string) => true,
  stopPlaying: async () => {},
};
