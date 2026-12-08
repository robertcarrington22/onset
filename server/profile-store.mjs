// One JSON file per profile under data/, for the local dev server.

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { emptyProfile } from "./profile.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(here, "..", "data");

function file(id) {
  const safe = String(id || "default").replace(/[^a-z0-9_-]/gi, "").slice(0, 40) || "default";
  return path.join(DATA_DIR, `profile-${safe}.json`);
}

export async function loadProfile(id) {
  try {
    const raw = await fs.readFile(file(id), "utf8");
    return { ...emptyProfile(), ...JSON.parse(raw) };
  } catch {
    return emptyProfile();
  }
}

export async function saveProfile(id, profile) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(file(id), JSON.stringify(profile, null, 2));
}
