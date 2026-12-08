import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Share, Text, View } from "react-native";
import { dayKey, daysThisWeek, suggestNextWeek } from "@/plan";
import { getState, update } from "@/store";
import { radius, space, text, useTokens } from "@/theme";
import { Btn, Chip, Chips, Field, H, Lab, Lede, Muted, Opt, Screen, Stat, Top } from "@/ui";

function Scale({ label, value, onPick, low, high }: { label: string; value: number | null; onPick: (n: number) => void; low: string; high: string }) {
  const t = useTokens();
  return (
    <View style={{ marginTop: space.lg }}>
      <Text style={[text.strong, { color: t.ink, marginBottom: 8 }]}>{label}</Text>
      <View style={{ flexDirection: "row", gap: 3 }}>
        {Array.from({ length: 10 }, (_, n) => (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityLabel={`${n}`}
            accessibilityState={{ selected: value === n }}
            onPress={() => onPick(n)}
            style={{
              flex: 1,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radius.block / 2,
              borderWidth: value === n ? 2 : 1,
              borderColor: value === n ? t.accent : t.line,
              backgroundColor: value === n ? t.accentSoft : t.paper,
            }}
          >
            <Text style={[text.small, { color: t.ink }]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
        <Muted>{low}</Muted>
        <Muted>{high}</Muted>
      </View>
    </View>
  );
}

export default function CheckInScreen() {
  const router = useRouter();
  const s = getState();
  const [step, setStep] = useState(1);
  const [rightNumber, setRightNumber] = useState("");
  const [heldBack, setHeldBack] = useState<number | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [unsaid, setUnsaid] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [next, setNext] = useState("");
  const [line, setLine] = useState("");

  const days = daysThisWeek(s);
  const word = s.word === "none" ? "get stuck" : s.word || "stutter";
  const suggestion = useMemo(() => suggestNextWeek(s, heldBack ?? 0), [s, heldBack]);
  const pick = (name: string) => (suggestion === name ? " (my pick)" : "");

  const save = () => {
    update((cur) => ({
      checkIns: [...cur.checkIns, { on: dayKey(), heldBack: heldBack ?? 0, rating: rating ?? 0, days, next }],
      days: rightNumber === "lower" ? Math.max(1, cur.days - 1) : cur.days,
    }));
    setStep(6);
  };

  if (step === 1) {
    return (
      <Screen top={<Top close step={20} />} foot={<Btn title="Next" disabled={!rightNumber} onPress={() => setStep(2)} />}>
        <Lab>Check-in</Lab>
        <H>Your week.</H>
        {s.goal ? <Lede>You're working toward: {s.goal}</Lede> : null}
        <Stat big={String(days)} label={`${days === 1 ? "day" : "days"} practiced. You said ${s.days}.`} />
        <Lede>Was {s.days} the right number for this week?</Lede>
        <Opt title={`Keep it at ${s.days}`} on={rightNumber === "keep"} onPress={() => setRightNumber("keep")} />
        {s.days > 1 ? <Opt title={`Try ${s.days - 1} for a while`} on={rightNumber === "lower"} onPress={() => setRightNumber("lower")} /> : null}
        <Opt title="It was an odd week" on={rightNumber === "odd"} onPress={() => setRightNumber("odd")} />
      </Screen>
    );
  }

  if (step === 2) {
    return (
      <Screen top={<Top back onBack={() => setStep(1)} step={45} />} foot={<Btn title="Next" disabled={heldBack === null || rating === null} onPress={() => setStep(3)} />}>
        <H>Two numbers.</H>
        <Scale label="How much did you hold back from saying things?" value={heldBack} onPick={setHeldBack} low="0 not at all" high="9 a lot" />
        <Scale label={`How much did you ${word}, overall?`} value={rating} onPick={setRating} low="0 not at all" high="9 a lot" />
      </Screen>
    );
  }

  if (step === 3) {
    const toggle = (c: string) => setUnsaid(unsaid.includes(c) ? unsaid.filter((u) => u !== c) : [...unsaid, c]);
    return (
      <Screen top={<Top back onBack={() => setStep(2)} step={65} />} foot={<Btn title="Next" onPress={() => setStep(4)} />}>
        <H>Was there anything you didn't say?</H>
        <Lede>I can't hear what didn't get said.</Lede>
        <Chips>
          {["A word I changed", "A call I put off", "A question I kept to myself", "Something I let someone else say"].map((c) => (
            <Chip key={c} title={c} on={unsaid.includes(c)} onPress={() => toggle(c)} />
          ))}
        </Chips>
        <Field accessibilityLabel="Anything else" multiline value={note} onChangeText={setNote} placeholder="Anything else. Optional." style={{ minHeight: 72 }} />
      </Screen>
    );
  }

  if (step === 4) {
    return (
      <Screen top={<Top back onBack={() => setStep(3)} step={82} />} foot={<Btn title="Next" disabled={!next} onPress={() => setStep(5)} />}>
        <H>Next week.</H>
        <Lede>
          {suggestion === "ease"
            ? "It sounds like a heavy week. I'd keep it lighter, and keep one real thing on. Your call."
            : suggestion === "stretch"
              ? "Your last real things happened, so I'd push a little. Your call."
              : "I'd keep it the same size in a different place. Your call."}
        </Lede>
        <Opt title={`Stretch${pick("stretch")}`} sub="A higher rung" on={next === "stretch"} onPress={() => setNext("stretch")} />
        <Opt title={`Hold${pick("hold")}`} sub="Same days, same size, a different place" on={next === "hold"} onPress={() => setNext("hold")} />
        <Opt title={`Ease${pick("ease")}`} sub="Shorter sessions and an easier rung for a week" on={next === "ease"} onPress={() => setNext("ease")} />
      </Screen>
    );
  }

  if (step === 5) {
    return (
      <Screen
        top={<Top back onBack={() => setStep(4)} step={100} />}
        foot={
          <>
            <Btn
              title="Share"
              disabled={!line.trim()}
              onPress={async () => {
                await Share.share({ message: line.trim() }).catch(() => null);
                save();
              }}
            />
            <Btn title="Not this week" kind="quiet" onPress={save} />
          </>
        }
      >
        <H>Send your person a line?</H>
        <Lede>Only you send this, and only if you want to. It never includes numbers unless you type them.</Lede>
        <Field accessibilityLabel="Your line" multiline value={line} onChangeText={setLine} style={{ minHeight: 88 }} placeholder="This week I gave my real name at the counter." />
      </Screen>
    );
  }

  return (
    <Screen top={<Top />} foot={<Btn title="Done" onPress={() => router.back()} />}>
      <View style={{ paddingTop: 18 }}>
        <H>That's the week.</H>
        <Lede>Your plan for next week is ready.</Lede>
      </View>
    </Screen>
  );
}
