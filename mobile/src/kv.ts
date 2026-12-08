import Storage from "expo-sqlite/kv-store";

export const readValue = (key: string) => Storage.getItemSync(key);
export const writeValue = (key: string, value: string) => Storage.setItemSync(key, value);
export const removeValue = (key: string) => {
  Storage.removeItemSync(key);
};
