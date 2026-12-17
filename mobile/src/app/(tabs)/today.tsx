// Today. The largest words are the last little win, so the first thing anyone reads
// is something they did. Under it: one practice, ready to say, and what's coming up.
// Once they've practiced, the day's wins take the practice's place.
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useFlow, useFrame } from "@/flow";
import { Primary } from "@/flow-ui";
import { GlassRow, Pair, Pill, T, Tile } from "@/glass";
import { checkInDue, dayKey, focusLabel, practicedToday, suggestRung, todaysLines, withMine } from "@/plan";
import { withChanged } from "@/reads";
import { update, useStore, type State } from "@/store";
import { TabPage } from "@/tab-page";
import { Group, Icon, Row, Sheet } from "@/ui";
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
  const s = useStore((x) => x);
  const [easier, setEasier] = useState(false);
  const [resting, setResting] = useState(false);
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
      ? { title: s.real.what, sub: s.real.when ? `After I ${s.real.when.replace(/^(after )?i /i, "")}` : "This week", action: "Open", go: () => router.push("/real/open") }
      : checkInDue(s)
        ? { title: "Check in", sub: "Eight questions, a minute or two", action: "Open", go: () => router.push("/checkin") }
        : suggested
          ? { title: suggested.title, sub: "One real thing this week", action: "Set up", go: () => router.push({ pathname: "/real/set", params: { rung: suggested.id } }) }
          : null;

  const say = lines[0] ? `“${lines[0].replace(/\.$/, "")}”` : "";
  const half = f.large ? undefined : f.x(169) - 64;
  return (
    <>
      <TabPage shore head={head} size={head.length > 58 ? 30 : head.length > 40 ? 36 : 44} top={64} at={306} across={286} rings={rings} orb={{ label: "Settings", icon: "settings", onPress: () => router.push("/settings") }}>
        <View style={{ gap: 14 }}>
          {done ? (
            <View style={{ gap: 10, minHeight: f.y(222) }}>
              {winsToday(s).slice(-3).reverse().map((w, i) => <GlassRow key={i} title={w.text} tall={f.y(74)} />)}
            </View>
          ) : (
            <Tile style={{ minHeight: f.y(222), paddingTop: f.y(18), paddingHorizontal: 14, paddingBottom: 14, gap: 14, justifyContent: "space-between" }}>
              <View style={{ paddingHorizontal: 6 }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 }}>
                  <T strong style={{ flexShrink: 1 }}>{focus.length ? `Your sounds: ${focus.length > 5 ? `${focus.length} of them` : focusLabel(focus)}` : "A mix of sounds"}</T>
                  <T color={c.on2}>{`${Math.max(2, Math.round((lines.length * 25) / 60))} minutes`}</T>
                </View>
                <T big size={say.length > 56 ? 23 : say.length > 36 ? 26 : 30} style={{ marginTop: f.y(6) }}>{say}</T>
              </View>
              <Primary inline title="Start" onPress={() => router.push("/practice")} width={322} height={66} size={22} />
            </Tile>
          )}
          <Pair>
            {([[done ? "Say more" : "Something easier", done ? "mic" : "minus", () => (done ? router.push("/practice") : setEasier(true))], [done ? "Add another" : "Add a little win", "plus", () => router.push("/add-win")]] as const).map(([title, icon, go]) => (
              <Tile key={title} label={title} onPress={go} style={{ flexGrow: 1, minHeight: f.y(84), flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12 }}>
                <Icon name={icon} color={c.on} size={22} />
                <T strong wide={half} style={{ flexShrink: 1 }}>{title}</T>
              </Tile>
            ))}
          </Pair>
          {next ? (
            <Tile label={`${next.title}. ${next.sub}. ${next.action}`} onPress={next.go} style={{ minHeight: f.y(96), flexDirection: f.large ? "column" : "row", alignItems: f.large ? "flex-start" : "center", gap: 12, paddingLeft: 20, paddingRight: 16, paddingVertical: 12 }}>
              <View style={f.large ? null : { flex: 1 }}>
                <T size={18} strong>{next.title}</T>
                <T size={16} color={c.on2}>{next.sub}</T>
              </View>
              <Pill title={next.action} />
            </Tile>
          ) : null}
        </View>
      </TabPage>

      <Sheet visible={easier} title={resting ? "See you tomorrow" : "Something easier"} onClose={() => { setEasier(false); setResting(false); }}>
        {resting ? null : (
          <Group>
            <Row title="One line" icon="minus" onPress={leave(() => router.push("/short"))} />
            <Row title="Say anything" icon="mic" onPress={leave(() => router.push({ pathname: "/practice", params: { free: "1" } }))} />
            <Row title="No voice" icon="quiet" onPress={leave(() => router.push("/quiet"))} />
            <Row title="Talk, no notes" icon="talk" onPress={leave(() => router.push("/talk"))} />
            <Row title="Something coming up" icon="hold" onPress={leave(() => router.push("/soon"))} />
            <Row title="Nothing today" icon="moon" onPress={() => setResting(true)} />
          </Group>
        )}
      </Sheet>
    </>
  );
}
