import DateTimePicker from "@react-native-community/datetimepicker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { reminderFrom } from "@/plan";
import { askForReminders, layOutReminders } from "@/reminders";
import { update, useStore, type AfterKey, type NoteEvery } from "@/store";
import { AFTER } from "@/tracking";
import { faceAllowed, faceSupported } from "@/engine/face";
import { createSpeaker, speakAll } from "@/engine/voice";
import { space, text, useTokens } from "@/theme";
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
        <H>Settings.</H>
      </Pressable>

      <Group title="Practice" foot="Sounds, session length and your own lines are on the Practice tab.">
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

      <Group title="Notes" foot="The end of a session always has one note on the whole thing.">
        <Segmented
          label="Tell me what you heard"
          options={[["1", "Every line"], ["3", "Every third"], ["0", "At the end"]] as const}
          value={String(s.noteEvery ?? 1) as "1" | "3" | "0"}
          onChange={(v) => update({ noteEvery: Number(v) as NoteEvery })}
        />
      </Group>

      <Group title="When there's a note, show">
        {AFTER.map((a) => (
          <Toggle key={a.key} title={a.title} sub={a.sub} on={!(s.hideAfter ?? []).includes(a.key)} onChange={(on) => hide(a.key, !on)} />
        ))}
      </Group>

      <Group title="Talk partner" foot="Your partner on the Talk tab. The same voice reads what I heard after each practice line.">
        <Segmented
          label="Voice"
          options={VOICES}
          value={(VOICES.find(([id]) => id === s.voice)?.[0] ?? "luna") as (typeof VOICES)[number][0]}
          onChange={(id) => {
            update({ voice: id, voiceOn: true });
            speakAll(speaker, "Hey. This is what I sound like.", () => {});
          }}
        />
        <Toggle title="Words only" sub="Nothing is read out loud. Replies and notes stay on screen." on={!s.voiceOn} onChange={(on) => update({ voiceOn: !on })} />
      </Group>

      <Group title="Reminder" foot={remindersOn ? "Skipped on days you've already practiced. If you go quiet for a while, they stop on their own." : undefined}>
        <Toggle title="Remind me" sub={remindersOn ? s.reminderLine || reminderFrom(s.cue) : "No reminders."} on={remindersOn} onChange={setReminders} />
        {remindersOn ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", minHeight: 60, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line }}>
              <Text style={[text.strong, { color: t.ink, flex: 1 }]}>Time</Text>
              {Platform.OS === "ios" ? (
                <DateTimePicker mode="time" display="compact" value={toDate(s.remindMinute)} onChange={(_, d) => d && setTime(d)} accentColor={t.accent} />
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
                <Text style={[text.body, { color: t.ink2 }]}>{clock(s.remindMinute)}</Text>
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
