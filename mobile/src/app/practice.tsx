// Practice, as one stretch of water. The mic opens once, lines pass through, and
// nothing is judged on the way. What was heard waits downstream, where one or two
// words stand in the current to go back to, or not.
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { snapshot, type Coach } from "@/engine/analysis";
import { coach } from "@/engine/api";
import { faceWanted } from "@/engine/face";
import { useRun, type Result } from "@/engine/run";
import { face, useCalm, useFlow, useFrame, useScene, waterSize, type Place } from "@/flow";
import { Big, lineSize, Orb, Primary, Quiet, Say, Soft } from "@/flow-ui";
import { clampLength, DEFAULT_LENGTH, LENGTHS } from "@/lines";
import { markSaid, topUp } from "@/made-lines";
import { dayKey, todaysLines, withMine } from "@/plan";
import { moment, say } from "@/praise";
import { picks, sessionSummary, type Pick } from "@/picks";
import { markChanged, saveRead, unmarkChanged, withChanged } from "@/reads";
import { countSession } from "@/reminders";
import { Review } from "@/review";
import { getState, update, useStore, type Feel } from "@/store";
import { space, strongFace } from "@/theme";
import { Btn, H, H2, Lede, LinkText, Screen, Sheet, Stepper, Toggle, Top } from "@/ui";
import { VoiceLine } from "@/voice-line-view";
import { Water } from "@/water/water";

type Stage = "run" | "river" | "word" | "review" | "swap" | "feel" | "widened" | "close";

// Where the two stones stand, on the 390 by 844 design.
const SPOTS = [{ x: 126, y: 318, r: 66 }, { x: 276, y: 506, r: 52 }];
const PLACE: Record<Exclude<Stage, "review">, Place> = { run: "run", river: "river", word: "word", swap: "close", feel: "feel", widened: "widened", close: "close" };
// The long curve of an eased start, drawn over a hard one for comparison.
const EASED = "M60 200 " + Array.from({ length: 28 }, (_, i) => { const u = Math.min(1, (i * 10) / 250); return `L${60 + i * 10} ${(200 - 180 * u * u * (3 - 2 * u)).toFixed(1)}`; }).join(" ");

const lines0 = () => Math.max(getState().totals?.lines ?? 0, 0);

