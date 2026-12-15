import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { hideTabs } from "@/chrome";
import { useTalk } from "@/engine/talk";
import { update, useStore } from "@/store";
import { space, text, useTokens } from "@/theme";
import { Block, Btn, confirm, Dots, Field, Lab, LinkText, Muted, Orbit, Spoken, Top } from "@/ui";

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

export default function Talk() {
  const t = useTokens();
  const inset = useSafeAreaInsets();
  const voiceOn = useStore((s) => s.voiceOn);
  const turn = useTalk();
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const scroll = useRef<ScrollView>(null);
  const { phase, held, askedAboutDone } = turn;
  const startOver = async () => {
    if (!(await confirm("Start over?", "This conversation goes away. Nothing from it is kept.", "Start over"))) return;
    turn.reset();
    setTyped("");
    setTyping(false);
  };

  // The tab bar goes away during a turn, so nothing competes with Done.
  useEffect(() => {
    hideTabs(phase !== "idle");
    return () => hideTabs(false);
  }, [phase]);

  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: false });
  }, [turn.turns, phase]);

  useFocusEffect(
    useCallback(
      () => () => {
        turn.letGo();
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [],
    ),
  );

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
    ) : (
      <>
        <Btn title="Talk" onPress={turn.start} />
        <Btn title="Type instead" kind="quiet" onPress={() => setTyping(true)} />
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
        <Btn title="I wasn't finished" kind="secondary" onPress={turn.notFinished} />
        <Btn title="Skip the voice" kind="quiet" onPress={turn.skipVoice} />
      </>
    );
  } else {
    foot = <Btn title="I wasn't finished" kind="secondary" onPress={turn.notFinished} />;
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: t.bg, paddingTop: inset.top }}
    >
      <View style={{ paddingHorizontal: space.gutter }}>
        <Top
          right={
            <View style={{ flexDirection: "row", gap: 18, alignItems: "center" }}>
              {phase === "idle" && turn.turns.length > 1 ? <LinkText title="Start over" onPress={startOver} /> : null}
              <LinkText title={voiceOn ? "Voice on" : "Words only"} onPress={() => update({ voiceOn: !voiceOn })} />
            </View>
          }
        />
        <Lab>Talk. No notes, nothing reviewed.</Lab>
      </View>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: space.gutter, paddingTop: 14, paddingBottom: 12, gap: 14 }}>
        {turn.turns.map((m, i) =>
          m.role === "assistant" ? (
            <Spoken key={i}>{m.content}</Spoken>
          ) : (
            <Yours key={i} words={m.content} />
          ),
        )}
        {phase === "hearing" || phase === "thinking" ? <Dots label="Replying" /> : null}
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
