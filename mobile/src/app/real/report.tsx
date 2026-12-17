// The real thing, after. What they expected stays on the bank and what happened is the
// water. It counts because they went, and nothing about how it sounded is asked.
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { View } from "react-native";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Primary } from "@/flow-ui";
import { dayKey } from "@/plan";
import { getState, update, type Report } from "@/store";
import { Btn, Field, H, Lede, LinkText, Opt, Screen, Top } from "@/ui";
import { Water } from "@/water/water";
import { addWin } from "@/wins";

type Happened = NonNullable<Report["happened"]>;
const SAYS: Record<Happened, string> = { no: "That didn’t\nhappen", some: "Some of it\nhappened", fine: "It happened.\nYou handled it", hard: "It was hard.\nYou went" };

export default function ReportBack() {
  const router = useRouter();
  const { went: from } = useLocalSearchParams<{ went?: string }>();
  // Held here because logging the report clears it from the store.
  const [real] = useState(() => getState().real);
  const [step, setStep] = useState<"happened" | "after" | "keep" | "no" | "next">(from === "no" ? "no" : "happened");
  const [happened, setHappened] = useState<Happened>("no");
  const [why, setWhy] = useState("");
  const [line, setLine] = useState("");
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const scene = useScene("word");
  if (!real) return null;

  const log = (went: Report["went"], clear = true, keep = "") => {
    const report: Report = {
      on: dayKey(),
      what: real.what,
      rungId: real.rungId,
      went,
      happened: went === "no" ? undefined : happened,
      why: why || undefined,
      predicted: real.predicted.trim() || undefined,
      sure: real.sure || undefined,
      how: real.how || undefined,
    };
    update((s) => ({
      reports: [...s.reports, report],
      kept: keep ? [...s.kept, { line: keep, on: dayKey() }] : s.kept,
      ladder: s.ladder.map((r) => (r.id === real.rungId && went !== "no" ? { ...r, tries: r.tries + 1 } : r)),
      real: clear ? null : s.real,
    }));
    if (went !== "no") addWin(`You did it: ${real.what.replace(/\.$/, "")}`, "real");
  };
  const leave = () => router.dismissTo("/today");
  const expected = real.predicted.trim().replace(/\.$/, "");

  if (step === "happened") {
    const pick = (h: Happened) => () => { setHappened(h); setStep("after"); };
    return (
      <Screen top={<Top close />}>
        <H>{expected ? `You expected “${expected}”` : "How did it go"}</H>
        <Lede style={{ marginBottom: 12 }}>What happened?</Lede>
        <Opt title="That didn’t happen" on={false} onPress={pick("no")} />
        <Opt title="Some of it did" on={false} onPress={pick("some")} />
        <Opt title="It happened, and I handled it" on={false} onPress={pick("fine")} />
        <Opt title="It was hard" on={false} onPress={pick("hard")} />
      </Screen>
    );
  }

  if (step === "after") {
    const before = expected ? `“${expected}”` : real.what.replace(/\.$/, "");
    const keep = () => { log("yes"); leave(); };
    const more = happened === "hard" ? { title: "Talk about it", onPress: () => { keep(); router.push("/talk"); } } : { title: "Write a line for next time", onPress: () => setStep("keep") };
    if (f.huge) {
      return (
        <Screen top={<Top close />} foot={<><Btn title="Keep it" onPress={keep} /><Btn kind="quiet" {...more} /></>}>
          <Lede>{before}</Lede>
          <H>{SAYS[happened].replace("\n", " ")}</H>
        </Screen>
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style={c.dark ? "light" : "dark"} />
        <Water scene={scene} palette={c.water} calm={calm} />
        <Big color={c.ink2} size={expected.length > 44 ? 28 : 36} top={92} room={166} calm={calm} wait={60}>{before}</Big>
        <Big color={c.on} size={happened === "no" || happened === "some" ? 62 : 50} top={476} room={186} calm={calm} wait={620}>{SAYS[happened]}</Big>
        <Primary title="Keep it" onPress={keep} />
        <View style={{ position: "absolute", left: 0, right: 0, top: f.y(782), alignItems: "center" }}>
          <LinkText {...more} />
        </View>
      </View>
    );
  }

  if (step === "keep") {
    return (
      <Screen top={<Top back onBack={() => setStep("after")} />} foot={<Btn title="Keep it" disabled={!line.trim()} onPress={() => { log("yes", true, line.trim()); leave(); }} />}>
        <H>A line for next time</H>
        <Lede>You’ll see it before the next one.</Lede>
        <Field accessibilityLabel="Your line" multiline autoFocus value={line} onChangeText={setLine} placeholder="She asked me to spell it. I spelled it. That was all." style={{ minHeight: 110 }} />
      </Screen>
    );
  }

  if (step === "no") {
    const because = (w: string) => () => { setWhy(w); setStep("next"); };
    return (
      <Screen top={<Top close />}>
        <H>What got in the way</H>
        <Lede style={{ marginBottom: 12 }}>It helps pick the next one.</Lede>
        <Opt title="The chance never came up" on={false} onPress={because("nochance")} />
        <Opt title="I backed out" on={false} onPress={because("backed")} />
        <Opt title="I forgot" on={false} onPress={because("forgot")} />
        <Opt title="Rather not say" on={false} onPress={because("private")} />
      </Screen>
    );
  }

  return (
    <Screen top={<Top back onBack={() => setStep("no")} />}>
      <H>{why === "backed" ? "That step was too big" : "What next"}</H>
      <Lede style={{ marginBottom: 12 }}>{why === "backed" ? "A smaller one counts the same." : "Any of these is fine."}</Lede>
      <Opt title="Something smaller" on={false} onPress={() => { log("no"); leave(); router.push("/ladder"); }} />
      <Opt title="Same thing, another day" on={false} onPress={() => { log("no", false); leave(); }} />
      <Opt title="Let it go for now" on={false} onPress={() => { log("no"); leave(); }} />
    </Screen>
  );
}
