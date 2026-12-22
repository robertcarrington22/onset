import { useEffect, useState } from "react";
import { Share, View } from "react-native";
import { clearLab, dropTake, labFile, saveTake, startTake } from "@/engine/lab";
import { readValue, writeValue } from "@/kv";
import { space } from "@/theme";
import { LINE_KEY } from "@/voice-line-view";
import { Btn, confirm, Group, H, Lab, Lede, LinkText, Muted, Orbit, Row, Screen, Spoken, Top } from "@/ui";

// For tuning the detector, not for practice. Reached by holding the Settings
// title. Nothing recorded here touches the record, the plan or the milestones.
const KINDS = [
  { key: "hard", title: "Hard starts", how: "Start the first word abruptly, with a hard onset. Say the rest your usual way." },
  { key: "gentle", title: "Gentle starts", how: "Ease into the first word with a full gentle onset. Say the rest your usual way." },
  { key: "plain", title: "Your usual way", how: "No targets. Say it the way you'd say it to a friend." },
  { key: "block", title: "Blocks", how: "Block on one word in the middle, real or on purpose, then go on." },
  { key: "silent", title: "Silent blocks", how: "Block with no sound at all on the first word, real or on purpose. Let your face do what it does." },
  { key: "repeat", title: "Repeats", how: "Repeat the first sound of one word a few times, then go on." },
  { key: "pause", title: "Thinking pauses", how: "Stop mid-sentence as if you're choosing a word, then go on. No block." },
] as const;
const WANTED = 10;

const LINES = [
  "I ordered an iced coffee and a bagel.",
  "Apples are on sale at the corner store.",
  "Every morning I walk down to the park.",
  "Our meeting got moved to Thursday afternoon.",
  "My name is on the list for tonight.",
  "Can I get a table for two near the window?",
  "Dinner is ready whenever you want to eat.",
  "Please put the packages by the back door.",
  "Andrew asked if anyone else was coming.",
  "Today I have a call with the new doctor.",
];

const KEY = "onset.lab.counts";
const read = (): Record<string, number> => {
  try {
    return JSON.parse(readValue(KEY) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
};

// How the voice line in Practice got its sound the last time it ran. A flat line
// is a fault, and this says where to look.
const lineNote = (): string => {
  try {
    const got = JSON.parse(readValue(LINE_KEY) ?? "null") as { source?: string; tries?: number; trouble?: string } | null;
    if (!got) return "It hasn't reported yet. Say a line in Practice, then come back.";
    const how = got.source === "wave" ? "It followed the microphone's live feed." : got.source === "meter" ? "It followed the recorder's loudness, because the live feed gave nothing." : "It heard nothing.";
    return `${how}${got.tries ? ` The feed was rebuilt ${got.tries === 1 ? "once" : `${got.tries} times`}.` : ""}${got.trouble ? ` ${got.trouble}` : ""}`;
  } catch {
    return "";
  }
};

export default function LabScreen() {
  const [counts, setCounts] = useState(read);
  const [kind, setKind] = useState<(typeof KINDS)[number] | null>(null);
  const [state, setState] = useState<"ready" | "recording" | "saving">("ready");
  const [note, setNote] = useState("");

  useEffect(() => () => void dropTake(), []);

  const bump = (next: Record<string, number>) => {
    setCounts(next);
    writeValue(KEY, JSON.stringify(next));
  };
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  if (kind) {
    const n = counts[kind.key] ?? 0;
    const line = LINES[n % LINES.length];
    const save = async () => {
      setState("saving");
      const got = await saveTake(kind.key, line).catch(() => "failed" as const);
      setState("ready");
      if (got === "saved" || got === "saved without words") bump({ ...counts, [kind.key]: n + 1 });
      setNote(got === "saved" ? "Saved." : got === "saved without words" ? "Saved, without a transcript." : "That one didn't save. Try it again.");
    };
    return (
      <Screen
        top={<Top back onBack={() => { void dropTake(); setState("ready"); setNote(""); setKind(null); }} />}
        foot={
          state === "recording" ? (
            <>
              <Btn title="Done" onPress={() => void save()} />
              <Btn title="Throw it away" kind="quiet" onPress={() => { void dropTake(); setState("ready"); }} />
            </>
          ) : (
            <Btn
              title={state === "saving" ? "Saving" : "Record"}
              disabled={state === "saving"}
              onPress={async () => {
                setNote("");
                const on = await startTake().catch(() => false);
                if (on) setState("recording");
                else setNote("The microphone is off for Onset.");
              }}
            />
          )
        }
      >
        <Lab>{kind.title}, {Math.min(n + 1, WANTED)} of {WANTED}</Lab>
        <Lede>{kind.how}</Lede>
        <Spoken style={{ marginTop: space.lg }}>{line}</Spoken>
        {state === "recording" ? <Orbit /> : null}
        {note ? <Muted style={{ marginTop: space.md }}>{note}</Muted> : null}
      </Screen>
    );
  }

  return (
    <Screen
      top={<Top back />}
      foot={
        <Btn
          title="Share the file"
          disabled={!total}
          onPress={() => {
            const url = labFile();
            if (url) void Share.share({ url }).catch(() => null);
          }}
        />
      }
    >
      <H>Teach it</H>
      <Lede>Ten of each, in the room where you practice, with the camera on if you use it. Recordings stay on this phone until you share the file.</Lede>
      <Group foot="Audio goes to the service for its words, the same as in Practice. The recording itself is only kept here.">
        {KINDS.map((k) => (
          <Row key={k.key} title={k.title} sub={`${counts[k.key] ?? 0} of ${WANTED}`} onPress={() => setKind(k)} />
        ))}
      </Group>
      <Muted style={{ marginTop: space.lg }}>The voice line in Practice, last time. {lineNote()}</Muted>
      {total ? (
        <View style={{ marginTop: space.md }}>
          <LinkText
            title="Delete these recordings"
            onPress={async () => {
              if (!(await confirm("Delete them all?", "Share the file first if you want to keep it.", "Delete"))) return;
              clearLab();
              bump({});
            }}
          />
        </View>
      ) : null}
    </Screen>
  );
}
