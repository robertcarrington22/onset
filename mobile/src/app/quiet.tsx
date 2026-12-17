import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { todaysLines } from "@/plan";
import { countSession } from "@/reminders";
import { getState } from "@/store";
import { Block, Btn, H, Lab, Lede, Muted, Row, Screen, Spoken, Top } from "@/ui";

export default function Quiet() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const s = getState();
  const lines = useMemo(() => todaysLines(s, 3), [s]);
  const kept = s.kept[s.kept.length - 1];
  const hasReadStep = Boolean(kept || s.badWeekNote);

  const finish = () => {
    countSession("You showed up without your voice");
    router.back();
  };

  if (step === 1) {
    return (
      <Screen top={<Top close step={33} />} foot={<Btn title="Next" onPress={() => setStep(2)} />}>
        <Lab>No-voice session</Lab>
        <H>Mouth these, with no sound</H>
        <Lede>Feel where the first sound starts.</Lede>
        {lines.map((l) => (
          <Row key={l} title={l} />
        ))}
      </Screen>
    );
  }

  if (step === 2) {
    return (
      <Screen
        top={<Top back onBack={() => setStep(1)} step={66} />}
        foot={hasReadStep ? <Btn title="Next" onPress={() => setStep(3)} /> : <Btn title="Done. That counts." onPress={finish} />}
      >
        <Lab>Run it through</Lab>
        <H>{s.real ? `Picture this: ${s.real.what}` : "Picture your next hard moment"}</H>
        <Lede>Go through it in your head, start to end, with the words you mean to say.</Lede>
        <Block>
          <Muted>This keeps the habit going. It doesn't replace saying it out loud, and that's fine for today.</Muted>
        </Block>
      </Screen>
    );
  }

  return (
    <Screen top={<Top back onBack={() => setStep(2)} step={100} />} foot={<Btn title="Done. That counts." onPress={finish} />}>
      <Lab>From your notes</Lab>
      <H>Read this once</H>
      <Spoken style={{ marginTop: 14 }}>{kept?.line ?? s.badWeekNote}</Spoken>
      {kept ? <Muted style={{ marginTop: 8 }}>You wrote this on {kept.on}.</Muted> : null}
    </Screen>
  );
}
