export const readValue = (key: string) => globalThis.localStorage?.getItem(key) ?? null;
export const writeValue = (key: string, value: string) => globalThis.localStorage?.setItem(key, value);
export const removeValue = (key: string) => globalThis.localStorage?.removeItem(key);
