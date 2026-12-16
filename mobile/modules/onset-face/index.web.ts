// The browser build has no face tracking, so Practice runs on the mic alone.
export type Permission = "granted" | "denied" | "undetermined";
export type FaceRows = { keys: string[]; rows: number[][] };

export default {
  supported: () => false,
  permission: async (): Promise<Permission> => "denied",
  requestPermission: async () => false,
  start: async () => false,
  next: async (): Promise<FaceRows> => ({ keys: [], rows: [] }),
  stop: async (): Promise<FaceRows> => ({ keys: [], rows: [] }),
  cancel: async () => {},
};