export default function Practice() {
  const router = useRouter();
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/today"));
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const s = useStore((x) => x);
  const params = useLocalSearchParams<{ free?: string; mine?: string; say?: string }>();
  const free = params.free === "1";
  // Their own words: every saved line, or the one line from "Something coming up?".
  const own = params.mine === "1" || Boolean(params.say);
  const [lines, setLines] = useState(() => {
    const st = getState();
    if (params.say) return [params.say];
    if (free) return ["Say anything you like"];
    if (params.mine === "1" && st.myLines?.length) return st.myLines.slice(0, 16).map((l) => l.text);
    return withMine(st, withChanged(st, todaysLines(st)));
  });
  const [stage, setStage] = useState<Stage>("run");
  const [index, setIndex] = useState(0);
  const [stretching, setStretching] = useState(false);
  const [menu, setMenu] = useState(false);
  const [word, setWord] = useState<Pick | null>(null);
  const [again, setAgain] = useState<Pick | null>(null); // going back for one word's line
  const [praise, setPraise] = useState<{ text: string; n: number } | null>(null);
  const [rings, setRings] = useState(0);
  const [good, setGood] = useState("");
  const [hardLine, setHardLine] = useState("");
  const [note, setNote] = useState<Coach | null>(null);

  const length = s.lineLength ?? DEFAULT_LENGTH;
  const line = again?.line ?? lines[index] ?? null;
  const last = again !== null || index >= lines.length - 1;
  const [sizeBefore] = useState(() => waterSize(lines0()));
  const kept = useRef<string[]>([]);
  const changed = useRef<string[]>([]);
  // Lines here because their word was changed on an earlier day.
  const [cameBack] = useState(() => new Map((getState().changed ?? []).filter((x) => x.on < dayKey()).map((x) => [x.line, x.word])));

  // ---- praise, on the way through ----
  // A line or two in a run at most, never twice in a row, and always about the
  // line before. In one session out of four it's only the ripple.
  const stageNow = useRef(stage);
  stageNow.current = stage;
  const praisedAt = useRef(-9);
  const wordless = useRef((getState().sessions.length + 1) % 4 === 0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onResult = useCallback((r: Result) => {
    const back = r.line ? cameBack.get(r.line) : undefined;
    if (r.line && back && r.text && !r.swaps.length) {
      // A line that came back is settled once it's been said as written.
      kept.current = [...kept.current, back];
      cameBack.delete(r.line);
      unmarkChanged(r.line);
    }
    if (stageNow.current !== "run" || r.again || r.id - praisedAt.current < 3) return;
    const did = moment(r, back);
    if (!did) return;
    praisedAt.current = r.id;
    setRings((n) => n + 1);
    if (wordless.current) return;
    setPraise({ text: say(did.what, did.word), n: r.id });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPraise(null), 4200);
  }, [cameBack]);

  const run = useRun(onResult);
  const { phase, results, waiting } = run;

  // Start was the tap on the screen before this one, so the mic opens right away.
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    void run.begin();
  }, [run]);

  // Written lines that arrive after the run started replace the bank lines still
  // ahead. The line on screen never changes under anyone.
  const at = useRef(index);
  at.current = index;
  useEffect(() => {
    if (own || free || !getState().focus?.length) return;
    let live = true;
    void topUp().then(() => {
      if (!live) return;
      setLines((cur) => {
        const done = cur.slice(0, at.current + 1);
        const mine = new Set((getState().myLines ?? []).map((l) => l.text));
        const ahead = cur.slice(at.current + 1);
        const ownAhead = ahead.filter((l) => mine.has(l));
        const fresh = todaysLines(getState(), ahead.length - ownAhead.length, getState().lineLength ?? DEFAULT_LENGTH, done);
        return fresh.length === ahead.length - ownAhead.length ? [...done, ...fresh, ...ownAhead] : cur;
      });
    });
    return () => {
      live = false;
    };
  }, [own, free]);

  // ---- moving through ----
  const counted = useRef(false);
  const toRiver = () => {
    setPraise(null);
    setAgain(null);
    setMenu(false);
    setStage("river");
    if (counted.current) return;
    counted.current = true;
    countSession();
  };

  const next = () => {
    if (phase !== "listening") return;
    void run.said(free ? null : line, { stretching, more: !last, again: Boolean(again) });
    if (line && !free) markSaid(line);
    if (last) return toRiver();
    setIndex(index + 1);
  };

  const stop = () => {
    run.close();
    if (again || results.length || waiting) return toRiver();
    leave();
  };

  const goAgain = (p: Pick) => {
    setAgain(p);
    setStage("run");
    void run.begin();
  };

  // ---- the menu, for changing the line in front of them ----
  const passed = useRef<string[]>([]);
  const swapLine = () => {
    if (!line) return;
    passed.current = [...passed.current, line];
    let [fresh] = todaysLines(getState(), 1, length, [...lines, ...passed.current]);
    if (!fresh) {
      passed.current = [line];
      [fresh] = todaysLines(getState(), 1, length, [...lines, line]);
    }
    if (!fresh) return;
    void run.said(line, { stretching, more: true, skip: true });
    setLines(lines.map((l, i) => (i === index ? fresh : l)));
    setMenu(false);
  };
  const setLength = (n: number) => {
    const to = clampLength(n);
    update({ lineLength: to });
    void topUp(to);
    const done = lines.slice(0, index);
    const mine = new Set((getState().myLines ?? []).map((l) => l.text));
    const ahead = lines.slice(index).filter((l) => mine.has(l));
    void run.said(line, { stretching, more: true, skip: true });
    setLines([...done, ...todaysLines(getState(), lines.length - index - ahead.length, to, done), ...ahead]);
  };

  // ---- downstream ----
  const most = s.noteEvery === 0 ? 0 : s.noteEvery === 3 ? 1 : 2;
  const settled = waiting === 0;
  const found = useMemo(() => (settled ? picks(results, most) : []), [results, most, settled]);
  const stones = useMemo(() => found.map((_, i) => SPOTS[i]), [found]);

  // One true thing about the whole run, once every line is in.
  const goodFor = useRef(-1);
  useEffect(() => {
    if (stage !== "river" || !settled || goodFor.current === results.length) return;
    goodFor.current = results.length;
    const back = results.findLast((r) => r.again);
    // Easing into a word isn't praised while the same word stands in the water.
    const did = results.map((r) => moment(r)).filter((m) => m !== null).filter((m) => m.what !== "eased" || !found.some((p) => p.word.toLowerCase() === m.word.toLowerCase()));
    const best = back ? { what: "back" as const, word: word?.word ?? "" } : kept.current.length ? { what: "kept" as const, word: kept.current[0] } : (did.find((m) => m.what === "stayed") ?? did[0]);
    setGood(best ? say(best.what, best.word) : results.length ? `${results.length} ${results.length === 1 ? "line" : "lines"} out loud` : "");
  }, [stage, settled, results, word, found]);

  // One note on the whole run, written while they look at the water. It also
  // picks tomorrow's lines. One call a session.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || stage === "run" || !settled) return;
    const weight = (r: Result) => r.analysis!.events.length + (r.analysis!.targets?.errors.length ?? 0);
    const best = results.filter((r) => r.analysis).sort((a, b) => weight(b) - weight(a))[0];
    if (!best?.analysis) return;
    asked.current = true;
    coach({ analysis: best.analysis, snapshot: snapshot(getState().profile), transcript: best.text, session: sessionSummary(results, kept.current, changed.current) })
      .then((x) => {
        setNote(x);
        update({ tomorrowLines: x.drill.lines.slice(0, 4) });
      })
      .catch(() => {}); // the lines are still there to look at
  }, [stage, settled, results]);

  // A word the line had and they didn't say. Asked about once, and only then.
  const swap = useMemo(() => {
    for (const r of results) {
      const x = r.swaps.find((y) => y.planned.split(" ").length <= 3); // longer is another sentence, not a swap
      if (x && r.line) return { line: r.line, ...x };
    }
    return null;
  }, [results]);
  const [answered, setAnswered] = useState(false);
  const answer = (yes: boolean) => {
    if (!swap) return;
    setAnswered(true);
    if (yes) {
      changed.current = [...changed.current, swap.planned];
      markChanged(swap.line, swap.planned);
    }
    saveRead({ from: "practice", meant: yes ? "swap" : "yes" });
    setStage("feel");
  };

  const leaveRiver = () => setStage(swap && !answered ? "swap" : "feel");

  const felt = useRef(false);
  const feel = (was: Feel["was"]) => {
    if (felt.current) return;
    felt.current = true;
    const step = was === "easy" ? 1 : was === "hard" ? -1 : 0;
    update((x) => ({
      feels: [...(x.feels ?? []), { on: dayKey(), was }].slice(-200),
      ...(step && !own && !free ? { lineLength: clampLength((x.lineLength ?? DEFAULT_LENGTH) + step) } : {}),
    }));
    if (waterSize(lines0()) !== sizeBefore) return setStage("widened");
    if (was !== "hard") return leave();
    setHardLine(say("hard"));
    setStage("close");
  };

  // ---- drawing ----
  const place: Place = stage === "review" ? "river" : stage === "word" && word?.type === "hard_onset" ? "hardword" : PLACE[stage];
  // It opens on Today's water, so going in looks like the level rising.
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    const go = setTimeout(() => setArrived(true), 60);
    return () => clearTimeout(go);
  }, []);
  const scene = useScene(arrived ? place : "today", stage === "river" ? stones : undefined);
  const light = place === "run" || place === "river" || place === "close" || place === "widened";

  if (stage === "run" && phase === "off") {
    return (
      <Screen
        top={<Top close onBack={() => (results.length ? toRiver() : leave())} />}
        foot={
          <>
            <Btn title="No-voice session" onPress={() => router.replace("/quiet")} />
            <Btn title="How to turn it on" kind="secondary" onPress={() => Linking.openSettings()} />
          </>
        }
      >
        <View style={{ marginTop: space.lg }}>
          <H>The microphone is off for Onset</H>
          <Lede>Turn it on in your phone's settings, under Onset. Or do a no-voice session. It counts the same.</Lede>
        </View>
      </Screen>
    );
  }

  if (stage === "review") return <Review results={results} note={note} playing={run.playing} onPlay={(r) => void run.play(r)} onBack={() => setStage("river")} />;

  const shown = (line ?? "").replace(/\.$/, ""); // set this large, a full stop only adds weight
  const heard = word ? results.find((r) => r.id === word.id) : undefined;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={light || c.dark ? "light" : "dark"} />
      <Water scene={scene} palette={c.water} rings={rings} calm={calm} />

      {stage === "run" ? (
        <>
          {phase === "listening" ? (
            <Soft wait={0}>
              <View accessible accessibilityLabel={faceWanted() ? "The microphone and camera are on" : "The microphone is on"} style={{ position: "absolute", left: f.x(24), top: f.y(60), height: 44, flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text maxFontSizeMultiplier={1.2} style={[strongFace, { fontSize: 20, color: c.on }]}>{faceWanted() ? "Mic and camera on" : "Mic on"}</Text>
              </View>
            </Soft>
          ) : null}
          <Soft>
            {free || own || again ? null : <Orb label="Change this line" icon="more" onPress={() => setMenu(true)} left={268} top={60} on />}
            <Orb label="Stop here" icon="close" onPress={stop} left={322} top={60} on />
          </Soft>
          <Big color={c.on} size={lineSize(shown)} top={128} calm={calm} wait={arrived && index ? 120 : 420}>
            {shown}
          </Big>
          {phase === "listening" && !calm ? (
            <Animated.View entering={FadeIn.duration(700).delay(200)} exiting={FadeOut.duration(170)} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: f.y(462), height: f.y(168) }}>
              <VoiceLine color={c.on} style={{ flex: 1 }} />
            </Animated.View>
          ) : null}
          {praise ? (
            <Animated.View key={praise.n} accessibilityLiveRegion="polite" entering={FadeIn.duration(750).delay(500)} exiting={FadeOut.duration(900)} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0 }}>
              <Say color={c.on2} top={636} align="center">{praise.text}</Say>
            </Animated.View>
          ) : null}
          <Primary title={last ? "Done" : "Next"} onPress={next} />
        </>
      ) : null}

      {stage === "river" ? (
        <>
          <Big color={c.on} size={56} top={64} calm={calm}>{"You kept\ngoing"}</Big>
          <Soft key={settled ? "in" : "wait"} wait={settled ? 500 : 300}>
            {!settled ? (
              <Say color={c.on2} top={198}>Listening back</Say>
            ) : run.problem ? (
              <>
                <Say color={c.on} top={198}>{`I couldn't send some of that. ${run.problem} It still counts.`}</Say>
                <Quiet title="Send it again" onPress={run.resend} top={250} color={c.on} />
              </>
            ) : (
              <Say color={c.on2} top={198}>{good}</Say>
            )}
          </Soft>
          {found.map((p, i) => {
            const spot = SPOTS[i];
            return (
              <Animated.View key={p.word} entering={FadeIn.duration(420).delay(700 + i * 200)} exiting={FadeOut.duration(170)} style={{ position: "absolute", left: f.x(spot.x - spot.r), top: f.y(spot.y) - f.x(spot.r), width: f.x(spot.r * 2), height: f.x(spot.r * 2) }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${p.word}. Look at it again`}
                  onPress={() => {
                    setWord(p);
                    setStage("word");
                  }}
                  style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 }}
                >
                  <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: face.strong, fontSize: i ? 26 : 30, letterSpacing: -0.5, color: c.stoneInk }}>{p.word}</Text>
                </Pressable>
              </Animated.View>
            );
          })}
          {results.length ? (
            <Soft wait={900}>
              <Quiet title="See every line" onPress={() => setStage("review")} top={612} color={c.on} />
            </Soft>
          ) : null}
          <Primary title="Done" onPress={leaveRiver} />
        </>
      ) : null}

      {stage === "word" && word ? (
        <>
          <Soft>
            <Orb label="Back to the run" icon="close" onPress={() => setStage("river")} left={16} top={60} />
            {heard ? <Orb label={run.playing === heard.id ? "Stop" : "Hear yourself"} icon={run.playing === heard.id ? "stop" : "play"} onPress={() => void run.play(heard)} left={310} top={134} size={56} /> : null}
          </Soft>
          <Big color={c.ink} size={Math.min(60, 560 / Math.max(6, word.word.length))} top={128} calm={calm} wait={340}>{word.word}</Big>
          <Soft wait={420}>
            {(s.hideAfter ?? []).includes("labels") ? null : <Say color={c.ink2} top={198} size={20} width={270}>{word.sub}</Say>}
            {(s.hideAfter ?? []).includes("tip") ? null : <Say color={c.on} top={512} size={28} strong>{word.tip}</Say>}
          </Soft>
          {word.type === "hard_onset" ? (
            <Soft wait={900}>
              <Svg pointerEvents="none" width={f.width} height={f.y(230)} viewBox="0 0 390 230" preserveAspectRatio="none" style={{ position: "absolute", left: 0, top: f.y(262) }}>
                <Path d={EASED} fill="none" stroke={c.on} strokeWidth={3} strokeLinecap="round" />
              </Svg>
              <Say color={c.on} top={388} left={236} width={100} size={15} strong>Eased</Say>
            </Soft>
          ) : null}
          <Primary title="Say it again" onPress={() => goAgain(word)} />
        </>
      ) : null}

      {stage === "swap" && swap ? (
        <>
          <Big color={c.on} size={52} top={100} calm={calm}>{"Did you change\na word"}</Big>
          <Soft wait={420}>
            <Say color={c.on} top={236} size={20}>{`The line said “${swap.planned}”. I heard “${swap.said}”.`}</Say>
          </Soft>
          <Soft wait={500}>
            <Primary title="I changed it" onPress={() => answer(true)} top={590} height={70} size={24} />
            <Quiet title="You misheard" onPress={() => answer(false)} top={686} color={c.on} />
          </Soft>
        </>
      ) : null}

      {stage === "feel" ? (
        <>
          <Big color={c.ink} size={60} top={72} calm={calm}>{"How was\nthat"}</Big>
          {(([["Easy", "easy", 216, 156, c.dark ? c.on : "#0A2A30"], ["Okay", "okay", 400, 160, c.on], ["Hard", "hard", 600, 170, c.on]]) as [string, Feel["was"], number, number, string][]).map(([title, was, top, tall, color], i) => (
            <Animated.View key={was} entering={FadeIn.duration(420).delay(380 + i * 90)} style={{ position: "absolute", left: 0, right: 0, top: f.y(top), height: f.y(tall) }}>
              <Pressable accessibilityRole="button" onPress={() => feel(was)} style={({ pressed }) => ({ flex: 1, justifyContent: "center", alignItems: "flex-end", paddingHorizontal: 32, opacity: pressed ? 0.6 : 1 })}>
                <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: face.big, fontSize: 48, lineHeight: 56, letterSpacing: -1.2, color }}>{title}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </>
      ) : null}

      {stage === "widened" ? (
        <>
          <Big color={c.on} size={60} top={456} calm={calm} wait={1400}>{`Your ${sizeBefore}\nis a ${waterSize(lines0())}`}</Big>
          <Soft wait={1750}>
            <Say color={c.on} top={596} size={20}>{`${lines0()} times out loud`}</Say>
          </Soft>
          <Primary title="Done" onPress={leave} />
        </>
      ) : null}

      {stage === "close" ? (
        <>
          <Big color={c.on} size={48} top={128} calm={calm}>{hardLine}</Big>
          <Primary title="Done" onPress={leave} />
        </>
      ) : null}

      <Sheet visible={menu} onClose={() => setMenu(false)}>
        <H2>This line</H2>
        <LinkText title="Give me a different line" onPress={swapLine} />
        <Toggle title="I'm stretching on purpose" on={stretching} onChange={setStretching} />
        <Stepper label="Line length" names={LENGTHS.map((l) => l.name)} value={length} less="Shorter" more="Longer" onChange={setLength} />
        <Btn title="Back to it" style={{ marginTop: space.lg }} onPress={() => setMenu(false)} />
      </Sheet>
    </View>
  );
}
