import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { planFor } from "@/engine/analysis";
import { topUp } from "@/made-lines";
import { DEFAULT_LENGTH, LENGTHS, SOUND_GROUPS, type Length, type SoundGroup } from "@/lines";
import { focusLabel, suggestRung, warmUpLabel } from "@/plan";
import { update, useStore } from "@/store";
import { space, text, useTokens } from "@/theme";
import { Block, Btn, Chip, Chips, Count, Group, H, H2, Icon, Lab, Lede, LinkText, Muted, Row, Screen, Toggle, Top } from "@/ui";

// Lines in a planned session, with a rough time. A line with its feedback runs
// about 35 seconds. Four is the floor because fewer is a warm-up, not a session.
const SIZES = [4, 6, 8, 10, 12, 16];
const minutes = (n: number) => Math.max(3, Math.round((n * 35) / 60));

// One row in a checklist, the way iOS marks a choice: a check on the right,
// or how many are picked when only some are.
function Pick({ title, sub, on, some, onPress }: { title: string; sub?: string; on: boolean; some?: string; onPress: () => void }) {
  const t = useTokens();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on ? true : some ? "mixed" : false }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 60,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: t.line,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flex: 1 }}>
        <Text style={[text.strong, { color: t.ink }]}>{title}</Text>
        {sub ? <Text style={[text.small, { color: t.muted }]}>{sub}</Text> : null}
      </View>
      {on ? <Icon name="check" color={t.accent} size={20} /> : some ? <Text style={[text.small, { color: t.accent }]}>{some}</Text> : null}
    </Pressable>
  );
}

export default function Train() {
  const router = useRouter();
  const t = useTokens();
  const s = useStore((x) => x);
  const focus = s.focus ?? [];
  const on = new Set(focus);
  const lines = s.sessionLines ?? 8;
  const at = Math.max(0, SIZES.indexOf(lines));
  const length = s.lineLength ?? DEFAULT_LENGTH;
  const mine = s.myLines ?? [];
  const plan = planFor(s.profile, s.hardSounds ?? []);
  const onPlan = Boolean(plan) && plan!.sounds.length === focus.length && plan!.sounds.every((x) => on.has(x));
  const next = s.real ? null : suggestRung(s);

  const setFocus = (next: string[]) => update({ focus: next });
  // Lines for these sounds are written in the background once the picks settle.
  useEffect(() => {
    const wait = setTimeout(() => void topUp(), 700);
    return () => clearTimeout(wait);
  }, [focus.join(","), length]);
  const picked = (g: SoundGroup) => g.sounds.filter((x) => on.has(x));
  // A group switches whole. Single sounds are trimmed with the chips under it.
  const flipGroup = (g: SoundGroup) =>
    setFocus(picked(g).length ? focus.filter((x) => !g.sounds.includes(x)) : [...focus, ...g.sounds]);
  const flipSound = (x: string) => setFocus(on.has(x) ? focus.filter((y) => y !== x) : [...focus, x]);

  return (
    <Screen
      top={<Top />}
      foot={
        <>
          <Muted style={{ textAlign: "center" }}>{warmUpLabel(s)}</Muted>
          <Btn title="Start" onPress={() => router.push("/practice")} />
        </>
      }
    >
      <H>Practice.</H>
      <Lede>Pick the sounds you want to work on. Mix as many as you like.</Lede>

      {plan ? (
        <Block tone="accent" style={{ marginTop: space.md }}>
          <Lab color={t.accent}>Suggested for you</Lab>
          <H2 style={{ marginTop: 6 }}>{focusLabel(plan.sounds)}, with {plan.name}</H2>
          <Muted style={{ marginTop: 4 }}>{plan.why}</Muted>
          <Text style={[text.body, { color: t.ink, marginTop: space.sm }]}>{plan.how}</Text>
          {plan.because ? <Muted style={{ marginTop: 4 }}>{plan.because}</Muted> : null}
          {onPlan ? (
            <Muted style={{ marginTop: space.sm }}>This is the plan you're on.</Muted>
          ) : (
            <Btn title="Use this plan" kind="secondary" style={{ marginTop: space.md }} onPress={() => setFocus(plan.sounds)} />
          )}
        </Block>
      ) : null}

      <Group
        title="Sounds"
        foot={focus.length ? `Lines start with ${focusLabel(focus)}. Tap a sound to leave it out.` : "A mix of everything, leaning on the sounds that show up for you."}
      >
        <Pick title="Everyday mix" on={!focus.length} onPress={() => setFocus([])} />
        {SOUND_GROUPS.map((g) => {
          const some = picked(g);
          const all = some.length === g.sounds.length;
          return (
            <View key={g.key}>
              <Pick title={g.name} sub={some.length ? undefined : g.sounds.join("  ")} on={all} some={some.length && !all ? `${some.length} of ${g.sounds.length}` : undefined} onPress={() => flipGroup(g)} />
              {some.length ? (
                <Chips style={{ marginTop: 0, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line }}>
                  {g.sounds.map((x) => (
                    <Chip key={x} title={x} on={on.has(x)} onPress={() => flipSound(x)} />
                  ))}
                </Chips>
              ) : null}
            </View>
          );
        })}
      </Group>

      <Group title="Session" foot="You can stop early in any session, and it still counts.">
        <Count
          title="Lines"
          sub={`About ${minutes(lines)} minutes`}
          value={String(lines)}
          onLess={() => update({ sessionLines: SIZES[at - 1] })}
          onMore={() => update({ sessionLines: SIZES[at + 1] })}
          lessOff={at <= 0}
          moreOff={at >= SIZES.length - 1}
          less="Fewer lines"
          more="More lines"
        />
        <Count
          title="Length"
          sub={LENGTHS[length].name}
          onLess={() => update({ lineLength: (length - 1) as Length })}
          onMore={() => update({ lineLength: (length + 1) as Length })}
          lessOff={length <= 0}
          moreOff={length >= LENGTHS.length - 1}
          less="Shorter"
          more="Longer"
        />
        <Toggle
          title="End on my lines"
          sub={mine.length ? "Two of your own lines close each session." : "Add your own lines first."}
          on={s.mixMine !== false && mine.length > 0}
          onChange={(v) => update({ mixMine: v })}
        />
        <Row title="Your lines" sub={mine.length ? `${mine.length} saved` : "Your name, your order, your hello"} onPress={() => router.push("/lines")} />
      </Group>

      <Group title="Your record">
        <Row
          title="Your sounds"
          sub={(s.hardSounds ?? []).length ? `Marked as hard: ${focusLabel(s.hardSounds)}` : "Mark the ones that are hard for you"}
          onPress={() => router.push("/sounds")}
        />
      </Group>

      <Group title="Out in the world" foot="Real situations, hardest at the top. One a week is plenty.">
        <Row title="Rehearse a conversation" sub="Your partner plays the other person" onPress={() => router.push("/rehearse")} />
        <Row
          title="Your situations"
          sub={s.real ? `This week: ${s.real.what}` : next ? `Next up: ${next.title}` : `${s.ladder.length} on your list`}
          onPress={() => router.push("/ladder")}
        />
      </Group>
      <View style={{ height: space.md }} />
    </Screen>
  );
}
