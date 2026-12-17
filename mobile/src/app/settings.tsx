import DateTimePicker from "@react-native-community/datetimepicker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { reminderFrom } from "@/plan";
import { askForReminders, layOutReminders } from "@/reminders";
import { update, useStore, type AfterKey, type NoteEvery } from "@/store";
import { AFTER } from "@/tracking";
import { faceAllowed, faceSupported } from "@/engine/face";
import { createSpeaker, speakAll } from "@/engine/voice";
import { space, text, useTokens } from "@/theme";
import { Words } from "@/type-size";
import { Btn, Chip, Chips, Field, Group, H, Row, Screen, Segmented, Toggle, Top } from "@/ui";

const VOICES = [
  ["luna", "Luna"],
  ["thalia", "Thalia"],
  ["orion", "Orion"],
  ["arcas", "Arcas"],
] as const;

const speaker = createSpeaker();

const toDate = (minute: number) => {
  const d = new Date();
  d.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return d;
};
const clock = (minute: number) => toDate(minute).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function Settings() {
  const router = useRouter();
  const t = useTokens();
  const s = useStore((x) => x);
  const hide = (key: AfterKey, off: boolean) =>
    update((x) => ({ hideAfter: off ? [...new Set([...(x.hideAfter ?? []), key])] : (x.hideAfter ?? []).filter((k) => k !== key) }));
  const [editing, setEditing] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [picking, setPicking] = useState(false);
  const remindersOn = s.remindersOn !== false;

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

  const relayReminders = () => void layOutReminders().catch(() => {});

  const setReminders = (on: boolean) => {
    update({ remindersOn: on, ...(on && !s.reminderLine ? { reminderLine: reminderFrom(s.cue) } : {}) });
    if (on) void askForReminders().catch(() => {});
    else relayReminders();
  };

  const setTime = (d: Date) => {
    update({ remindMinute: d.getHours() * 60 + d.getMinutes() });
    relayReminders();
  };

  const saveAgreement = () => {
    update({ reminderLine: reminderFrom(s.cue) });
    relayReminders();
    setEditing(false);
  };

  return (
    <Screen top={<Top back />}>
      {/* Press and hold opens the recorder used to tune the detector. It isn't part of the app. */}
      <Pressable accessible={false} delayLongPress={1200} onLongPress={() => router.push("/lab")}>
        <H>Settings</H>
      </Pressable>

      <Group title="Practice">
        <Segmented
          label="Lines in a session"
          options={[["4", "4"], ["8", "8"], ["12", "12"], ["16", "16"]] as const}
          value={String([4, 8, 12, 16].find((n) => n >= (s.sessionLines ?? 8)) ?? 16) as "4" | "8" | "12" | "16"}
          onChange={(v) => update({ sessionLines: Number(v) })}
        />
        <Row title="Your lines" sub={s.myLines?.length ? `${s.myLines.length} saved` : "Things you say a lot, in your own words"} onPress={() => router.push("/lines")} />
        {s.myLines?.length ? <Toggle title="End on your own lines" sub="Up to two of them close out a session." on={s.mixMine !== false} onChange={(mixMine) => update({ mixMine })} /> : null}
        <Row title="Your sounds" sub="How each one has been going, and which are hard for you" onPress={() => router.push("/sounds")} />
        <Row title="Out in the world" sub="The situations you picked, hardest first" onPress={() => router.push("/ladder")} />
        {faceSupported() ? (
          <Toggle
            title="Camera"
            sub={cameraOff ? "The camera is off for Onset. Turn it on in your phone's settings, under Onset." : "Catches silent blocks the mic can't hear. Face movement only, no video, never in Talk."}
            on={s.faceOn}
            onChange={(on) => void setCamera(on)}
          />
        ) : null}
        <Toggle title="Off the record" sub="Practice with no review. Nothing goes into your pattern." on={s.offRecord} onChange={(offRecord) => update({ offRecord })} />
      </Group>

      <Group title="After a run" foot="Every line is there to look at either way.">
        <Segmented
          label="Words to go back to"
          options={[["1", "Up to two"], ["3", "One"], ["0", "None"]] as const}
          value={String(s.noteEvery ?? 1) as "1" | "3" | "0"}
          onChange={(v) => update({ noteEvery: Number(v) as NoteEvery })}
        />
      </Group>

      <Group title="When you look at a line, show">
        {AFTER.map((a) => (
          <Toggle key={a.key} title={a.title} sub={a.sub} on={!(s.hideAfter ?? []).includes(a.key)} onChange={(on) => hide(a.key, !on)} />
        ))}
      </Group>

      <Group title="Talk partner" foot="Who you talk to in Talk with a partner.">
        <Segmented
          label="Voice"
          options={VOICES}
          value={(VOICES.find(([id]) => id === s.voice)?.[0] ?? "luna") as (typeof VOICES)[number][0]}
          onChange={(id) => {
            update({ voice: id, voiceOn: true });
            speakAll(speaker, "Hey. This is what I sound like.", () => {});
          }}
        />
        <Toggle title="Words only" sub="Nothing is read out loud. Replies stay on screen." on={!s.voiceOn} onChange={(on) => update({ voiceOn: !on })} />
      </Group>

      <Group title="Reminder" foot={remindersOn ? "Skipped on days you've already practiced. If you go quiet for a while, they stop on their own." : undefined}>
        <Toggle title="Remind me" sub={remindersOn ? s.reminderLine || reminderFrom(s.cue) : "No reminders."} on={remindersOn} onChange={setReminders} />
        {remindersOn ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", minHeight: 60, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line }}>
              <Words style={[text.strong, { color: t.ink, flex: 1 }]}>Time</Words>
              {Platform.OS === "ios" ? (
                <DateTimePicker mode="time" display="compact" themeVariant="dark" value={toDate(s.remindMinute)} onChange={(_, d) => d && setTime(d)} />
              ) : Platform.OS === "android" ? (
                <>
                  <Chip title={clock(s.remindMinute)} onPress={() => setPicking(true)} />
                  {picking ? (
                    <DateTimePicker
                      mode="time"
                      value={toDate(s.remindMinute)}
                      onChange={(_, d) => {
                        setPicking(false);
                        if (d) setTime(d);
                      }}
                    />
                  ) : null}
                </>
              ) : (
                <Words style={[text.body, { color: t.ink2 }]}>{clock(s.remindMinute)}</Words>
              )}
            </View>
            {editing ? (
              <View style={{ paddingBottom: 12 }}>
                <Field label="After I" value={s.cue} onChangeText={(cue) => update({ cue })} autoCapitalize="none" />
                <Chips>
                  {[3, 4, 5].map((d) => (
                    <Chip key={d} title={`${d} days`} on={s.days === d} onPress={() => update({ days: d })} />
                  ))}
                </Chips>
                <Btn title="Save" kind="secondary" style={{ marginTop: 10 }} onPress={saveAgreement} />
              </View>
            ) : (
              <Row title="Practice agreement" sub={s.cue.trim() ? `After I ${s.cue.trim()}, ${s.days} days a week` : `${s.days} days a week`} onPress={() => setEditing(true)} />
            )}
          </>
        ) : null}
      </Group>

      <Group title="Look">
        <Segmented
          label="Appearance"
          options={[["", "Match phone"], ["light", "Light"], ["dark", "Dark"]] as const}
          value={s.appearance}
          onChange={(appearance) => update({ appearance })}
        />
        <Segmented
          label="Motion"
          options={[["full", "Match phone"], ["reduced", "Reduced"]] as const}
          value={s.reduceMotion ? "reduced" : "full"}
          onChange={(v) => update({ reduceMotion: v === "reduced" })}
        />
      </Group>

      <Group title="Your data">
        <Row title="What's stored" sub="Keep a copy, bring one back, or erase it" onPress={() => router.push("/stored")} />
      </Group>
      <View style={{ height: space.lg }} />
    </Screen>
  );
}
