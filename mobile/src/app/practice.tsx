// Practice, as one stretch of water. The mic opens once, lines pass through, and
// nothing is judged on the way. At the end they get their own voice back, line by
// line, with the place something happened lit up, and one line to use today.
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { snapshot, type Coach } from "@/engine/analysis";
import { coach } from "@/engine/api";
import { faceWanted } from "@/engine/face";
import { useRun, type Result } from "@/engine/run";
import { useCalm, useFlow, useFrame, useScene, type Place } from "@/flow";
import { Floor, LineMenu, Big, lineSize, Orb, Primary, Quiet, Say, Soft } from "@/flow-ui";
import { clampLength, DEFAULT_LENGTH, LENGTHS } from "@/lines";
import { markSaid, topUp } from "@/made-lines";
import { dayKey, todaysLines, withMine } from "@/plan";
import { moment, say } from "@/praise";
import { picks, sessionSummary, type Pick } from "@/picks";
import { markSaidOnce } from "@/bank";
import { Arrive, T } from "@/glass";
import { practiceSet, type SetKey } from "@/sets";
import { headline, lineToUse, takeOf } from "@/takes";
import { TakeRow, UseLine } from "@/take-row";
import { addWin } from "@/wins";
import { markChanged, reclaim, saveRead, withChanged } from "@/reads";
import { countSession } from "@/reminders";
import { Review } from "@/review";
import { getState, update, useStore } from "@/store";
import { space, strongFace } from "@/theme";
import { Btn, H, H2, Icon, Lede, LinkText, Screen, Top } from "@/ui";
import { VoiceLine } from "@/voice-line-view";
import { Water } from "@/water/water";

type Stage = "run" | "takes" | "word" | "review";

const PLACE: Record<Exclude<Stage, "review">, Place> = { run: "run", takes: "sea", word: "word" };
// The long curve of an eased start, drawn over a hard one for comparison.
const EASED = "M60 200 " + Array.from({ length: 28 }, (_, i) => { const u = Math.min(1, (i * 10) / 250); return `L${60 + i * 10} ${(200 - 180 * u * u * (3 - 2 * u)).toFixed(1)}`; }).join(" ");

