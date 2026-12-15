import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { Bars, Columns, Goal, Hero, HeroRow, LineChart, Mark, PlanDots, Share } from "@/charts";
import { snapshot } from "@/engine/analysis";
import { ERROR_LABEL } from "@/labels";
import { best, earned, nextUp } from "@/milestones";
import { dayKey, daysThisWeek, weekStart } from "@/plan";
import { meantIt } from "@/reads";
import { hitsBetter, tried } from "@/report-math";
import { update, useStore, type CardKey, type State } from "@/store";
import { space, text, useTokens } from "@/theme";
import { CARDS, gentleDays, linesSaid, shortDate, targetsThisWeek, tinyDate } from "@/tracking";
import { Block, Btn, GearButton, H, H2, Lab, Lede, LinkText, Muted, Said, Screen, Sheet, Toggle, Top } from "@/ui";

// The Progress tab is a stack of cards the person picks. What they did comes
// first, then how starts are landing, then how it has felt (UX-SPEC, Progress
// order). Nothing here can show a missed day, and stutter counts never appear.

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Block>
      <Lab>{title}</Lab>
      {children}
    </Block>
  );
}

const Empty = ({ children }: { children: string }) => <Muted style={{ marginTop: 6 }}>{children}</Muted>;

function Week({ s }: { s: State }) {
  const n = daysThisWeek(s);
  const line = n === 0 ? "A new week." : n >= s.days ? `${n} days. Your plan is ${s.days}.` : `${n} of your ${s.days} days.`;
  return (
    <Card title="This week">
      <H2 style={{ marginTop: 6 }}>{line}</H2>
      <PlanDots done={n} plan={s.days} summary={line} />
      <Muted style={{ marginTop: 8 }}>Any days count. The week starts fresh on Monday.</Muted>
    </Card>
  );
}

function Milestones({ s }: { s: State }) {
  const [all, setAll] = useState(false);
  const got = earned(s);
  const next = nextUp(s).sort((a, b) => b.share - a.share);
  const shown = all ? [...got].reverse() : best(s).slice(0, 3);
  return (
    <Card title="Milestones">
      {got.length ? <H2 style={{ marginTop: 6 }}>{got.length === 1 ? "1 reached." : `${got.length} reached.`}</H2> : <Muted style={{ marginTop: 6 }}>The first ones come within a session or two.</Muted>}
      {next.slice(0, all ? next.length : 3).map((g) => (
        <Goal key={g.key} title={g.title} value={g.value} step={g.step} from={g.from} />
      ))}
      {shown.map((m) => (
        <Mark key={m.id} title={m.title} />
      ))}
      {got.length > 3 || next.length > 3 ? <LinkText title={all ? "Show less" : "Show all"} onPress={() => setAll(!all)} /> : null}
    </Card>
  );
}

function Targets({ s }: { s: State }) {
  const week = targetsThisWeek(s.log ?? []);
  const days = gentleDays(s.log ?? []);
  if (!days.length) return <Card title="Your targets"><Empty>Fills in after a Practice turn on the record.</Empty></Card>;
  const errorsThisWeek = Object.entries(
    (s.log ?? [])
      .filter((d) => d.day >= dayKey(weekStart()))
      .reduce<Record<string, number>>((all, d) => {
        for (const [k, n] of Object.entries(d.errors)) all[k] = (all[k] ?? 0) + n;
        return all;
      }, {}),
  ).sort((a, b) => b[1] - a[1]);
  return (
    <Card title="Your targets">
      {week.checked ? (
        <HeroRow>
          <Hero big={`${week.gentle} of ${week.checked}`} label="starts were gentle this week" />
        </HeroRow>
      ) : (
        <Empty>No starts checked yet this week.</Empty>
      )}
      <Text style={[text.small, { marginTop: space.md }]}>Gentle starts by day</Text>
      <Columns
        max={100}
        data={days.map((d) => ({ key: d.day, label: tinyDate(d.day), value: Math.round(d.share * 100), shown: `${d.gentle}/${d.checked}` }))}
        summary={`Gentle starts by day: ${days.map((d) => `${shortDate(d.day)}, ${d.gentle} of ${d.checked}`).join("; ")}.`}
      />
      {errorsThisWeek.length ? (
        <>
          <Text style={[text.small, { marginTop: space.lg }]}>What showed up this week</Text>
          <Bars
            rows={errorsThisWeek.slice(0, 4).map(([k, n]) => ({ label: ERROR_LABEL[k] ?? k, value: n, shown: n === 1 ? "once" : `${n} times` }))}
            summary={`This week: ${errorsThisWeek.map(([k, n]) => `${ERROR_LABEL[k] ?? k} ${n}`).join(", ")}.`}
          />
        </>
      ) : null}
    </Card>
  );
}

