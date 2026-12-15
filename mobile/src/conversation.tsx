// One spoken conversation on screen: what was said, and the buttons for each
// state of a turn. Talk and a rehearsal both use it, so a person can finish a
// sentence in exactly the same way in either.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { useTalk } from "@/engine/talk";
import { space, text, useTokens } from "@/theme";
import { Block, Btn, Dots, Field, Muted, Orbit, Spoken } from "@/ui";

// Their words stay folded, so the screen isn't a transcript to read back.
function Yours({ words }: { words: string }) {
  const t = useTokens();
  const [open, setOpen] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={open ? words : "Your turn. Tap to show your words."}
      onPress={() => setOpen(!open)}
      style={{ alignSelf: "flex-end", minHeight: 32, justifyContent: "center", maxWidth: "85%" }}
    >
      <Text style={[text.small, { color: t.muted, textAlign: "right" }]}>{open ? words : "You"}</Text>
    </Pressable>
  );
}

export function Conversation({ turn, top, extra }: { turn: ReturnType<typeof useTalk>; top: ReactNode; extra?: ReactNode }) {
  const t = useTokens();
  const inset = useSafeAreaInsets();
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const scroll = useRef<ScrollView>(null);
  const { phase, held, askedAboutDone } = turn;
  // Before they've said anything there's nothing of theirs to go back to.
  const spoken = turn.turns.some((m) => m.role === "user");

  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: false });
  }, [turn.turns, phase]);

  const send = () => {
    const words = typed.trim();
    if (!words) return;
    setTyped("");
    setTyping(false);
    turn.send(words);
  };

  let foot = null;
  if (phase === "idle") {
    foot = typing ? (
      <>
        <Field accessibilityLabel="Type your turn" placeholder="Type it here" value={typed} onChangeText={setTyped} autoFocus onSubmitEditing={send} />
        <Btn title="Send" onPress={send} />
        <Btn title="Use the microphone" kind="quiet" onPress={() => setTyping(false)} />
      </>
    ) : turn.unsent ? (
      <>
        <Btn title="Send it again" onPress={turn.resend} />
        <Btn title="Add to it" kind="secondary" onPress={turn.start} />
        {extra}
      </>
    ) : (
      <>
        <Btn title="Talk" onPress={turn.start} />
        <Btn title="Type instead" kind="quiet" onPress={() => setTyping(true)} />
        {extra}
      </>
    );
  } else if (phase === "listening") {
    foot = (
      <>
        <Text accessibilityLiveRegion="polite" style={[text.body, { color: t.ink2, textAlign: "center" }]}>
          {held ? "Still listening." : "Tap Done when you're done."}
        </Text>
        <Btn title="Done" onPress={turn.done} />
        {held && !askedAboutDone ? (
          <Muted style={{ textAlign: "center" }}>Tap Done again if that was everything.</Muted>
        ) : (
          <Btn title="Let this one go" kind="quiet" onPress={turn.letGo} />
        )}
      </>
    );
  } else if (phase === "speaking") {
    foot = (
      <>
        {spoken ? <Btn title="I wasn't finished" kind="secondary" onPress={turn.notFinished} /> : null}
        <Btn title="Skip the voice" kind="quiet" onPress={turn.skipVoice} />
      </>
    );
  } else if (spoken || phase === "hearing") {
    foot = <Btn title="I wasn't finished" kind="secondary" onPress={turn.notFinished} />;
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.bg, paddingTop: inset.top }}>
      <View style={{ paddingHorizontal: space.gutter }}>{top}</View>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: space.gutter, paddingTop: 14, paddingBottom: 12, gap: 14 }}>
        {turn.turns.map((m, i) => (m.role === "assistant" ? <Spoken key={i}>{m.content}</Spoken> : <Yours key={i} words={m.content} />))}
        {phase === "hearing" || phase === "thinking" ? <Dots label={spoken || phase === "hearing" ? "Replying" : "Starting"} /> : null}
        {phase === "listening" ? <Orbit /> : null}
        {turn.note ? (
          <Block tone="accent">
            <Text style={[text.small, { color: t.ink }]}>{turn.note}</Text>
          </Block>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: space.gutter, paddingTop: 8, paddingBottom: Math.max(inset.bottom, 12), gap: space.sm }}>{foot}</View>
    </KeyboardAvoidingView>
  );
}
