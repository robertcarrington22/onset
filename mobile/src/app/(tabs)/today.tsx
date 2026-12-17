// Today. The largest words are the last little win, so the first thing anyone reads
// is something they did. Under it: one practice, ready to say, and what's coming up.
// Once they've practiced, the day's wins take the practice's place.
import { useIsFocused } from "expo-router/react-navigation";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Orb, Primary } from "@/flow-ui";
import { Arrive, GlassRow, Pill, T, Tile } from "@/glass";
import { checkInDue, dayKey, focusLabel, practicedToday, suggestRung, todaysLines, withMine } from "@/plan";
import { withChanged } from "@/reads";
import { update, useStore, type State } from "@/store";
import { Btn, H2, Icon, LinkText, Row, Sheet } from "@/ui";
import { Water } from "@/water/water";
import { addWin, inWords, whenWas, winsToday } from "@/wins";

function headline(s: State, done: boolean): string {
  if (done) {
    const n = winsToday(s).length;
    return n === 1 ? "One little win\ntoday" : `${inWords(n)} little\nwins today`;
  }
  const last = s.wins[s.wins.length - 1];
  if (!last) return "Start with\na few lines";
  return whenWas(last.on) === "Yesterday" && last.text.startsWith("You ") ? `Yesterday y${last.text.slice(1)}` : last.text;
}

export default function Today() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const s = useStore((x) => x);
  const here = useIsFocused();
  const scene = useScene("today");
  const [easier, setEasier] = useState(false);
  const [resting, setResting] = useState(false);
  const [real, setReal] = useState(false);
  const [rings, setRings] = useState(0);

  const done = practicedToday(s);
  const focus = s.focus ?? [];
  const lines = useMemo(() => (done ? [] : withMine(s, withChanged(s, todaysLines(s)))), [done, s.said, focus.join(), s.lineLength, s.sessionLines, s.sessions.length, s.changed, s.myLines, s.tomorrowLines]);
  const head = headline(s, done);
  const use = s.use && s.use.on === dayKey() ? s.use.line : "";
  const suggested = s.real ? null : suggestRung(s);
  const leave = (go: () => void) => () => {
    setEasier(false);
    go();
  };

  // A line to say for real comes first, then the real thing, a check-in, something to try.
  const next = use
    ? { title: `“${use}”`, sub: "Say it for real today", action: "I said it", go: () => { addWin(`You said “${use}” for real`, "real"); update({ use: null }); setRings((n) => n + 1); } }
    : s.real
      ? { title: s.real.what, sub: s.real.when || "This week", action: "Open", go: () => setReal(true) }
      : checkInDue(s)
        ? { title: "Check in", sub: "Eight questions, a minute or two", action: "Open", go: () => router.push("/checkin") }
        : suggested
          ? { title: suggested.title, sub: "One real thing this week", action: "Set up", go: () => router.push({ pathname: "/real/set", params: { rung: suggested.id } }) }
          : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c.dark ? "light" : "dark"} />
      <Water scene={scene} palette={c.water} rings={rings} calm={calm} />
      <Arrive wait={0}>
        <Orb label="Settings" icon="settings" onPress={() => router.push("/settings")} left={322} top={60} />
      </Arrive>
      {here ? <Big color={c.ink} size={head.length > 58 ? 30 : head.length > 40 ? 36 : 44} top={64} calm={calm} style={{ width: f.x(286) }}>{head}</Big> : null}

      {done ? (
        <Arrive>
          <View style={{ position: "absolute", left: f.x(20), width: f.x(350), top: f.y(306), gap: 10 }}>
            {winsToday(s).slice(-3).reverse().map((w, i) => <GlassRow key={i} title={w.text} tall={f.y(74)} />)}
          </View>
        </Arrive>
      ) : (
        <Arrive>
          <Tile at={{ x: 20, y: 306, w: 350, h: 222 }} style={{ padding: f.y(18), paddingHorizontal: 20 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <T strong lines={1} style={{ flexShrink: 1 }}>{focus.length ? `Your sounds: ${focus.length > 5 ? `${focus.length} of them` : focusLabel(focus)}` : "A mix of sounds"}</T>
              <T color={c.on2}>{`${Math.max(2, Math.round((lines.length * 25) / 60))} minutes`}</T>
            </View>
            <T big size={(lines[0] ?? "").length > 54 ? 23 : (lines[0] ?? "").length > 34 ? 26 : 30} lines={3} style={{ marginTop: f.y(6) }}>{lines[0] ? `“${lines[0].replace(/\.$/, "")}”` : ""}</T>
          </Tile>
          <Primary title="Start" onPress={() => router.push("/practice")} left={34} width={322} top={448} height={66} size={22} />
        </Arrive>
      )}

      <Arrive wait={200}>
        {([[20, done ? "Say more" : "Something easier", done ? "mic" : "minus", () => (done ? router.push("/practice") : setEasier(true))], [201, done ? "Add another" : "Add a little win", "plus", () => router.push("/add-win")]] as const).map(([x, title, icon, go]) => (
          <Tile key={title} at={{ x, y: 544, w: 169, h: 84 }} label={title} onPress={go} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 }}>
            <Icon name={icon} color={c.on} size={22} />
            <T strong lines={2} style={{ flexShrink: 1 }}>{title}</T>
          </Tile>
        ))}
        {next ? (
          <Tile at={{ x: 20, y: 642, w: 350, h: 96 }} label={`${next.title}. ${next.sub}. ${next.action}`} onPress={next.go} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 20, paddingRight: 16 }}>
            <View style={{ flex: 1 }}>
              <T size={18} strong lines={2}>{next.title}</T>
              <T size={16} color={c.on2} lines={1}>{next.sub}</T>
            </View>
            <Pill title={next.action} />
          </Tile>
        ) : null}
      </Arrive>

      <Sheet visible={real && Boolean(s.real)} onClose={() => setReal(false)}>
        <H2>{s.real?.what}</H2>
        <Row title="Rehearse it" onPress={() => { setReal(false); router.push("/rehearse"); }} />
        <Row title="Say how it went" onPress={() => { setReal(false); router.push("/real/report"); }} />
      </Sheet>

      <Sheet visible={easier} onClose={() => { setEasier(false); setResting(false); }}>
        {resting ? (
          <>
            <H2>See you tomorrow</H2>
            <Btn title="Done" style={{ marginTop: 22 }} onPress={() => { setResting(false); setEasier(false); }} />
          </>
        ) : (
          <>
            <H2>Something easier</H2>
            <Row title="One line" onPress={leave(() => router.push("/short"))} />
            <Row title="Say anything" onPress={leave(() => router.push({ pathname: "/practice", params: { free: "1" } }))} />
            <Row title="No voice" onPress={leave(() => router.push("/quiet"))} />
            <Row title="Talk, no notes" onPress={leave(() => router.push("/talk"))} />
            <Row title="Nothing today" onPress={() => setResting(true)} />
            <LinkText title="Something coming up?" onPress={leave(() => router.push("/soon"))} />
          </>
        )}
      </Sheet>
    </View>
  );
}