export default function Practice() {
  const router = useRouter();
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/today"));
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const s = useStore((x) => x);
  const params = useLocalSearchParams<{ free?: string; mine?: string; say?: string; set?: SetKey }>();
  const free = params.free === "1";
  // Their own words: every saved line, or the one line from "Something coming up?".
  const own = params.mine === "1" || Boolean(params.say) || Boolean(params.set);
  const [set] = useState(() => (params.set ? practiceSet(getState(), params.set) : null));
  const [lines, setLines] = useState(() => {
    const st = getState();
    if (params.say) return [params.say];
    if (set?.lines.length) return set.lines;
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
  const [note, setNote] = useState<Coach | null>(null);

  const length = s.lineLength ?? DEFAULT_LENGTH;
  const line = again?.line ?? lines[index] ?? null;
  const last = again !== null || index >= lines.length - 1;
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
      reclaim(r.line, back);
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
  const toTakes = () => {
    setPraise(null);
    setAgain(null);
    setMenu(false);
    setStage("takes");
    if (counted.current) return;
    counted.current = true;
    countSession(set?.win ?? "You practiced");
  };

  const next = () => {
    if (phase !== "listening") return;
    void run.said(free || set?.own ? null : line, { stretching, more: !last, again: Boolean(again), quiet: set?.unmeasured });
    if (line && !free) {
      markSaid(line);
      markSaidOnce(line);
    }
    if (last) return toTakes();
    setIndex(index + 1);
  };

  const stop = () => {
    run.close();
    if (again || results.length || waiting) return toTakes();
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

  // What each line gets beside it, and the one measured thing at the top.
  const firsts = useMemo(() => results.filter((r) => !r.again), [results]);
  const went = again ?? (results.some((r) => r.again) ? word : null);
  const head = !settled ? "Listening back" : set?.unmeasured ? "You stuttered\non purpose" : headline(results, went?.word ?? "");
  const carry = useMemo(() => (free || set?.own ? "" : lineToUse(firsts)), [firsts, free, set]);

  // Counted once the lines are in: staying with a word, and the voice for Progress.
  const tallied = useRef(0);
  useEffect(() => {
    if (stage !== "takes" || !settled || tallied.current === results.length) return;
    const fresh = results.slice(tallied.current);
    tallied.current = results.length;
    const stuck = fresh.map((r) => takeOf(r)).filter((t) => t.stuck);
    const shape = results.findLast((r) => r.shape.length)?.shape;
    update((x) => ({
      stayed: (x.stayed ?? 0) + stuck.length,
      wentBack: (x.wentBack ?? 0) + fresh.filter((r) => r.again).length,
      ...(shape ? { lastShape: shape.map((v) => Math.round(v * 100) / 100) } : {}),
    }));
    if (stuck.length) addWin(`You stayed with “${stuck[0].word}”`, "practice");
    if (fresh.some((r) => r.again) && word) addWin(`You went back for “${word.word}”`, "practice");
  }, [stage, settled, results, word]);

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

  // A word the line had and they didn't say. It's asked on the line itself, and only
  // they know. "I changed it" brings that line back on another day.
  const [owned, setOwned] = useState<number[]>([]);
  const swapOf = (r: Result) => (r.line ? r.swaps.find((y) => y.planned.split(" ").length <= 3) : undefined); // longer is another sentence, not a swap
  const changedIt = (r: Result) => {
    const x = swapOf(r);
    if (!x || !r.line) return;
    setOwned((o) => [...o, r.id]);
    changed.current = [...changed.current, x.planned];
    markChanged(r.line, x.planned);
    saveRead({ from: "practice", meant: "swap" });
  };

  const look = (r: Result) => {
    const known = found.find((p) => p.id === r.id);
    const t = takeOf(r);
    setWord(known ?? { id: r.id, line: r.line ?? r.text, word: t.word, type: "take", sub: t.note || "Hear it, or say it again", tip: t.stuck ? "Go back to the start and ease in" : "Let air move first" });
    setStage("word");
  };

  // ---- drawing ----
  const place: Place = stage === "review" ? "sea" : stage === "word" && word?.type === "hard_onset" ? "hardword" : PLACE[stage];
  // It opens on Today's water, so going in looks like the level rising.
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    const go = setTimeout(() => setArrived(true), 60);
    return () => clearTimeout(go);
  }, []);
  const scene = useScene(arrived ? place : "today");
  const light = place === "run" || place === "sea";
  const inset = useSafeAreaInsets();

  if (stage === "run" && phase === "off") {
    return (
      <Screen
        top={<Top close onBack={() => (results.length ? toTakes() : leave())} />}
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

  if (stage === "review") return <Review results={results} note={note} playing={run.playing} onPlay={(r) => void run.play(r)} onBack={() => setStage("takes")} />;

  const shown = (line ?? "").replace(/\.$/, ""); // set this large, a full stop only adds weight
  const heard = word ? results.find((r) => r.id === word.id) : undefined;

  // The word up close, as a page that scrolls, for the largest text.
  if (f.huge && stage === "word" && word) {
    return (
      <Screen top={<Top close onBack={() => setStage("takes")} />} foot={<Btn title="Say it again" onPress={() => goAgain(word)} />}>
        <H>{word.word}</H>
        {(s.hideAfter ?? []).includes("labels") ? null : <Lede>{word.sub}</Lede>}
        {(s.hideAfter ?? []).includes("tip") ? null : <H2 style={{ marginTop: space.lg }}>{word.tip}</H2>}
        {heard ? <LinkText title={run.playing === heard.id ? "Stop" : "Hear yourself"} onPress={() => void run.play(heard)} /> : null}
      </Screen>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={light || c.dark ? "light" : "dark"} />
      <Water scene={scene} palette={c.water} rings={rings} calm={calm} />

      {stage === "run" ? (
        <>
          {phase === "listening" ? (
            <Soft wait={0}>
              <View accessible accessibilityLabel={faceWanted() ? "The microphone and camera are on" : "The microphone is on"} style={{ position: "absolute", left: f.x(24), top: f.y(60), height: 44, flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Icon name="mic" color={c.on} />
                <Text maxFontSizeMultiplier={faceWanted() ? 1.15 : 1.6} style={[strongFace, { fontSize: 20, color: c.on }]}>{faceWanted() ? "Mic and camera on" : "Mic on"}</Text>
              </View>
            </Soft>
          ) : null}
          <Soft>
            {free || own || again ? null : <Orb label="Change this line" icon="more" onPress={() => setMenu(true)} left={268} top={60} on />}
            <Orb label="Stop here" icon="close" onPress={stop} left={322} top={60} on />
          </Soft>
          <Big color={c.on} size={lineSize(shown)} top={128} room={326} calm={calm} wait={arrived && index ? 120 : 420}>
            {shown}
          </Big>
          {phase === "listening" && !calm ? (
            <Animated.View entering={FadeIn.duration(700).delay(200)} exiting={FadeOut.duration(170)} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: f.y(462), height: f.y(168) }}>
              <VoiceLine color={c.on} style={{ flex: 1 }} />
            </Animated.View>
          ) : null}
          {praise ? (
            <Animated.View key={praise.n} accessibilityLiveRegion="polite" entering={FadeIn.duration(750).delay(500)} exiting={FadeOut.duration(900)} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0 }}>
              <Say color={c.on2} foot={660} align="center">{praise.text}</Say>
            </Animated.View>
          ) : null}
          <Primary title={last ? "Done" : "Next"} onPress={next} />
        </>
      ) : null}

      {stage === "takes" ? (
        <>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: Math.max(inset.top + 10, f.y(62)), paddingHorizontal: f.x(20), paddingBottom: f.y(150) }}>
            <Arrive key={settled ? "in" : "wait"}>
              <View accessible accessibilityRole="header" accessibilityLiveRegion="polite">
                <T big size={40}>{head}</T>
              </View>
              {settled && run.problem ? (
                <View style={{ marginTop: 10 }}>
                  <T color={c.on2}>{`Some of that couldn’t be sent. ${run.problem} It still counts.`}</T>
                  <Quiet title="Send it again" onPress={run.resend} color={c.on} />
                </View>
              ) : null}
              <View style={{ marginTop: f.y(18), gap: 8 }}>
                {firsts.map((r) => {
                  const x = swapOf(r);
                  return (
                    <TakeRow
                      key={r.id}
                      result={r}
                      own={Boolean(free || set?.own)}
                      playing={run.playing === r.id}
                      heard={x && !owned.includes(r.id) ? x : null}
                      back={owned.includes(r.id)}
                      onPlay={() => void run.play(r)}
                      onOpen={free || set?.own ? undefined : () => look(r)}
                      onChanged={() => changedIt(r)}
                    />
                  );
                })}
                {Array.from({ length: waiting }, (_, i) => <TakeRow key={`w${i}`} />)}
                {settled && carry ? <UseLine line={carry} /> : null}
              </View>
              {settled && note ? (
                <View style={{ marginTop: 6 }}><Quiet title="See what it heard, word by word" onPress={() => setStage("review")} color={c.on} /></View>
              ) : null}
            </Arrive>
          </ScrollView>
          <Floor deep={5} />
          <Primary title="Done" onPress={leave} top={732} height={64} size={22} />
        </>
      ) : null}

      {stage === "word" && word ? (
        <>
          <Soft>
            <Orb label="Back to your lines" icon="close" onPress={() => setStage("takes")} left={16} top={60} />
            {heard ? <Orb label={run.playing === heard.id ? "Stop" : "Hear yourself"} icon={run.playing === heard.id ? "stop" : "play"} onPress={() => void run.play(heard)} left={310} top={134} size={56} /> : null}
          </Soft>
          <Big color={c.ink} size={Math.min(60, 560 / Math.max(6, word.word.length))} top={128} calm={calm} wait={340}>{word.word}</Big>
          <Soft wait={420}>
            {(s.hideAfter ?? []).includes("labels") ? null : <Say color={c.ink2} top={198} size={20} width={270} cap={1.35}>{word.sub}</Say>}
            {(s.hideAfter ?? []).includes("tip") ? null : <Say color={c.on} top={512} size={28} strong cap={1.35}>{word.tip}</Say>}
          </Soft>
          {word.type === "hard_onset" ? (
            <Soft wait={900}>
              <Svg pointerEvents="none" width={f.width} height={f.y(230)} viewBox="0 0 390 230" preserveAspectRatio="none" style={{ position: "absolute", left: 0, top: f.y(262) }}>
                <Path d={EASED} fill="none" stroke={c.on} strokeWidth={3} strokeLinecap="round" />
              </Svg>
              <Say color={c.on} top={388} left={236} width={100} size={15} strong cap={1.35}>Eased</Say>
            </Soft>
          ) : null}
          <Primary title="Say it again" onPress={() => goAgain(word)} />
        </>
      ) : null}

      {menu ? (
        <LineMenu
          onClose={() => setMenu(false)}
          items={[
            { title: "Different line", icon: "swap", go: swapLine },
            { title: "Shorter", icon: "shorter", off: length <= 0, go: () => { setLength(length - 1); setMenu(false); } },
            { title: "Longer", icon: "longer", off: length >= LENGTHS.length - 1, go: () => { setLength(length + 1); setMenu(false); } },
            { title: "Stretching on purpose", icon: "hold", on: stretching, go: () => { setStretching(!stretching); setMenu(false); } },
          ]}
        />
      ) : null}
    </View>
  );
}
