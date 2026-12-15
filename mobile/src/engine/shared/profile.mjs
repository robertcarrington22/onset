// Copied from server/profile.mjs by scripts/sync-engine.mjs. Edit it there.
// The personal obstacle profile: where stuttering lands for this person, by
// initial sound, sound class, event type, and phrase position, plus a trend.
//
// It adapts both ways. Every count decays a little per turn, so a hotspot that
// stops firing fades over weeks, and a sound that starts giving trouble again
// climbs back up. Rates are events per exposure (how often a /p/ word was
// spoken vs. how often one carried an event), so common sounds don't dominate
// just by being common.
//
// The target axis works the same way, on what the sound showed: how often each
// error appears per phrase, and which opening sounds the hard onsets land on.
//
// Pure logic, so the phone runs it unchanged. Storage lives with each client:
// server/profile-store.mjs on the laptop, the device on the phone. No audio is
// kept in a profile.

import { SOUND_CLASSES } from "./analyze.mjs";
import { ERROR_NAMES } from "./targets.mjs";

const DECAY = 0.97; // per turn; ~half-life of 23 turns
const EMA_ALPHA = 0.2;
const MIN_EXPOSURES = 4; // don't call something a hotspot on one or two words
const TARGET_TYPES = Object.keys(ERROR_NAMES);

export function emptyProfile() {
  return {
    version: 1,
    turns: 0,
    updatedAt: null,
    bySound: {}, // sound → { exposures, events }
    byClass: Object.fromEntries(SOUND_CLASSES.map((c) => [c, { exposures: 0, events: 0 }])),
    byType: {}, // event type → count
    byPosition: { "phrase-initial": { exposures: 0, events: 0 }, mid: { exposures: 0, events: 0 } },
    byTarget: {}, // error type → { exposures: phrases measured, events }
    hardOnsetBySound: {}, // opening sound → { exposures: onsets judged, events }
    lifetime: {}, // sound → { words, events }, never decayed: the long record
    emaEventsPer100: null,
    recent: [], // last 30 turn summaries
  };
}

function decay(bucket) {
  for (const k of Object.keys(bucket)) {
    bucket[k].exposures *= DECAY;
    bucket[k].events *= DECAY;
  }
}

export function updateProfile(profile, analysis) {
  const p = structuredClone(profile);
  // Profiles saved before target tracking have neither bucket.
  p.byTarget ??= {};
  p.hardOnsetBySound ??= {};
  p.lifetime ??= {};
  const { events, wordInfo, summary } = analysis;
  if (!wordInfo.length) return p;

  decay(p.bySound);
  decay(p.byClass);
  decay(p.byPosition);
  for (const k of Object.keys(p.byType)) p.byType[k] *= DECAY;

  for (const w of wordInfo) {
    if (w.sound) {
      p.bySound[w.sound] ??= { exposures: 0, events: 0 };
      p.bySound[w.sound].exposures += 1;
      p.lifetime[w.sound] ??= { words: 0, events: 0 };
      p.lifetime[w.sound].words += 1;
    }
    p.byClass[w.cls] ??= { exposures: 0, events: 0 };
    p.byClass[w.cls].exposures += 1;
    p.byPosition[w.phraseInitial ? "phrase-initial" : "mid"].exposures += 1;
  }
  for (const e of events) {
    // Weight by confidence so a shaky "probable block" counts for less.
    const wgt = e.confidence;
    if (e.sound) {
      p.bySound[e.sound] ??= { exposures: 0, events: 0 };
      p.bySound[e.sound].events += wgt;
      p.lifetime[e.sound] ??= { words: 0, events: 0 };
      p.lifetime[e.sound].events += wgt;
    }
    p.byClass[e.cls] ??= { exposures: 0, events: 0 };
    p.byClass[e.cls].events += wgt;
    p.byPosition[e.position].events += wgt;
    p.byType[e.type] = (p.byType[e.type] || 0) + wgt;
  }

  const targets = analysis.targets;
  if (targets && !targets.skipped) {
    decay(p.byTarget);
    decay(p.hardOnsetBySound);
    for (const type of TARGET_TYPES) {
      p.byTarget[type] ??= { exposures: 0, events: 0 };
      p.byTarget[type].exposures += targets.phrases;
    }
    for (const e of targets.errors) p.byTarget[e.type].events += e.confidence;
    for (const o of targets.opened) {
      if (!o.sound) continue;
      p.hardOnsetBySound[o.sound] ??= { exposures: 0, events: 0 };
      p.hardOnsetBySound[o.sound].exposures += 1;
      if (o.verdict === "hard") p.hardOnsetBySound[o.sound].events += 1;
    }
  }

  p.turns += 1;
  p.updatedAt = new Date().toISOString();
  p.emaEventsPer100 =
    p.emaEventsPer100 === null
      ? summary.eventsPer100Words
      : EMA_ALPHA * summary.eventsPer100Words + (1 - EMA_ALPHA) * p.emaEventsPer100;
  p.recent = [
    ...p.recent,
    { at: p.updatedAt, words: summary.words, events: summary.events, per100: summary.eventsPer100Words, byType: summary.byType },
  ].slice(-30);
  return p;
}

