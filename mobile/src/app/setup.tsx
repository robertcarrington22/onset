import DateTimePicker from "@react-native-community/datetimepicker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import OnsetMic from "../../modules/onset-mic";
import { reminderFrom, seedLadder } from "@/plan";
import { askForReminders } from "@/reminders";
import { getState, update, useStore, type Standing } from "@/store";
import { useFrame } from "@/flow";
import { radius, size, space, text, useTokens } from "@/theme";
import { Words } from "@/type-size";
import { Btn, Block, Chip, Chips, Field, Group, H, Lab, Lede, Muted, Opt, Row, Screen, Top } from "@/ui";

const LAST = 8;

export const situationsFor = (word: string) => [
  "Saying my name",
  "Ordering what I want",
  "Phone calls",
  "Asking a stranger something",
  "Speaking up in a meeting",
  "Introducing myself",
  `Telling someone I ${word === "stammer" ? "stammer" : "stutter"}`,
  "Being in front of a room",
];

const BACKGROUNDS: [string, string, string?][] = [
  ["hollins", "An intensive program", "Hollins, Kassel, Camperdown, others"],
  ["mcguire", "McGuire Programme"],
  ["slp", "Speech therapy with an SLP"],
  ["act", "Avoidance reduction or acceptance work"],
  ["none", "Nothing formal yet"],
];

const toDate = (minute: number) => new Date(2026, 0, 1, 0, minute);

