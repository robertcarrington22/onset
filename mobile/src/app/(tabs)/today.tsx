import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { checkInDue, daysSoFar, daysThisWeek, practicedToday, suggestRung, warmUpLabel } from "@/plan";
import { useStore } from "@/store";
import { space, text, useTokens } from "@/theme";
import { Block, Btn, GearButton, H, H2, Lab, Lede, LinkText, Muted, Row, Screen, Sheet, Top } from "@/ui";

export default function Today() {
  const router = useRouter();
  const t = useTokens();
  const s = useStore((x) => x);
  const [rough, setRough] = useState(false);
  const [resting, setResting] = useState(false);

  const done = practicedToday(s);
  const suggested = s.real ? null : suggestRung(s);
  const top = <Top right={<GearButton onPress={() => router.push("/settings")} />} />;
  const counted = <Muted style={{ marginTop: space.md }}>{daysSoFar(daysThisWeek(s))}</Muted>;

  const real = s.real ? (
    <Block tone="warm">
      <Lab color={t.warm}>This week's real thing</Lab>
      <H2 style={{ marginTop: 6 }}>{s.real.what}</H2>
      {s.real.when.trim() ? <Muted style={{ marginTop: 2 }}>After I {s.real.when.trim()}</Muted> : null}
      <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.md }}>
        <Btn title="Rehearse it" kind="secondary" style={{ flex: 1 }} onPress={() => router.push("/rehearse")} />
        <Btn title="Report back" kind="secondary" style={{ flex: 1 }} onPress={() => router.push("/real/report")} />
      </View>
    </Block>
  ) : suggested ? (
    <Block tone="warm">
      <Lab color={t.warm}>This week's real thing</Lab>
      <H2 style={{ marginTop: 6 }}>{suggested.title}</H2>
      <Btn
        title="Set it up"
        kind="secondary"
        style={{ marginTop: space.md }}
        onPress={() => router.push({ pathname: "/real/set", params: { rung: suggested.id } })}
      />
    </Block>
  ) : null;

  const checkIn = checkInDue(s) ? (
    <View style={{ marginTop: space.sm }}>
      <Row title="Your check-in" sub="Five short questions about the week" onPress={() => router.push("/checkin")} />
    </View>
  ) : null;

  if (done) {
    return (
      <Screen top={top}>
        <View style={{ paddingTop: 16 }}>
          <H>That's today.</H>
          <Lede>More later beats more now.</Lede>
        </View>
        {real}
        {checkIn}
        {counted}
        <LinkText title="Something coming up?" onPress={() => router.push("/soon")} />
      </Screen>
    );
  }

  return (
    <Screen
      top={top}
      foot={
        <>
          <Btn title="Start" onPress={() => router.push("/practice")} />
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Btn title="Can't talk here" kind="secondary" style={{ flex: 1 }} onPress={() => router.push("/quiet")} />
            <Btn title="Rough day" kind="secondary" style={{ flex: 1 }} onPress={() => setRough(true)} />
          </View>
        </>
      }
    >
      <H>{s.reminderLine || "Five minutes."}</H>
      <View style={{ marginTop: space.sm }}>
        <Row n={1} title="Warm up" sub={warmUpLabel(s)} onPress={() => router.push("/practice")} />
        <Row n={2} title="Practice out loud" sub="Say anything. I'll tell you what I heard." onPress={() => router.push({ pathname: "/practice", params: { free: "1" } })} />
      </View>
      {real}
      {checkIn}
      {counted}
      <LinkText title="Something coming up?" onPress={() => router.push("/soon")} />

      <Sheet visible={rough} onClose={() => setRough(false)}>
        {resting ? (
          <>
            <H2>Okay. See you tomorrow.</H2>
            <Btn
              title="Done"
              style={{ marginTop: space.lg }}
              onPress={() => {
                setResting(false);
                setRough(false);
              }}
            />
          </>
        ) : (
          <>
            <H2>Rough day?</H2>
            <Lede style={[text.small, { marginBottom: 6 }]}>Pick what fits. None of these go on any record as a bad day.</Lede>
            <Row
              title="One minute out loud"
              onPress={() => {
                setRough(false);
                router.push("/short");
              }}
            />
            <Row
              title="No-voice session"
              onPress={() => {
                setRough(false);
                router.push("/quiet");
              }}
            />
            <Row
              title="Talk, no notes"
              onPress={() => {
                setRough(false);
                router.push("/talk");
              }}
            />
            <Row title="Nothing today" onPress={() => setResting(true)} />
          </>
        )}
      </Sheet>
    </Screen>
  );
}
