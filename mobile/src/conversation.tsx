// One spoken conversation. Their turn, the water is low and their words stand on the
// bank; yours, it rises over the whole screen and their words stay put in case they
// slip. Talk and a rehearsal both use it, so finishing a sentence works the same in both.
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { useTalk } from "@/engine/talk";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Orb } from "@/flow-ui";
import { T } from "@/glass";
import { update, useStore } from "@/store";
import { strongFace } from "@/theme";
import { fitLine, grown } from "@/type-size";
import { Btn, Field, Icon } from "@/ui";
import { VoiceLine } from "@/voice-line-view";
import { Water } from "@/water/water";

const sizeOf = (words: string) => (words.length <= 60 ? 46 : words.length <= 110 ? 36 : words.length <= 190 ? 29 : 24);

// The one large button, in the same place and size as in practice.
function Main({ title, onPress }: { title: string; onPress: () => void }) {
  const c = useFlow();
  const f = useFrame();
  const px = fitLine(title, Math.min(grown(32, f.text), f.y(100) / 1.3), f.x(342) - 40);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ height: f.y(100), borderRadius: f.y(50), backgroundColor: c.button, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.985 : 1 }] })}>
      <Animated.Text key={title} entering={FadeIn.duration(300)} allowFontScaling={false} style={[strongFace, { fontSize: px, color: c.onButton }]}>{title}</Animated.Text>
    </Pressable>
  );
}

// The second choice, under the large button.
function Under({ title, onPress, color }: { title: string; onPress: () => void; color: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ minHeight: 46, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
      <Text maxFontSizeMultiplier={1.8} style={[strongFace, { fontSize: 17, color, textAlign: "center" }]}>{title}</Text>
    </Pressable>
  );
}

export function Conversation({ turn, onLeave, leave, end }: { turn: ReturnType<typeof useTalk>; onLeave: () => void; leave: string; end?: { title: string; onPress: () => void } }) {
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const inset = useSafeAreaInsets();
  const voiceOn = useStore((s) => s.voiceOn);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const { phase, held, askedAboutDone } = turn;
  const yours = phase === "listening";
  const scene = useScene(yours ? "run" : "them");
  // Before they've said anything there's nothing of theirs to go back to.
  const spoken = turn.turns.some((m) => m.role === "user");
  const asked = turn.turns.findLast((m) => m.role === "assistant")?.content ?? "";
  const waiting = phase === "hearing" || phase === "thinking";
  const answered = turn.turns.at(-1)?.role === "assistant";
  const ink = yours ? c.on : c.ink;

  const send = () => {
    const words = typed.trim();
    if (!words) return;
    setTyped("");
    setTyping(false);
    turn.send(words);
  };

  const under = (...list: ([string, () => void] | null)[]) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", minHeight: 46 }}>
      {list.map((x) => (x ? <Under key={x[0]} title={x[0]} onPress={x[1]} color={c.on} /> : null))}
    </View>
  );
  const finish: [string, () => void] | null = end && spoken ? [end.title, end.onPress] : null;

  let foot = null;
  if (phase === "idle" && typing) {
    foot = (
      <>
        <Field accessibilityLabel="Type your turn" placeholder="Type it here" value={typed} onChangeText={setTyped} autoFocus returnKeyType="send" onSubmitEditing={send} />
        <Btn title="Send" disabled={!typed.trim()} onPress={send} style={{ marginTop: 10 }} />
        {under(["Use the microphone", () => setTyping(false)])}
      </>
    );
  } else if (phase === "idle" && turn.unsent) {
    foot = <><Main title="Send it again" onPress={turn.resend} />{under(["Add to it", turn.start], finish)}</>;
  } else if (phase === "idle") {
    foot = <><Main title="Talk" onPress={turn.start} />{under(["Type instead", () => setTyping(true)], finish)}</>;
  } else if (yours) {
    foot = <><Main title="Done" onPress={() => void turn.done()} />{held && !askedAboutDone ? <View style={{ minHeight: 46, justifyContent: "center" }}><T center cap={1.8}>Tap Done again if that was everything</T></View> : under(["Let this one go", turn.letGo])}</>;
  } else if (phase === "speaking") {
    foot = spoken ? <><Main title="I wasn’t finished" onPress={turn.notFinished} />{under(["Skip the voice", turn.skipVoice])}</> : <><Main title="Skip the voice" onPress={turn.skipVoice} /><View style={{ minHeight: 46 }} /></>;
  } else if (spoken || phase === "hearing") {
    foot = <><Main title="I wasn’t finished" onPress={turn.notFinished} /><View style={{ minHeight: 46 }} /></>;
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={yours || c.dark ? "light" : "dark"} />
      <Water scene={scene} palette={c.water} calm={calm} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView
          style={{ marginTop: f.y(112), flexGrow: 0, flexShrink: 1, maxHeight: f.y(yours ? 400 : 330) }}
          contentContainerStyle={{ paddingHorizontal: f.x(24), paddingTop: 8, paddingBottom: 16 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View accessible accessibilityRole="header" accessibilityLiveRegion="polite" accessibilityLabel={waiting && !answered ? "They’re about to answer" : asked}>
            <T big size={sizeOf(asked)} color={ink} style={{ opacity: waiting && !answered ? 0.4 : 1 }}>{asked}</T>
          </View>
          {waiting && !answered ? <Animated.View entering={FadeIn.duration(420)}><T size={18} color={c.ink2} style={{ marginTop: 12 }}>{phase === "hearing" ? "Taking that in" : "Answering"}</T></Animated.View> : null}
          {held && yours ? <T size={18} style={{ marginTop: 12 }}>Still listening</T> : null}
          {turn.note ? <T size={17} color={yours ? c.on : c.ink2} style={{ marginTop: 12 }}>{turn.note}</T> : null}
        </ScrollView>
        {/* Their voice, in the room between the words and Done. A still screen while
            someone is in a block reads as not being heard. */}
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          {yours && !calm ? (
            <Animated.View entering={FadeIn.duration(700).delay(200)} pointerEvents="none" style={{ height: f.y(168), maxHeight: "100%" }}>
              <VoiceLine color={c.on} style={{ flex: 1 }} />
            </Animated.View>
          ) : null}
        </View>
        <View style={{ paddingHorizontal: f.x(24), paddingBottom: typing ? 8 : Math.max(inset.bottom, f.y(22)) }}>{foot}</View>
      </KeyboardAvoidingView>
      {yours ? (
        <>
          <View accessible accessibilityLabel="The microphone is on" style={{ position: "absolute", left: f.x(24), top: f.y(60), height: 44, flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name="mic" color={c.on} />
            <T size={20} strong cap={1.6}>Mic on</T>
          </View>
          <Orb label={leave} icon="close" onPress={onLeave} left={322} top={60} on />
        </>
      ) : (
        <>
          <Orb label={leave} icon="close" onPress={onLeave} left={16} top={60} />
          <Orb label={voiceOn ? "Their voice is on. Read it instead" : "Their voice is off. Turn it on"} icon={voiceOn ? "sound" : "quiet"} onPress={() => update({ voiceOn: !voiceOn })} left={330} top={60} />
        </>
      )}
    </View>
  );
}
