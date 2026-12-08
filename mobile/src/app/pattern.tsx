import { useState } from "react";
import { View } from "react-native";
import { snapshot, type Snapshot } from "@/engine/analysis";
import { ERROR_LABEL } from "@/labels";
import { useStore } from "@/store";
import { Block, Chip, Chips, H, H2, Lede, Said, Screen, Top } from "@/ui";

const ENOUGH_TURNS = 40; // about ten sessions

function sentences(snap: Snapshot) {
  const out: string[] = [];
  const sounds = snap.hotSounds.slice(0, 2).map((h) => h.key);
  const start = snap.byPosition[0]?.key === "phrase_initial" || snap.byPosition[0]?.key === "initial";
  if (sounds.length) {
    out.push(`It shows up most${start ? " at the start of a sentence," : ""} on ${sounds.join(" and ")} words.`);
  }
  if (snap.targets[0]) out.push(`The target that comes up most is ${ERROR_LABEL[snap.targets[0].key] ?? snap.targets[0].key}.`);
  if (snap.hardOnsetSounds[0]) out.push(`Onsets that aren't eased in land most on ${snap.hardOnsetSounds[0].key}.`);
  return out;
}

function Check({ line }: { line: string }) {
  const [answer, setAnswer] = useState("");
  return (
    <Block>
      <Said>{line}</Said>
      <Chips>
        <Chip title="Sounds right" on={answer === "y"} onPress={() => setAnswer("y")} />
        <Chip title="Not really" on={answer === "n"} onPress={() => setAnswer("n")} />
      </Chips>
    </Block>
  );
}

export default function Pattern() {
  const profile = useStore((s) => s.profile);
  const snap = snapshot(profile);

  if (snap.turns < ENOUGH_TURNS) {
    return (
      <Screen top={<Top back />}>
        <View style={{ paddingTop: 12 }}>
          <H>Too early to say.</H>
          <Lede>
            I've heard {snap.turns} {snap.turns === 1 ? "line" : "lines"} so far. Around ten sessions in I'll have something honest to show you. Guessing sooner would mostly be noise.
          </Lede>
        </View>
      </Screen>
    );
  }

  return (
    <Screen top={<Top back />}>
      <H>How it tends to go for you.</H>
      <Lede>Built from your Practice sessions and what you tell me. Tell me if something's off.</Lede>
      {sentences(snap).map((line) => (
        <Check key={line} line={line} />
      ))}
      <H2 style={{ marginTop: 22 }}>What I can't see</H2>
      <Lede>Tension. Words you swapped before they came out. How a conversation felt. Those only come from you.</Lede>
    </Screen>
  );
}
