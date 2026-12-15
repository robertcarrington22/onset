import { View } from "react-native";
import { soundRecord, type SoundRow } from "@/engine/analysis";
import { SOUND_GROUPS } from "@/lines";
import { update, useStore } from "@/store";
import { space } from "@/theme";
import { Chip, Group, H, Lede, Row, Screen, Top } from "@/ui";

// What the record says about one sound, in words. Frequency is about where
// things land, never a grade, and the recent picture fades as weeks pass.
function about(r: SoundRow | undefined) {
  if (!r || r.words < 1) return "Not in your practice yet";
  const said = `${r.words} ${r.words === 1 ? "word" : "words"} practiced`;
  if (r.now === null) return `${said}, too few lately to say more`;
  if (r.now >= 0.25) return `${said}, shows up often lately`;
  if (r.now >= 0.1) return `${said}, shows up sometimes lately`;
  if (r.now > 0) return `${said}, shows up now and then`;
  return `${said}, hasn't shown up lately`;
}

export default function Sounds() {
  const s = useStore((x) => x);
  const record = new Map(soundRecord(s.profile).map((r) => [r.key, r]));
  const marked = new Set(s.hardSounds ?? []);
  const mark = (x: string) =>
    update((st) => ({ hardSounds: marked.has(x) ? (st.hardSounds ?? []).filter((y) => y !== x) : [...(st.hardSounds ?? []), x] }));

  return (
    <Screen top={<Top back />}>
      <H>Your sounds.</H>
      <Lede>Every starting sound from your Practice lines, kept for as long as you use Onset. Mark the ones you find hard. Your suggested plan comes from both.</Lede>
      {SOUND_GROUPS.map((g) => (
        <Group key={g.key} title={g.name}>
          {g.sounds.map((x) => (
            <Row key={x} title={x} sub={about(record.get(x))} right={<Chip title="Hard for me" on={marked.has(x)} onPress={() => mark(x)} />} />
          ))}
        </Group>
      ))}
      <Group foot="Lately means the last few weeks: older practice slowly counts for less, so this follows how things are now. Talk isn't measured, so only Practice adds to it. Off the record adds nothing.">
        <Row title="What it can't see" sub="Tension, words you swapped before saying them, and how it felt. Your marks fill that in." />
      </Group>
      <View style={{ height: space.lg }} />
    </Screen>
  );
}
