import { useRouter } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { reminderFrom } from "@/plan";
import { layOutReminders } from "@/reminders";
import { update, useStore, type AfterKey } from "@/store";
import { AFTER } from "@/tracking";
import { faceAllowed, faceSupported } from "@/engine/face";
import { createSpeaker, speakAll } from "@/engine/voice";
import { space, text, useTokens } from "@/theme";
import { Btn, Chip, Chips, Field, H, Muted, Row, Screen, Stepper, Toggle, Top } from "@/ui";

// Lines in a planned session, with a rough time. A line with its feedback runs
// about 35 seconds. Four is the floor because fewer is a warm-up, not a session.
const SIZES = [4, 6, 8, 10, 12, 16];
const minutes = (n: number) => Math.max(3, Math.round((n * 35) / 60));

const VOICES = [
  ["luna", "Luna"],
  ["thalia", "Thalia"],
  ["orion", "Orion"],
  ["arcas", "Arcas"],
];

const speaker = createSpeaker();

function Label({ children }: { children: string }) {
  const t = useTokens();
  return <Text style={[text.strong, { color: t.ink, marginTop: space.lg }]}>{children}</Text>;
}

export default function Settings() {
  const router = useRouter();
  const s = useStore((x) => x);
  const hide = (key: AfterKey, off: boolean) =>
    update((x) => ({ hideAfter: off ? [...new Set([...(x.hideAfter ?? []), key])] : (x.hideAfter ?? []).filter((k) => k !== key) }));
  const [editing, setEditing] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  // The camera permission is asked here, when they turn it on, and nowhere else.
  const setCamera = async (on: boolean) => {
    if (!on) {
      update({ faceOn: false });
      return;
    }
    const allowed = await faceAllowed().catch(() => false);
    setCameraOff(!allowed);
    if (allowed) update({ faceOn: true });
  };

  const saveAgreement = () => {
    update({ reminderLine: reminderFrom(s.cue) });
    void layOutReminders().catch(() => {});
    setEditing(false);
  };

  return (
    <Screen top={<Top back />}>
      <H>Settings.</H>

      <Label>Voice</Label>
      <Chips>
        {VOICES.map(([id, name]) => (
          <Chip
            key={id}
            title={name}
            on={s.voice === id}
            onPress={() => {
              update({ voice: id, voiceOn: true });
              speakAll(speaker, "Hey. This is what I sound like.", () => {});
            }}
          />
        ))}
      </Chips>
      <Toggle title="Words only" sub="Replies stay on screen, with no voice." on={!s.voiceOn} onChange={(on) => update({ voiceOn: !on })} />
      <Toggle title="Off the record" sub="Practice with no review. Nothing goes into your pattern." on={s.offRecord} onChange={(offRecord) => update({ offRecord })} />
      {faceSupported() ? (
        <Toggle
          title="Camera in Practice"
          sub="Watches for blocks the mic can't hear, like lips pressed shut in a silence. It learns how your face looks in a normal pause as you practice. Face movement only, no video, never in Talk."
          on={s.faceOn}
          onChange={(on) => void setCamera(on)}
        />
      ) : null}
      {cameraOff ? <Muted style={{ marginTop: 6 }}>The camera is off for Onset. You can turn it on in your phone's settings, under Onset.</Muted> : null}

      <Stepper
        label="Lines in a session"
        names={SIZES.map((n) => `${n} lines`)}
        value={Math.max(0, SIZES.indexOf(s.sessionLines ?? 8))}
        less="Fewer"
        more="More"
        onChange={(i) => update({ sessionLines: SIZES[i] })}
      />
      <Muted style={{ marginTop: 6 }}>About {minutes(s.sessionLines ?? 8)} minutes. You can stop early in any session, and it still counts.</Muted>

      <Label>After each line, show</Label>
      {AFTER.map((a) => (
        <Toggle key={a.key} title={a.title} sub={a.sub} on={!(s.hideAfter ?? []).includes(a.key)} onChange={(on) => hide(a.key, !on)} />
      ))}

      <Label>Your practice agreement</Label>
      {editing ? (
        <>
          <Field label="After I" value={s.cue} onChangeText={(cue) => update({ cue })} autoCapitalize="none" />
          <Chips>
            {[3, 4, 5].map((d) => (
              <Chip key={d} title={`${d} days`} on={s.days === d} onPress={() => update({ days: d })} />
            ))}
          </Chips>
          <Btn title="Save" kind="secondary" style={{ marginTop: 10 }} onPress={saveAgreement} />
        </>
      ) : (
        <Row
          title={s.cue.trim() ? `After I ${s.cue.trim()}, ${s.days} days a week` : `${s.days} days a week`}
          sub={s.reminderLine || "Tap to add what you'll practice after."}
          onPress={() => setEditing(true)}
        />
      )}

      <Row title="What's stored" sub="And how to erase it" onPress={() => router.push("/stored")} />

      <Label>Appearance</Label>
      <Chips>
        {([["", "Match phone"], ["light", "Light"], ["dark", "Dark"]] as const).map(([v, l]) => (
          <Chip key={l} title={l} on={s.appearance === v} onPress={() => update({ appearance: v })} />
        ))}
      </Chips>

      <Label>Motion</Label>
      <Chips>
        <Chip title="Match phone" on={!s.reduceMotion} onPress={() => update({ reduceMotion: false })} />
        <Chip title="Reduced" on={s.reduceMotion} onPress={() => update({ reduceMotion: true })} />
      </Chips>
    </Screen>
  );
}