// Days practiced, added up week by week. It only climbs.
function climb(s: State) {
  const days = [...new Set(s.sessions)].sort();
  if (!days.length) return [];
  const out: { label: string; value: number }[] = [];
  const start = weekStart(new Date(`${days[0]}T12:00:00`));
  const now = weekStart();
  for (const w = new Date(start); w <= now; w.setDate(w.getDate() + 7)) {
    const end = new Date(w);
    end.setDate(w.getDate() + 6);
    const until = dayKey(end);
    out.push({ label: `Week of ${shortDate(dayKey(w))}`, value: days.filter((d) => d <= until).length });
  }
  return out.slice(-12);
}

function Done({ s }: { s: State }) {
  const days = new Set(s.sessions).size;
  const lines = Math.max(s.totals?.lines ?? 0, linesSaid(s.log ?? []));
  const points = climb(s);
  return (
    <Card title="What you've done">
      <HeroRow>
        <Hero big={String(days)} label={days === 1 ? "day practiced" : "days practiced"} />
        {lines ? <Hero big={String(lines)} label={lines === 1 ? "line out loud" : "lines out loud"} /> : null}
        {s.comebacks ? <Hero big={String(s.comebacks)} label={s.comebacks === 1 ? "comeback" : "comebacks"} /> : null}
      </HeroRow>
      {points.length > 1 ? (
        <LineChart
          climb
          points={points}
          min={0}
          max={Math.max(7, points[points.length - 1].value)}
          summary={`Days practiced, added up: ${points.map((p) => `${p.label}, ${p.value}`).join("; ")}.`}
        />
      ) : null}
    </Card>
  );
}

function Real({ s }: { s: State }) {
  const n = tried(s.reports);
  const { better, predicted } = hitsBetter(s.reports);
  if (!n && !predicted) return <Card title="Real things"><Empty>Fills in when you try one of your situations out in the world.</Empty></Card>;
  return (
    <Card title="Real things">
      <HeroRow>
        <Hero big={String(n)} label={n === 1 ? "real thing tried" : "real things tried"} />
        {predicted ? <Hero big={`${better} of ${predicted}`} label="went better than you predicted" /> : null}
      </HeroRow>
      {predicted ? <Share part={better} whole={predicted} summary={`${better} of ${predicted} went better than you predicted.`} /> : null}
    </Card>
  );
}

function SaidIt({ s }: { s: State }) {
  const { asked, meant, waiting } = meantIt(s);
  if (!asked && !waiting.length) return <Card title="Saying what you meant"><Empty>Fills in from your own answers at the end of a session.</Empty></Card>;
  return (
    <Card title="Saying what you meant">
      {asked ? (
        <HeroRow>
          <Hero big={`${meant} of ${asked}`} label="times you said exactly what you meant, last four weeks" />
        </HeroRow>
      ) : null}
      {waiting.length ? <Muted style={{ marginTop: 8 }}>Coming back in your sessions, with the word in: {waiting.slice(-4).map((c) => c.word).join(", ")}.</Muted> : null}
    </Card>
  );
}

