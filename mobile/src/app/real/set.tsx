import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { dayKey } from "@/plan";
import { update, useStore } from "@/store";
import { space, text, useTokens } from "@/theme";
import { Words } from "@/type-size";
import { Block, Btn, Chip, Chips, Field, H, Lede, Muted, Opt, Said, Screen, Top } from "@/ui";

const PREDICTIONS = [
  "They'll ask me to repeat it",
  "They'll finish it for me",
  "They'll look impatient",
  "They'll laugh or stare",
  "The line behind me will get annoyed",
];

export default function SetReal() {
  const router = useRouter();
  const t = useTokens();
  const { rung: rungId, what: start = "" } = useLocalSearchParams<{ rung?: string; what?: string }>();
  const word = useStore((s) => (s.word === "stammer" ? "stammer" : "stutter"));
  const rung = useStore((s) => s.ladder.find((r) => r.id === rungId));

  const [step, setStep] = useState(1);
  const [what, setWhat] = useState(start);
  const [where, setWhere] = useState("");
  const [when, setWhen] = useState("");
  const [picked, setPicked] = useState("");
  const [own, setOwn] = useState("");
  const [sure, setSure] = useState("");
  const [how, setHow] = useState("");

  const predicted = own.trim() || picked;
  const back = () => (step > 1 ? setStep(step - 1) : router.back());

  const save = () => {
    update({
      real: {
        rungId: rungId ?? null,
        what: what.trim(),
        where: where.trim(),
        when: when.trim(),
        predicted,
        sure,
        how,
        setOn: dayKey(),
      },
    });
  };

  if (step === 1) {
    return (
      <Screen top={<Top back onBack={back} step={25} />} foot={<Btn title="Next" disabled={!what.trim() || !when.trim()} onPress={() => setStep(2)} />}>
        <H>{rung ? rung.title.replace(/\.$/, "") : "What’s the real thing"}</H>
        <Lede>Small and specific beats big and vague.</Lede>
        <Field label="What I'll do" multiline value={what} onChangeText={setWhat} placeholder="When they ask for a name, say my real one." style={{ minHeight: 72 }} />
        <Field label="Where" value={where} onChangeText={setWhere} placeholder="The coffee counter near work" />
        <Field label="After I" value={when} onChangeText={setWhen} placeholder="get off the train on Thursday" autoCapitalize="none" />
      </Screen>
    );
  }

  if (step === 2) {
    return (
      <Screen top={<Top back onBack={back} step={50} />} foot={<Btn title="Next" disabled={!predicted || !sure} onPress={() => setStep(3)} />}>
        <H>What will they do</H>
        <Lede>Not how you'll feel. Something you could check afterward.</Lede>
        {PREDICTIONS.map((p) => (
          <Opt key={p} title={p} on={!own.trim() && picked === p} onPress={() => { setOwn(""); setPicked(p); }} />
        ))}
        <Field label="Or in your words" value={own} onChangeText={setOwn} />
        <Words style={[text.strong, { color: t.ink, marginTop: space.md }]}>How sure are you?</Words>
        <Chips>
          {["Probably not", "Either way", "Almost certain"].map((c) => (
            <Chip key={c} title={c} on={sure === c} onPress={() => setSure(c)} />
          ))}
        </Chips>
      </Screen>
    );
  }

  if (step === 3) {
    return (
      <Screen top={<Top back onBack={back} step={75} />} foot={<Btn title="Next" disabled={!how} onPress={() => setStep(4)} />}>
        <H>How do you want to say it</H>
        <Lede>All of these count.</Lede>
        <Opt title="With my targets" sub="Full breath, gentle onset, whatever you use" on={how === "targets"} onPress={() => setHow("targets")} />
        <Opt title="Stuttering on purpose" sub="Easy and out in the open" on={how === "open"} onPress={() => setHow("open")} />
        <Opt title="However it comes out" on={how === "whatever"} onPress={() => setHow("whatever")} />
        <Opt title="Tell them first" sub={`"I ${word}, so it may take me a moment."`} on={how === "tell"} onPress={() => setHow("tell")} />
      </Screen>
    );
  }

  return (
    <Screen top={<Top back onBack={back} step={100} />} foot={
        <>
          <Btn title="Done" onPress={() => { save(); router.dismissTo("/today"); }} />
          <Btn title="Rehearse it first" kind="secondary" onPress={() => { save(); router.dismissTo("/today"); router.push("/rehearse"); }} />
        </>
      }
    >
      <H>It's set</H>
      <Block>
        <Said>{what}</Said>
        <Muted style={{ marginTop: 4 }}>{`After I ${when}`}</Muted>
      </Block>
      <View style={{ marginTop: 14 }}>
        <Lede>This counts if you say it. How it comes out doesn't change that.</Lede>
        <Muted style={{ marginTop: 8 }}>It waits on Today. Open it there when it’s happened.</Muted>
      </View>
    </Screen>
  );
}
