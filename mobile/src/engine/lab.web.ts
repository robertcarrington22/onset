// The browser has no microphone, so the recorder only shows its screens there.
export const startTake = async () => true;
export const dropTake = async () => {};
export const saveTake = async (_kind: string, _line: string): Promise<"saved" | "saved without words" | "nothing"> => "saved";
export const labFile = (): string | null => null;
export const clearLab = () => {};
