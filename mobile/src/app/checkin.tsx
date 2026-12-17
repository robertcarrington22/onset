// The check-in. Eight questions, one at a time, and the water is the scale: drag it
// up for more. Nothing is filled in for them, so an untouched question can't count.
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useRef, useState } from "react";
import { Pressable, View, type GestureResponderEvent } from "react-native";
import { half, QUESTIONS } from "@/checks";
import { askY, useAskScene, useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Orb, Primary, Quiet } from "@/flow-ui";
import { Arrive, glassy, T } from "@/glass";
import { dayKey } from "@/plan";
import { update, useStore } from "@/store";
import { Btn, H, H2, Icon, Lede, Screen, Top } from "@/ui";
import { Water } from "@/water/water";
import { addWin } from "@/wins";

export default function CheckIn() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const checks = useStore((s) => s.checks);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [value, setValue] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const n = answers.length;
  const q = QUESTIONS[Math.min(n, QUESTIONS.length - 1)];
  const at = value ?? 5;
  const ask = useAskScene(at);
  const result = useScene("result");

  const next = (answer: number | null) => {
    const all = [...answers, answer];
    setValue(null);
    if (all.length < QUESTIONS.length) return setAnswers(all);
    // Two in a day is one check-in: the later answers stand.
    update((s) => ({ checks: [...s.checks.filter((x) => x.on !== dayKey()), { on: dayKey(), answers: all }] }));
    if (!checks.some((x) => x.on === dayKey())) addWin("You checked in", "checkin");
    setDone(true);
  };
  const box = useRef(0);
  const drag = (e: GestureResponderEvent) => {
    const y = ((e.nativeEvent.pageY - box.current) / f.height) * 844;
    setValue(Math.max(0, Math.min(10, Math.round((566 - y) / 23))));
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/progress"));

  if (done) {
    const speech = half(checks, "speech").now, mind = half(checks, "mind").now;
    if (f.tight) {
      return (
        <Screen foot={<Btn title="Done" onPress={leave} />}>
          <H>Where you are today</H>
          {([["Speech", speech], ["Mind", mind]] as const).map(([name, r]) => (
            <View key={name} accessible accessibilityLabel={`${name}, ${r?.score ?? "no score"}. ${r?.says ?? ""}`} style={{ marginTop: 24 }}>
              <H2>{name}</H2>
              {r?.score != null ? <T big size={58}>{r.score}</T> : null}
              <Lede style={{ marginTop: 0 }}>{r?.says ?? "Not enough answers for a score"}</Lede>
            </View>
          ))}
        </Screen>
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style={c.dark ? "light" : "dark"} />
        <Water scene={result} palette={c.water} calm={calm} />
        <Big color={c.ink} size={56} top={64} calm={calm}>{"Where you\nare today"}</Big>
        <Arrive wait={420}>
          {([["Speech", speech, 342], ["Mind", mind, 516]] as const).map(([name, r, top]) => (
            <View key={name} accessible accessibilityLabel={`${name}, ${r?.score ?? "no score"}. ${r?.says ?? ""}`} style={{ position: "absolute", left: f.x(24), width: f.x(342), top: f.y(top) }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <T big size={40}>{name}</T>
                <T big size={58}>{r?.score ?? ""}</T>
              </View>
              <T size={19} color={c.on2} style={{ maxWidth: f.x(270) }}>{r?.says ?? "Not enough answers for a score"}</T>
            </View>
          ))}
        </Arrive>
        <Primary title="Done" onPress={leave} />
      </View>
    );
  }

  // Large words need the room the water would take, so the answer is a tap instead.
  if (f.text > 1.3) {
    return (
      <Screen key={n} top={<Top close onBack={leave} step={((n + 1) / QUESTIONS.length) * 100} />} foot={<><Btn title="Next" disabled={value === null} onPress={() => next(value)} /><Btn title="Skip this one" kind="quiet" onPress={() => next(null)} /></>}>
        <H>{q.ask}</H>
        <Lede>{`${q.when}. 0 is ${q.low}, 10 is ${q.high}`}</Lede>
        <View accessibilityRole="radiogroup" accessibilityLabel="Your answer" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 20 }}>
          {Array.from({ length: 11 }, (_, i) => (
            <Pressable key={i} accessibilityRole="radio" accessibilityState={{ checked: value === i }} accessibilityLabel={String(i)} onPress={() => setValue(i)} style={[{ width: (f.width - 44 - 30) / 4, minHeight: 64, alignItems: "center", justifyContent: "center" }, glassy(value === i, 24)]}>
              <T size={22} strong cap={2} color={value === i ? c.stoneInk : c.on}>{i}</T>
            </Pressable>
          ))}
        </View>
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} onLayout={(e) => { box.current = e.nativeEvent.layout.y; }}>
      <StatusBar style={c.dark ? "light" : "dark"} />
      <Water scene={ask} palette={c.water} calm={calm} />
      <View accessible accessibilityLabel={`Question ${n + 1} of ${QUESTIONS.length}`} style={{ position: "absolute", left: f.x(24), width: f.x(284), top: f.y(80), flexDirection: "row", gap: 5 }}>
        {QUESTIONS.map((_, i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= n ? c.tint : c.dark ? "rgba(255,255,255,0.2)" : "rgba(16,38,43,0.16)" }} />)}
      </View>
      <Arrive key={n} wait={60}>
        <View style={{ position: "absolute", left: f.x(24), width: f.x(342), top: f.y(112) }}>
          <View accessible accessibilityRole="header"><T big size={q.ask.length > 44 ? 34 : 40} cap={1.15} color={c.ink}>{q.ask}</T></View>
          <T size={18} color={c.ink2} style={{ marginTop: 8 }}>{`${q.when}. 0 is ${q.low}, 10 is ${q.high}`}</T>
        </View>
      </Arrive>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Your answer"
        accessibilityValue={{ min: 0, max: 10, now: value ?? undefined, text: value === null ? "Not answered" : String(value) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => setValue(Math.max(0, Math.min(10, at + (e.nativeEvent.actionName === "increment" ? 1 : -1))))}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={drag}
        onResponderMove={drag}
        style={{ position: "absolute", left: 0, right: 0, top: f.y(300), height: f.y(366) }}
      >
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: f.y(askY(at) - 300) - 16, alignItems: "center" }}>
          <View style={{ width: 64, height: 32, borderRadius: 16, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 14px rgba(4,32,38,0.22)" }}>
            <View style={{ marginBottom: -7 }}><Icon name="up" color="#0A4A56" size={15} /></View>
            <Icon name="down" color="#0A4A56" size={15} />
          </View>
          <T big size={value === null ? 28 : 62} cap={1.3} color="#FFFFFF" style={{ marginTop: 8 }}>{value === null ? "Drag the water" : value}</T>
        </View>
      </View>
      <Primary title="Next" dim={value === null} onPress={() => next(value)} />
      <Quiet title="Skip this one" onPress={() => next(null)} top={784} color={c.on} />
      <Orb label="Stop the check-in" icon="close" onPress={leave} left={322} top={60} />
    </View>
  );
}