function HeldBack({ s }: { s: State }) {
  const weeks = s.checkIns;
  if (weeks.length < 2) return <Card title="How much you held back"><Empty>Fills in after two weekly check-ins.</Empty></Card>;
  const points = weeks.slice(-12).map((c) => ({ label: `Week of ${shortDate(c.on.slice(0, 10))}`, value: c.heldBack }));
  return (
    <Card title="How much you held back">
      <Muted style={{ marginTop: 4 }}>Your own number, 0 to 9. It moves around, and that's normal.</Muted>
      <LineChart points={points} min={0} max={9} ends={["0", "9"]} summary={`How much you held back, 0 to 9: ${points.map((p) => `${p.label}, ${p.value}`).join("; ")}.`} />
    </Card>
  );
}

function Sounds({ s }: { s: State }) {
  const router = useRouter();
  const hot = snapshot(s.profile).hotSounds.slice(0, 4);
  return (
    <Card title="Sounds to aim at">
      {hot.length ? (
        <Bars
          rows={hot.map((h) => ({ label: `"${h.key}" at the start`, value: h.rate, shown: `${h.exposures} tries` }))}
          summary={`Starts that come up most: ${hot.map((h) => h.key).join(", ")}.`}
        />
      ) : (
        <Empty>Fills in after a few Practice turns.</Empty>
      )}
      <LinkText title="How it tends to go for you" onPress={() => router.push("/pattern")} />
    </Card>
  );
}

function Kept({ s }: { s: State }) {
  if (!s.kept.length) return <Card title="Things that turned out different"><Empty>Lines you keep after a real thing go here.</Empty></Card>;
  return (
    <Card title="Things that turned out different">
      {s.kept.slice(-5).reverse().map((k, i) => (
        <View key={i} style={{ marginTop: 8 }}>
          <Said>{k.line}</Said>
          <Muted>{k.on}</Muted>
        </View>
      ))}
    </Card>
  );
}

const SHOW: Record<CardKey, (p: { s: State }) => ReactNode> = {
  week: Week,
  milestones: Milestones,
  targets: Targets,
  done: Done,
  real: Real,
  said: SaidIt,
  heldBack: HeldBack,
  sounds: Sounds,
  kept: Kept,
};

export default function Progress() {
  const router = useRouter();
  const t = useTokens();
  const s = useStore((x) => x);
  const [editing, setEditing] = useState(false);
  const chosen = s.cards ?? ["week", "milestones", "targets", "done", "real", "said", "heldBack"];
  const shown = CARDS.filter((c) => chosen.includes(c.key));
  const top = <Top right={<GearButton onPress={() => router.push("/settings")} />} />;

  const toggle = (key: CardKey, on: boolean) => update({ cards: on ? [...chosen, key] : chosen.filter((k) => k !== key) });

  return (
    <Screen top={top}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <H>Your practice.</H>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose what shows here" onPress={() => setEditing(true)} hitSlop={8} style={{ minHeight: 44, justifyContent: "center", paddingLeft: 12 }}>
          <Text style={[text.button, { color: t.accent }]}>Edit</Text>
        </Pressable>
      </View>
      {!s.sessions.length && !s.reports.length ? <Lede>This fills up with what you practice and try out in the world, not with scores.</Lede> : null}

      {shown.map((c) => {
        const Show = SHOW[c.key];
        return <Show key={c.key} s={s} />;
      })}
      {!shown.length ? (
        <Block>
          <Text style={[text.body, { color: t.ink }]}>Nothing is showing.</Text>
          <Btn title="Choose what shows" kind="secondary" style={{ marginTop: space.md }} onPress={() => setEditing(true)} />
        </Block>
      ) : null}
      {s.goal ? <Muted style={{ marginTop: space.lg }}>What you're working toward: {s.goal}</Muted> : null}

      <Sheet visible={editing} onClose={() => setEditing(false)}>
        <H2>Show on this page</H2>
        {CARDS.map((c) => (
          <Toggle key={c.key} title={c.title} sub={c.sub} on={chosen.includes(c.key)} onChange={(on) => toggle(c.key, on)} />
        ))}
        <Btn title="Done" style={{ marginTop: space.lg }} onPress={() => setEditing(false)} />
      </Sheet>
    </Screen>
  );
}
