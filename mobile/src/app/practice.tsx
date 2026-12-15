import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, Text, View } from "react-native";
import type { Analysis, Coach } from "@/engine/analysis";
import { snapshot } from "@/engine/analysis";
import { coach } from "@/engine/api";
import { usePractice, type Result } from "@/engine/practice";
import { ERROR_LABEL, EVENT_LABEL, TRY_THIS } from "@/labels";
import { clampLength, DEFAULT_LENGTH, LENGTHS } from "@/lines";
import { hotSounds, todaysLines, withMine } from "@/plan";
import { markSaid, topUp } from "@/made-lines";
import { planFor } from "@/engine/analysis";
import { countSession } from "@/reminders";
import { Goal, Hero, HeroRow, Mark } from "@/charts";
import { closest, fresh, topEach, type Milestone } from "@/milestones";
import { getState, update, useStore } from "@/store";
import { shows } from "@/tracking";
import { space, text, useTokens } from "@/theme";
import { Block, Btn, Chip, Chips, Dots, H, H2, Lab, Lede, LinkText, Muted, Opt, Orbit, Said, Screen, Spoken, Stepper, Top } from "@/ui";

// Their words with each finding marked in place. Colour never carries it alone:
// the chips below name every finding.
function Marked({ analysis }: { analysis: Analysis }) {
  const t = useTokens();
  const marked = new Set<number>();
  for (const e of analysis.events) marked.add(e.index);
  for (const e of analysis.targets?.errors ?? []) if (e.index !== null) marked.add(e.index);
  return (
    <Text selectable style={[text.body, { color: t.ink }]}>
      {analysis.wordInfo.map((w, i) => (
        <Text key={w.index}>
          {i > 0 ? " " : ""}
          <Text style={marked.has(w.index) ? { textDecorationLine: "underline", textDecorationColor: t.warm, color: t.warm } : undefined}>{w.raw}</Text>
        </Text>
      ))}
    </Text>
  );
}

function Findings({ analysis }: { analysis: Analysis }) {
  const counts: Record<string, number> = {};
  // A block the camera was sure of is just a block. Without the camera, a silence
  // could be a pause to think, so it stays probable.
  for (const e of analysis.events) {
    const label = e.type === "block" && e.sure ? "block" : e.type === "word_repetition" && e.phrase ? "phrase repetition" : EVENT_LABEL[e.type];
    counts[label] = (counts[label] ?? 0) + 1;
  }
  for (const e of analysis.targets?.errors ?? []) {
    const label = ERROR_LABEL[e.type] ?? e.type;
    counts[label] = (counts[label] ?? 0) + 1;
  }
  const gentle = analysis.targets?.onsets.gentle ?? 0;
  return (
    <Chips>
      {Object.entries(counts).map(([label, n]) => (
        <Chip key={label} tone="target" title={n > 1 ? `${n} ${label}s` : label} />
      ))}
      {gentle > 0 ? <Chip on title={gentle > 1 ? `${gentle} gentle onsets` : "gentle onset"} /> : null}
    </Chips>
  );
}

const firstFinding = (a: Analysis) => a.targets?.errors[0]?.type ?? a.events[0]?.type ?? null;

const findings = (r: Result) => (r.analysis ? r.analysis.events.length + (r.analysis.targets?.errors.length ?? 0) : -1);