export function Standing3({ title, value, onPick }: { title: string; value?: Standing; onPick: (v: Standing) => void }) {
  const t = useTokens();
  const f = useFrame();
  return (
    <View style={{ paddingVertical: 10, gap: 6 }}>
      <Words style={[text.strong, { color: t.ink }]}>{title}</Words>
      <View accessibilityLabel={title} style={{ flexDirection: f.large ? "column" : "row", gap: space.sm }}>
        {(["Fine", "Hard", "Avoid"] as const).map((l) => (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityLabel={`${title}: ${l}`}
            accessibilityState={{ selected: value === l }}
            onPress={() => onPick(l)}
            style={{
              flex: f.large ? undefined : 1,
              minHeight: size.target,
              paddingVertical: 6,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radius.button,
              borderWidth: 1,
              borderColor: value === l ? t.picked : t.line,
              backgroundColor: value === l ? t.picked : t.paper,
            }}
          >
            <Words style={[text.small, { color: value === l ? t.onPicked : t.ink }]}>{l}</Words>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function Setup() {
  const router = useRouter();
  const t = useTokens();
  const s = useStore((x) => x);
  const [step, setStep] = useState(1);
  const pct = (step / LAST) * 100;
  const top = <Top back={step > 1} onBack={() => setStep(step - 1)} step={step > 1 ? pct : undefined} />;
  const next = (enabled = true) => <Btn title="Next" disabled={!enabled} onPress={() => setStep(step + 1)} />;

  const finish = async (ask: boolean) => {
    if (ask) await OnsetMic.requestPermission().catch(() => false);
    const cur = getState();
    update({
      setupDone: true,
      ladder: seedLadder(situationsFor(cur.word), cur.situations),
      reminderLine: reminderFrom(cur.cue),
    });
    await askForReminders().catch(() => {});
    router.replace("/today");
  };

  if (step === 1) {
    return (
      <Screen
        top={top}
        foot={
          <>
            <Lede style={{ marginTop: 0, marginBottom: 6, textAlign: "center" }}>You won't need to say anything out loud during setup.</Lede>
            <Btn title="Set it up" onPress={() => setStep(2)} />
            <Btn title="I have a saved copy" kind="quiet" onPress={() => router.push("/restore")} />
            <Muted style={{ textAlign: "center" }}>About three minutes.</Muted>
          </>
        }
      >
        <View style={{ paddingTop: 30 }}>
          <Svg width={52} height={24} viewBox="0 0 52 24">
            <Path d="M2 21C18 21 20 20 26 13S38 4 50 3" fill="none" stroke={t.accent} strokeWidth={3} strokeLinecap="round" />
          </Svg>
          <View style={{ height: 14 }} />
          <H>Practice is the hard part, and this is for that</H>
          <Lede>Onset gives you a place to practice out loud, a partner who lets you finish, and a plan built around how you speak.</Lede>
          <Muted style={{ marginTop: 12 }}>
            It isn't therapy and it doesn't replace a speech-language pathologist. It doesn't promise fluent speech.
          </Muted>
        </View>
      </Screen>
    );
  }

  if (step === 2) {
    return (
      <Screen top={top} foot={next(Boolean(s.word))}>
        <H>What do you call it?</H>
        <Lede>I'll use your word.</Lede>
        <View style={{ marginTop: 8 }} accessibilityRole="radiogroup">
          <Opt title="Stutter" on={s.word === "stutter"} onPress={() => update({ word: "stutter" })} />
          <Opt title="Stammer" on={s.word === "stammer"} onPress={() => update({ word: "stammer" })} />
          <Opt title="I'd rather not name it" on={s.word === "none"} onPress={() => update({ word: "none" })} />
        </View>
      </Screen>
    );
  }

  if (step === 3) {
    const toggle = (id: string) =>
      update({ background: s.background.includes(id) ? s.background.filter((b) => b !== id) : [...s.background, id] });
    return (
      <Screen top={top} foot={next(s.background.length > 0)}>
        <H>What have you done so far?</H>
        <Lede>This changes the words I use and how often I check in. Pick any that apply.</Lede>
        <View style={{ marginTop: 8 }}>
          {BACKGROUNDS.map(([id, title, sub]) => (
            <Opt key={id} title={title} sub={sub} on={s.background.includes(id)} onPress={() => toggle(id)} />
          ))}
        </View>
        {s.background.some((b) => b !== "none") ? (
          <>
            <Words style={[text.strong, { color: t.ink, marginTop: space.lg }]}>When did the most recent one end?</Words>
            <Chips>
              {[
                ["3", "Under 3 months"],
                ["12", "3 to 12 months"],
                ["y", "Over a year"],
              ].map(([v, l]) => (
                <Chip key={v} title={l} on={s.since === v} onPress={() => update({ since: v })} />
              ))}
            </Chips>
          </>
        ) : null}
      </Screen>
    );
  }

  if (step === 4) {
    return (
      <Screen
        top={top}
        foot={
          <>
            {next()}
            <Muted style={{ textAlign: "center" }}>Leave any blank. This becomes your list of situations, and you can move anything.</Muted>
          </>
        }
      >
        <H>Which of these do you get out of?</H>
        <Lede>Avoid means you'd change your plans, your words, or your order to skip it. Many people do. Nobody sees this but you.</Lede>
        {situationsFor(s.word).map((title) => (
          <Standing3
            key={title}
            title={title}
            value={s.situations[title]}
            onPick={(v) => update({ situations: { ...s.situations, [title]: v } })}
          />
        ))}
      </Screen>
    );
  }

  if (step === 5) {
    return (
      <Screen top={top} foot={next()}>
        <H>What would you like to say more of?</H>
        <Lede>In your words. This is what we're working toward, and I'll show it back to you at check-ins.</Lede>
        <Field
          accessibilityLabel="What you'd like to say more of"
          multiline
          value={s.goal}
          onChangeText={(goal) => update({ goal })}
          placeholder="My real name, without thinking about it first."
          style={{ minHeight: 96 }}
        />
        <Chips>
          {["Order what I want", "Make phone calls", "Speak up at work", "Stop planning around words"].map((c) => (
            <Chip key={c} title={c} on={s.goal === c} onPress={() => update({ goal: c })} />
          ))}
        </Chips>
      </Screen>
    );
  }

  if (step === 6) {
    return (
      <Screen top={top} foot={next(s.cue.trim().length > 0)}>
        <H>When will you practice?</H>
        <Lede>People keep this up when it hangs off something they already do. Five minutes.</Lede>
        <Field label="After I" value={s.cue} onChangeText={(cue) => update({ cue })} placeholder="have my coffee" autoCapitalize="none" />
        <Field label="At" value={s.place} onChangeText={(place) => update({ place })} placeholder="the kitchen table" autoCapitalize="none" />
        <Words style={[text.strong, { color: t.ink, marginTop: space.md }]}>How many days a week?</Words>
        <Chips>
          {[3, 4, 5].map((d) => (
            <Chip key={d} title={`${d} days`} on={s.days === d} onPress={() => update({ days: d })} />
          ))}
        </Chips>
        <Muted style={{ marginTop: 8 }}>Any days count. If Tuesday goes wrong, the week is still fine.</Muted>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.md }}>
          <Words style={[text.strong, { color: t.ink }]}>Reminder</Words>
          {Platform.OS === "ios" ? (
            <DateTimePicker
              mode="time"
              display="compact"
              themeVariant="dark"
              value={toDate(s.remindMinute)}
              onChange={(_, d) => d && update({ remindMinute: d.getHours() * 60 + d.getMinutes() })}
            />
          ) : (
            <Muted>7:40 AM</Muted>
          )}
        </View>
        <Block>
          <Lab>This is all your lock screen shows</Lab>
          <Words style={[text.body, { color: t.ink, marginTop: 4 }]}>{reminderFrom(s.cue || "have my coffee")}</Words>
        </Block>
      </Screen>
    );
  }

  if (step === 7) {
    return (
      <Screen top={top} foot={next()}>
        <H>It will slip at some point</H>
        <Lede>About 7 in 10 people report some relapse after treatment. It doesn't mean the work didn't count. It's easier to plan for while things are going well.</Lede>
        <Field
          label="What will you want to hear on a bad week?"
          multiline
          value={s.badWeekNote}
          onChangeText={(badWeekNote) => update({ badWeekNote })}
          style={{ minHeight: 88 }}
        />
        <Words style={[text.strong, { color: t.ink, marginTop: space.md }]}>When you go quiet, I should</Words>
        <Opt title="Remind you less, then stop" sub="Most people pick this" on={s.quietPlan === "less"} onPress={() => update({ quietPlan: "less" })} />
        <Opt title="Keep reminding you the same" on={s.quietPlan === "same"} onPress={() => update({ quietPlan: "same" })} />
        <Opt title="Leave you alone right away" on={s.quietPlan === "off"} onPress={() => update({ quietPlan: "off" })} />
      </Screen>
    );
  }

  return (
    <Screen
      top={top}
      foot={
        <>
          <Btn title="Allow the microphone" onPress={() => finish(true)} />
          <Btn title="Not now, I'll start without it" kind="quiet" onPress={() => finish(false)} />
        </>
      }
    >
      <H>Here's what happens to your voice</H>
      <Group>
        <Row title="It listens when you tap, and stops when you tap." sub="Silence never stops it. A long pause never ends your turn." />
        <Row title="Onset doesn't keep recordings." sub="Your audio passes through Cloudflare to become text, then it's gone. Nothing is saved there." />
        <Row title="Your words go to an AI service." sub="Anthropic's Claude writes replies and notes from the text. Your audio doesn't go with it." />
        <Row title="Talk is never reviewed." sub="Nothing about how a Talk turn sounded is measured, anywhere." />
        <Row title="Everything else stays on this phone." sub="Your situations, notes, numbers, and pattern. One button in Settings erases it all." />
      </Group>
    </Screen>
  );
}
