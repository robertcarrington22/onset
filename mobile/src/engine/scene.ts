// A typed door onto the rehearsal scenes in server/scenes.mjs.
import { SCENES as KNOWN } from "./shared/scenes.mjs";

export type Listener = "patient" | "ordinary" | "brisk";
export type Scene = { id: string; title: string; sub: string; opener: string };
export type SceneAsk = { id: string; listener: Listener; what?: string; where?: string };

export const SCENES: Scene[] = KNOWN;