export default function Practice() {
  const router = useRouter();
  const t = useTokens();
  const params = useLocalSearchParams<{ free?: string; mine?: string; say?: string }>();
  // Their own words: every saved line, or the one line from "Something coming up?".
  const own = params.mine === "1" || Boolean(params.say);
  const s = useStore((x) => x);
  const [lines, setLines] = useState(() => {
    const st = getState();
    if (params.say) return [params.say];
    if (params.mine === "1" && st.myLines?.length) return st.myLines.slice(0, 16).map((l) => l.text);
    return withMine(st, todaysLines(st));
  });
  const length = s.lineLength ?? DEFAULT_LENGTH;
  // The plan's technique, offered while practicing the plan's sounds.
  const plan = planFor(s.profile, s.hardSounds ?? []);
  const tip = plan && (s.focus ?? []).some((x) => plan.sounds.includes(x)) ? plan : null;
  const run = usePractice();

  const [index, setIndex] = useState(0);
  const [free, setFree] = useState(params.free === "1");
  const [stretching, setStretching] = useState(false);
  const [stage, setStage] = useState<"run" | "read" | "one" | "close">("run");
  const [said, setSaid] = useState("");
  const [self, setSelf] = useState("");
  const [note, setNote] = useState<Coach | null>(null);
  const [noteFailed, setNoteFailed] = useState(false);
  const [swapAnswer, setSwapAnswer] = useState("");
  const asked = useRef(false);
  const patched = useRef(false);
  const session = useRef(Date.now().toString(36));
  const [won, setWon] = useState<Milestone[]>([]);

  const line = free ? null : lines[index] ?? null;
  const lastLine = index >= lines.length - 1;
  const step = free ? undefined : ((index + 1) / lines.length) * 80;
  const quit = () => router.back();
  const top = <Top close step={step} onBack={quit} />;

  // A new length swaps this line and the ones after it. Lines already said stay
  // said, and none of them comes back this session.
  const setLength = (n: number) => {
    const next = clampLength(n);
    update({ lineLength: next });
    void topUp(next);
    const said = lines.slice(0, index);
    // Their own lines still to come stay; they aren't fitted to a length.
    const mine = new Set((getState().myLines ?? []).map((l) => l.text));
    const ahead = lines.slice(index).filter((l) => mine.has(l));
    setLines([...said, ...todaysLines(getState(), lines.length - index - ahead.length, next, said), ...ahead]);
  };

  // One line swapped for another of the same length, before it's said.
  const mineHere = Boolean(line && (s.myLines ?? []).some((l) => l.text === line));
  // Lines passed over stay out, so tapping again walks forward instead of
  // flipping between two. Once every line has been passed over, it starts again.
  const passed = useRef<string[]>([]);
  const swapLine = () => {
    if (!line) return;
    passed.current = [...passed.current, line];
    let [fresh] = todaysLines(getState(), 1, length, [...lines, ...passed.current]);
    if (!fresh) {
      passed.current = [line];
      [fresh] = todaysLines(getState(), 1, length, [...lines, line]);
    }
    if (fresh) setLines(lines.map((l, i) => (i === index ? fresh : l)));
  };

  // Written lines that arrive after the session opened replace the bank lines
  // still ahead. The line on screen never changes under them.
  const at = useRef(index);
  at.current = index;
  useEffect(() => {
    if (own || params.free === "1" || !getState().focus?.length) return;
    let live = true;
    void topUp().then(() => {
      if (!live) return;
      setLines((cur) => {
        const kept = cur.slice(0, at.current + 1);
        const mine = new Set((getState().myLines ?? []).map((l) => l.text));
        const ahead = cur.slice(at.current + 1);
        const ownAhead = ahead.filter((l) => mine.has(l));
        const fresh = todaysLines(getState(), ahead.length - ownAhead.length, getState().lineLength ?? DEFAULT_LENGTH, kept);
        return fresh.length === ahead.length - ownAhead.length ? [...kept, ...fresh, ...ownAhead] : cur;
      });
    });
    return () => {
      live = false;
    };
  }, []);

  const nextLine = () => {
    if (line && !free) markSaid(line);
    setSwapAnswer("");
    if (free || lastLine) return wrapUp();
    setIndex(index + 1);
    run.again();
  };

  // Their read comes first. The note is written meanwhile, from the turn with the
  // most in it, so it's ready when they get there. One call per session.
  const wrapUp = () => {
    const pool = [...run.results].filter((r) => r.analysis).sort((a, b) => findings(b) - findings(a));
    if (!run.results.length) return finish();
    setStage("read");
    if (asked.current || !pool[0]?.analysis) return;
    asked.current = true;
    const best = pool[0];
    coach({ analysis: best.analysis!, snapshot: snapshot(getState().profile), transcript: best.text })
      .then((c) => {
        setNote(c);
        update({ tomorrowLines: c.drill.lines.slice(0, 4) });
      })
      .catch(() => setNoteFailed(true));
  };

  // The session counts once, here, so the milestones it reaches can show on the
  // last screen. New ones are marked seen so each shows a single time.
  const count = () => {
    if (patched.current) return;
    patched.current = true;
    countSession();
    const now = fresh(getState());
    setWon(now);
    if (now.length) update((x) => ({ milestonesSeen: [...(x.milestonesSeen ?? []), ...now.map((m) => m.id)] }));
  };

  const toClose = () => {
    count();
    setStage("close");
  };

  const finish = () => {
    count();
    router.back();
  };

  // Four more lines of the same length, after the last one. Never asked for, only offered.
  const fourMore = () => {
    const said = lines.slice(0, index + 1);
    setLines([...lines, ...todaysLines(getState(), 4, length, said)]);
    setSwapAnswer("");
    setIndex(index + 1);
    run.again();
  };

  if (stage === "read") {
    return (
      <Screen
        top={<Top step={84} />}
        foot={<Btn title="That's my read" disabled={!said || !self} onPress={() => (self === "no" ? toClose() : setStage("one"))} />}
      >
        <H>How was that, to you?</H>
        <Lede>Your read comes first.</Lede>
        <Text style={[text.strong, { color: t.ink, marginTop: space.lg }]}>Did you say what you meant to say?</Text>
        <Opt title="Yes" on={said === "yes"} onPress={() => setSaid("yes")} />
        <Opt title="Mostly" on={said === "most"} onPress={() => setSaid("most")} />
        <Opt title="I changed or skipped a word" on={said === "swap"} onPress={() => setSaid("swap")} />
        <Text style={[text.strong, { color: t.ink, marginTop: space.lg }]}>Did it still sound like you?</Text>
        <Chips>
          <Chip title="Yes" on={self === "yes"} onPress={() => setSelf("yes")} />
          <Chip title="Partly" on={self === "part"} onPress={() => setSelf("part")} />
          <Chip title="Not really" on={self === "no"} onPress={() => setSelf("no")} />
        </Chips>
      </Screen>
    );
  }

  if (stage === "one") {
    const hot = hotSounds(s);
    return (
      <Screen top={<Top step={92} />} foot={<Btn title="Finish" onPress={toClose} />}>
        <H>One thing.</H>
        {note ? (
          <>
            <Spoken style={{ marginTop: 12 }}>{note.noticed}</Spoken>
            {note.pattern ? <Lede>{note.pattern}</Lede> : null}
          </>
        ) : noteFailed ? (
          <Lede>I couldn't write a note this time. That's the software. Your practice still counts.</Lede>
        ) : (
          <Dots label="Writing your note" />
        )}
        {hot.length ? <Lede>Tomorrow's lines stay on {hot.join(" and ")} at the start of a sentence.</Lede> : null}
      </Screen>
    );
  }

  if (stage === "close") {
    const gentle = run.results.reduce(
      (n, r) => ({ gentle: n.gentle + (r.analysis?.targets?.onsets?.gentle ?? 0), checked: n.checked + (r.analysis?.targets?.onsets?.checked ?? 0) }),
      { gentle: 0, checked: 0 },
    );
    const onPurpose = run.results.filter((r) => r.stretching).length;
    const next = closest(s);
    return (
      <Screen top={<Top step={100} />} foot={<Btn title="Done" onPress={finish} />}>
        <View style={{ paddingTop: 18 }}>
          <H>{self === "no" ? "Sounds like that one was hard." : "That's it for today."}</H>
          <Lede>{self === "no" ? "You don't need my notes on top of it. You still did the practice, so it counts." : "More later beats more now."}</Lede>
          <Block>
            <Lab>This session</Lab>
            <HeroRow>
              <Hero big={String(run.results.length)} label={run.results.length === 1 ? "time out loud" : "times out loud"} />
              {gentle.checked ? <Hero big={`${gentle.gentle} of ${gentle.checked}`} label="gentle starts" /> : null}
              {onPurpose ? <Hero big={String(onPurpose)} label="on purpose" /> : null}
            </HeroRow>
          </Block>
          {won.length ? (
            <Block tone="accent">
              <Lab color={t.accent}>{won.length === 1 ? "Milestone" : "Milestones"}</Lab>
              {topEach(won).slice(0, 3).map((m) => (
                <Mark key={m.id} title={m.title} fresh />
              ))}
              {won.length > 3 ? <Muted style={{ marginTop: 8 }}>All of them are on your Progress tab.</Muted> : null}
            </Block>
          ) : next ? (
            <Block>
              <Lab>Next up</Lab>
              <Goal title={next.title} value={next.value} step={next.step} from={next.from} />
            </Block>
          ) : null}
          {s.real ? (
            <Block tone="warm">
              <Lab color={t.warm}>Still to come</Lab>
              <H2 style={{ marginTop: 6 }}>{s.real.what}</H2>
              {s.real.when.trim() ? <Muted style={{ marginTop: 2 }}>After I {s.real.when.trim()}</Muted> : null}
            </Block>
          ) : null}
        </View>
      </Screen>
    );
  }

  const lineOnScreen = line ? <Spoken style={{ marginTop: 10 }}>{line}</Spoken> : <Spoken style={{ marginTop: 10 }}>Say anything, for as long as you like.</Spoken>;
  const label = <Lab>{free ? "Practice" : `Line ${index + 1} of ${lines.length}`}</Lab>;

  if (run.phase === "listening") {
    return (
      <Screen
        top={top}
        foot={
          <>
            <Text accessibilityLiveRegion="polite" style={[text.body, { color: t.ink2, textAlign: "center" }]}>Tap Done when you're done.</Text>
            <Btn title="Done" onPress={() => run.done(line, stretching)} />
            <Btn title="Let this one go" kind="quiet" onPress={run.letGo} />
          </>
        }
      >
        {label}
        {lineOnScreen}
        {run.watching ? <Muted style={{ marginTop: 10 }}>Camera on. Keep your face in view.</Muted> : null}
        <Orbit />
      </Screen>
    );
  }

  if (run.phase === "thinking") {
    return (
      <Screen top={top}>
        {label}
        {lineOnScreen}
        <Dots label="Listening back" />
      </Screen>
    );
  }

  if (run.phase === "nomic") {
    return (
      <Screen
        top={top}
        foot={
          <>
            <Btn title="No-voice session" onPress={() => router.replace("/quiet")} />
            <Btn title="How to turn it on" kind="secondary" onPress={() => Linking.openSettings()} />
          </>
        }
      >
        <Block tone="sys">
          <Lab color={t.sys}>Microphone</Lab>
          <Text style={[text.body, { color: t.ink, marginTop: 4 }]}>The microphone is off for Onset.</Text>
        </Block>
        <View style={{ marginTop: space.lg }}>
          <H>You can still practice today.</H>
          <Lede>Turn it on in your phone's settings, under Onset. Or do a no-voice session. It counts the same.</Lede>
        </View>
      </Screen>
    );
  }

  if (run.phase === "nowords") {
    return (
      <Screen
        top={top}
        foot={
          <>
            <Btn title="Keep going" onPress={nextLine} />
            <Btn title="Try that part again" kind="secondary" onPress={run.again} />
          </>
        }
      >
        <View style={{ paddingTop: 14 }}>
          <H>I couldn't turn that one into words.</H>
          <Lede>That's a limit of the software, not anything about how you spoke. You still did the practice, so it counts.</Lede>
        </View>
      </Screen>
    );
  }

  if (run.phase === "offline") {
    return (
      <Screen
        top={top}
        foot={
          <>
            <Btn title="Try again" onPress={run.again} />
            <Btn title="No-voice session" kind="secondary" onPress={() => router.replace("/quiet")} />
          </>
        }
      >
        <Block tone="sys">
          <Lab color={t.sys}>No connection</Lab>
          <Text style={[text.body, { color: t.ink, marginTop: 4 }]}>I can't reach the service right now.</Text>
          {run.problem ? <Text selectable style={[text.small, { color: t.muted, marginTop: 6 }]}>{run.problem}</Text> : null}
        </Block>
        <View style={{ marginTop: space.lg }}>
          <H>Your practice still counts.</H>
          <Lede>That recording wasn't kept, so that line is gone. You can say it again when you're back online.</Lede>
        </View>
      </Screen>
    );
  }

  if (run.phase === "heard" && run.result) {
    const { analysis, swaps } = run.result;
    const finding = analysis ? firstFinding(analysis) : null;
    const swap = swaps[0];
    const hidden = (s.hideAfter ?? []).length;
    return (
      <Screen
        top={top}
        foot={
          <>
            <Btn title="Try it again" kind="secondary" onPress={run.again} />
            <Btn title={free || lastLine ? "Finish" : "Next line"} onPress={nextLine} />
            {free ? null : lastLine ? <Btn title="Four more lines" kind="quiet" onPress={fourMore} /> : <Btn title="That's enough" kind="quiet" onPress={wrapUp} />}
          </>
        }
      >
        <Lab>What I heard</Lab>
        {analysis?.targets?.say && shows(s, "say") ? <Spoken style={{ marginTop: 10 }}>{analysis.targets.say}</Spoken> : null}
        <Block>
          {analysis && shows(s, "marked") ? <Marked analysis={analysis} /> : <Text selectable style={[text.body, { color: t.ink }]}>{run.result.text}</Text>}
        </Block>
        {!analysis ? <Muted style={{ marginTop: 8 }}>Off the record. Nothing was measured.</Muted> : shows(s, "labels") ? <Findings analysis={analysis} /> : null}
        {analysis?.faceCheck && typeof analysis.faceCheck.seen === "number" && analysis.faceCheck.seen < 0.6 ? (
          <Muted style={{ marginTop: 8 }}>
            {analysis.faceCheck.seen === 0
              ? "The camera couldn't see your face on that one, so only the mic was listening. Prop the phone up facing you."
              : "The camera lost your face for part of that one, so it may not have caught everything. Prop the phone up facing you."}
          </Muted>
        ) : null}
        {finding && shows(s, "tip") ? (
          <Block tone="accent">
            <Lab color={t.accent}>Try this</Lab>
            <Text style={[text.body, { color: t.ink, marginTop: 4 }]}>{TRY_THIS[finding]}</Text>
          </Block>
        ) : null}
        {analysis && hidden >= 4 && !shows(s, "say") && !shows(s, "marked") && !shows(s, "labels") && !shows(s, "tip") ? <Muted style={{ marginTop: 8 }}>Feedback is off in Settings. Your lines still count.</Muted> : null}
        {swap ? (
          <Block>
            <Said>I may have misheard.</Said>
            <Text style={[text.small, { color: t.ink2, marginTop: 4 }]}>
              The line said "{swap.planned}" and I got "{swap.said}". Did you change it?
            </Text>
            <Chips>
              <Chip title="I changed it" on={swapAnswer === "yes"} onPress={() => setSwapAnswer("yes")} />
              <Chip title="You misheard" on={swapAnswer === "no"} onPress={() => setSwapAnswer("no")} />
            </Chips>
          </Block>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen
      top={top}
      foot={
        <>
          <Btn title="Talk" onPress={run.start} />
          {free ? null : <Btn title="Say anything instead" kind="quiet" onPress={() => setFree(true)} />}
        </>
      }
    >
      {label}
      {lineOnScreen}
      {free || own || mineHere ? null : <LinkText title="Different line" onPress={swapLine} />}
      <Muted style={{ marginTop: 10 }}>{tip ? `If you want, try ${tip.name}. ${tip.how}` : "Use your targets if you want to."}</Muted>
      {s.faceOn && !s.offRecord && !run.results.length ? <Muted style={{ marginTop: 4 }}>Prop the phone up so the camera can see your face.</Muted> : null}
      <Chips>
        <Chip title="I'm stretching on purpose" on={stretching} onPress={() => setStretching(!stretching)} />
      </Chips>
      {free || own ? null : <Stepper label="Line length" names={LENGTHS.map((l) => l.name)} value={length} less="Shorter" more="Longer" onChange={setLength} />}
      {run.results.length ? <LinkText title="That's enough" onPress={wrapUp} /> : null}
    </Screen>
  );
}