// A compact, ranked view for the coach and the screen.
export function profileSnapshot(profile) {
  const rank = (bucket = {}) =>
    Object.entries(bucket)
      .filter(([, v]) => v.exposures >= MIN_EXPOSURES)
      .map(([k, v]) => ({ key: k, rate: v.events / v.exposures, exposures: Math.round(v.exposures), events: Math.round(v.events * 10) / 10 }))
      .sort((a, b) => b.rate - a.rate);

  const recent = profile.recent.slice(-5);
  const earlier = profile.recent.slice(-15, -5);
  const avg = (xs) => (xs.length ? xs.reduce((s, r) => s + r.per100, 0) / xs.length : null);
  const recentAvg = avg(recent);
  const earlierAvg = avg(earlier);
  let trend = "not enough turns yet";
  if (recentAvg !== null && earlierAvg !== null) {
    const delta = recentAvg - earlierAvg;
    trend = Math.abs(delta) < 1 ? "steady" : delta < 0 ? "improving" : "rougher lately";
  }

  return {
    turns: profile.turns,
    emaEventsPer100: profile.emaEventsPer100 === null ? null : Math.round(profile.emaEventsPer100 * 10) / 10,
    trend,
    hotSounds: rank(profile.bySound).slice(0, 5),
    hotClasses: rank(profile.byClass).slice(0, 3),
    byPosition: rank(profile.byPosition),
    byType: Object.fromEntries(Object.entries(profile.byType).map(([k, v]) => [k, Math.round(v * 10) / 10])),
    targets: rank(profile.byTarget).filter((t) => t.rate > 0).slice(0, 4),
    hardOnsetSounds: rank(profile.hardOnsetBySound).filter((t) => t.rate > 0).slice(0, 4),
  };
}

// Every sound heard so far, for the record screen. `now` is the recent rate,
// which fades as weeks pass; `words` and `events` are lifetime totals, which
// don't. A sound with fewer than MIN_EXPOSURES recent words has no rate yet.
export function soundRecord(profile) {
  const life = profile.lifetime ?? {};
  const keys = new Set([...Object.keys(life), ...Object.keys(profile.bySound ?? {})]);
  return [...keys].map((key) => {
    const recent = profile.bySound?.[key];
    const enough = recent && recent.exposures >= MIN_EXPOSURES;
    return {
      key,
      words: Math.round(life[key]?.words ?? recent?.exposures ?? 0),
      events: Math.round((life[key]?.events ?? recent?.events ?? 0) * 10) / 10,
      now: enough ? recent.events / recent.exposures : null,
    };
  });
}
