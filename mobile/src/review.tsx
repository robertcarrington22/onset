// Every line of a run, for anyone who wants the detail: their words, what showed
// up, and their own voice to listen back to. Nobody has to open it.
import { View } from "react-native";
import type { Analysis, Coach } from "@/engine/analysis";
import type { Result } from "@/engine/run";
import { ERROR_LABEL, EVENT_LABEL, TRY_THIS } from "@/labels";
import { useStore } from "@/store";
import { shows } from "@/tracking";
import { space, text, useTokens } from "@/theme";
import { Words } from "@/type-size";
import { Block, Chip, Chips, H, Lede, LinkText, Muted, Screen, Top } from "@/ui";

// Their words with each finding marked in place. Colour never carries it alone:
// the chips below name every finding.
function Marked({ analysis }: { analysis: Analysis }) {
  const t = useTokens();
  const marked = new Set<number>();
  for (const e of analysis.events) marked.add(e.index);
  for (const e of analysis.targets?.errors ?? []) if (e.index !== null) marked.add(e.index);
  return (
    <Words selectable style={[text.body, { color: t.ink }]}>
      {analysis.wordInfo.map((w, i) => (
        <Words key={w.index}>
          {i > 0 ? " " : ""}
          <Words style={marked.has(w.index) ? { textDecorationLine: "underline", textDecorationColor: t.warm, color: t.warm } : undefined}>{w.raw}</Words>
        </Words>
      ))}
    </Words>
  );
}

function Findings({ analysis }: { analysis: Analysis }) {
  const counts: Record<string, number> = {};
  // A block the camera was sure of is just a block. Without the camera, a silence
  // could be a pause to think, so it stays probable.
  for (const e of analysis.events) {
    const label = e.type === "block" && e.sure ? "block" : e.type === "word_repetition" && e.phrase ? "phrase repetition" : EVENT_LABEL[e.type];
    counts[label] = (counts[label] ?? 0) + 1;
  }
  for (const e of analysis.targets?.errors ?? []) {
    const label = ERROR_LABEL[e.type] ?? e.type;
    counts[label] = (counts[label] ?? 0) + 1;
  }
  const gentle = analysis.targets?.onsets.gentle ?? 0;
  const starts = analysis.targets?.onsets.checked ?? 0;
  return (
    <Chips>
      {Object.entries(counts).map(([label, n]) => (
        <Chip key={label} tone="target" title={n > 1 ? `${n} ${label}s` : label} />
      ))}
      {gentle > 0 ? <Chip on title={starts > 1 ? `${gentle} of ${starts} starts eased in` : "eased in"} /> : null}
    </Chips>
  );
}

function Line({ r, playing, onPlay }: { r: Result; playing: boolean; onPlay: () => void }) {
  const t = useTokens();
  const s = useStore((x) => x);
  const a = r.analysis;
  const first = a ? (a.targets?.errors[0]?.type ?? a.events[0]?.type ?? null) : null;
  const seen = a?.faceCheck?.seen;
  return (
    <Block>
      {a && shows(s, "marked") ? <Marked analysis={a} /> : <Words selectable style={[text.body, { color: t.ink }]}>{r.text || r.line}</Words>}
      {a?.targets?.say && shows(s, "say") ? <Muted style={{ marginTop: 6 }}>{a.targets.say}</Muted> : null}
      {a && shows(s, "labels") ? <Findings analysis={a} /> : null}
      {first && shows(s, "tip") ? <Words style={[text.small, { color: t.ink2, marginTop: 8 }]}>{TRY_THIS[first]}</Words> : null}
      {!r.text ? <Muted style={{ marginTop: 6 }}>I couldn’t turn that one into words. That’s the software. It still counts.</Muted> : !a ? <Muted style={{ marginTop: 6 }}>{s.offRecord ? "Off the record. Nothing was measured." : "I couldn't measure that one. It still counts."}</Muted> : null}
      {typeof seen === "number" && seen < 0.6 ? <Muted style={{ marginTop: 6 }}>{seen === 0 ? "The camera couldn't see your face here, so only the mic was listening." : "The camera lost your face for part of this one."}</Muted> : null}
      <LinkText title={playing ? "Stop" : "Hear yourself"} onPress={onPlay} />
    </Block>
  );
}

export function Review({ results, note, playing, onPlay, onBack }: { results: Result[]; note: Coach | null; playing: number | null; onPlay: (r: Result) => void; onBack: () => void }) {
  return (
    <Screen top={<Top back onBack={onBack} />}>
      <H>Every line</H>
      {note ? (
        <Block tone="accent">
          <Lede style={{ marginTop: 0 }}>{note.noticed}</Lede>
        </Block>
      ) : null}
      {results.map((r) => (
        <Line key={r.id} r={r} playing={playing === r.id} onPlay={() => onPlay(r)} />
      ))}
      <View style={{ height: space.lg }} />
    </Screen>
  );
}
