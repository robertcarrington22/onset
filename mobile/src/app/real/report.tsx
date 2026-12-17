import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { dayKey } from "@/plan";
import { hitsBetter } from "@/report-math";
import { getState, update, type Report } from "@/store";
import { addWin } from "@/wins";
import { space } from "@/theme";
import { Block, Btn, Field, H, Lab, Lede, Opt, Said, Screen, Spoken, Top } from "@/ui";

const WHAT_HAPPENED: Record<string, string> = {
  no: "It didn't happen.",
  some: "Some of it happened.",
  fine: "It happened, and you handled it.",
  hard: "It happened, and it was hard.",
};

// A report gets no analysis, ever. It counts because they went.
export default function ReportBack() {
  const router = useRouter();
  // Held here because logging the report clears it from the store.
  const [real] = useState(() => getState().real);
  const [step, setStep] = useState<"went" | "happened" | "meant" | "keep" | "done" | "hard" | "no" | "no2">("went");
  const [went, setWent] = useState<Report["went"] | "">("");
  const [happened, setHappened] = useState<NonNullable<Report["happened"]> | "">("");
  const [meant, setMeant] = useState<NonNullable<Report["meant"]> | "">("");
  const [why, setWhy] = useState("");
  const [nextUp, setNextUp] = useState("");
  const [hardKind, setHardKind] = useState("");
  const [line, setLine] = useState("");

  if (!real) return null;

  const log = (keep: boolean, clear: boolean) => {
    const report: Report = {
      on: dayKey(),
      what: real.what,
      rungId: real.rungId,
      went: went || "no",
      happened: happened || undefined,
      meant: meant || undefined,
      why: why || undefined,
      predicted: real.predicted.trim() || undefined,
      sure: real.sure || undefined,
      how: real.how || undefined,
    };
    update((s) => ({
      reports: [...s.reports, report],
      kept: keep && line.trim() ? [...s.kept, { line: line.trim(), on: dayKey() }] : s.kept,
      ladder: s.ladder.map((r) => (r.id === real.rungId && report.went !== "no" ? { ...r, tries: r.tries + 1 } : r)),
      real: clear ? null : s.real,
    }));
    if (report.went !== "no") addWin(report.went === "yes" ? `You did it: ${real.what}` : `You started it: ${real.what}`, "real");
  };

  const leave = () => router.dismissTo("/today");

  if (step === "went") {
    return (
      <Screen
        top={<Top close step={20} />}
        foot={
          <Btn
            title="Next"
            disabled={!went}
            onPress={() => setStep(went === "no" ? "no" : "happened")}
          />
        }
      >
        <Lab>{real.where || "This week's real thing"}</Lab>
        <H>Did you go?</H>
        <Opt title="Yes" on={went === "yes"} onPress={() => setWent("yes")} />
        <Opt title="I started, then changed it" on={went === "part"} onPress={() => setWent("part")} />
        <Opt title="Not this time" on={went === "no"} onPress={() => setWent("no")} />
      </Screen>
    );
  }

  if (step === "happened") {
    return (
      <Screen
        top={<Top back onBack={() => setStep("went")} step={45} />}
        foot={<Btn title="Next" disabled={!happened} onPress={() => setStep(happened === "hard" ? "hard" : "meant")} />}
      >
        <Lab>You expected</Lab>
        <Said style={{ marginTop: 4, marginBottom: space.lg }}>{real.predicted}</Said>
        <H>What happened?</H>
        <Opt title="That didn't happen" on={happened === "no"} onPress={() => setHappened("no")} />
        <Opt title="Some of it" on={happened === "some"} onPress={() => setHappened("some")} />
        <Opt title="It happened, and I handled it" on={happened === "fine"} onPress={() => setHappened("fine")} />
        <Opt title="It happened, and it was hard" on={happened === "hard"} onPress={() => setHappened("hard")} />
      </Screen>
    );
  }

  if (step === "hard") {
    return (
      <Screen
        top={<Top />}
        foot={
          <>
            <Btn title="Talk about it" kind="secondary" onPress={() => { log(false, true); router.dismissTo("/today"); router.push("/talk"); }} />
            <Btn title="Leave it here" onPress={() => { log(false, true); leave(); }} />
          </>
        }
      >
        <View style={{ paddingTop: 10 }}>
          <H>That sounds hard</H>
          <Lede>You went, and it counts.</Lede>
        </View>
        <Opt title="I got stuck for a long time" on={hardKind === "block"} onPress={() => setHardKind("block")} />
        <Opt title="Someone was unkind" on={hardKind === "unkind"} onPress={() => setHardKind("unkind")} />
        <Opt title="Something else" on={hardKind === "else"} onPress={() => setHardKind("else")} />
        {hardKind === "unkind" ? <Spoken style={{ marginTop: space.md }}>That's on them.</Spoken> : null}
      </Screen>
    );
  }

  if (step === "meant") {
    return (
      <Screen top={<Top back onBack={() => setStep("happened")} step={70} />} foot={<Btn title="Next" disabled={!meant} onPress={() => setStep("keep")} />}>
        <H>Did you say what you meant to say?</H>
        <Lede>I can't see this part. Only you know.</Lede>
        <Opt title="The words I meant" on={meant === "yes"} onPress={() => setMeant("yes")} />
        <Opt title="I changed a word" on={meant === "swap"} onPress={() => setMeant("swap")} />
        <Opt title="Someone else said it for me" on={meant === "other"} onPress={() => setMeant("other")} />
      </Screen>
    );
  }

  if (step === "keep") {
    return (
      <Screen
        top={<Top back onBack={() => setStep("meant")} step={90} />}
        foot={
          <>
            <Btn title="Keep it" disabled={!line.trim()} onPress={() => { log(true, true); setStep("done"); }} />
            <Btn title="Nothing today" kind="quiet" onPress={() => { log(false, true); setStep("done"); }} />
          </>
        }
      >
        <H>Anything worth keeping?</H>
        <Lede>One line, for a day when you need it.</Lede>
        <Field accessibilityLabel="One line to keep" multiline value={line} onChangeText={setLine} placeholder="She asked me to spell it. I spelled it. That was all." style={{ minHeight: 88 }} />
      </Screen>
    );
  }

  if (step === "done") {
    const { better, predicted } = hitsBetter(getState().reports);
    return (
      <Screen
        top={<Top step={100} />}
        foot={
          <>
            <Btn
              title="Same thing, different place"
              kind="secondary"
              onPress={() => router.replace({ pathname: "/real/set", params: real.rungId ? { rung: real.rungId } : {} })}
            />
            <Btn title="Pick another situation" kind="secondary" onPress={() => router.dismissTo("/ladder")} />
            <Btn title="Decide at check-in" onPress={leave} />
          </>
        }
      >
        <View style={{ paddingTop: 8 }}>
          <H>Logged</H>
          <Block>
            <Lab>You expected</Lab>
            <Said style={{ marginTop: 2 }}>{real.predicted}</Said>
            <Lab style={{ marginTop: 10 }}>What happened</Lab>
            <Said style={{ marginTop: 2 }}>{WHAT_HAPPENED[happened] ?? WHAT_HAPPENED.no}</Said>
          </Block>
          <Lede>
            {better} of the {predicted} you've predicted went better than you expected.
          </Lede>
          <Lede>What next?</Lede>
        </View>
      </Screen>
    );
  }

  if (step === "no") {
    return (
      <Screen top={<Top back onBack={() => setStep("went")} step={50} />} foot={<Btn title="Next" disabled={!why} onPress={() => setStep("no2")} />}>
        <H>What got in the way?</H>
        <Lede>This is useful to know. It goes in the plan, not on a record.</Lede>
        <Opt title="The chance never came up" on={why === "nochance"} onPress={() => setWhy("nochance")} />
        <Opt title="I backed out" on={why === "backed"} onPress={() => setWhy("backed")} />
        <Opt title="I forgot" on={why === "forgot"} onPress={() => setWhy("forgot")} />
        <Opt title="Rather not say" on={why === "private"} onPress={() => setWhy("private")} />
      </Screen>
    );
  }

  return (
    <Screen
      top={<Top back onBack={() => setStep("no")} step={80} />}
      foot={
        <Btn
          title="Done"
          disabled={!nextUp}
          onPress={() => {
            log(false, nextUp !== "again");
            if (nextUp === "small" && real.rungId) router.dismissTo("/ladder");
            else leave();
          }}
        />
      }
    >
      <H>{why === "backed" ? "Backing out tells me the step was the wrong size." : "Okay. What now?"}</H>
      <Opt title="Make it smaller" sub="Pick an easier one" on={nextUp === "small"} onPress={() => setNextUp("small")} />
      <Opt title="Same thing, another day" on={nextUp === "again"} onPress={() => setNextUp("again")} />
      <Opt title="Drop it for now" on={nextUp === "drop"} onPress={() => setNextUp("drop")} />
    </Screen>
  );
}
