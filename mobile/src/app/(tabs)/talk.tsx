import { useFocusEffect } from "expo-router";
import { useCallback, useEffect } from "react";
import { View } from "react-native";
import { hideTabs } from "@/chrome";
import { Conversation } from "@/conversation";
import { useTalk } from "@/engine/talk";
import { update, useStore } from "@/store";
import { confirm, Lab, LinkText, Top } from "@/ui";

export default function Talk() {
  const voiceOn = useStore((s) => s.voiceOn);
  const turn = useTalk();
  const { phase } = turn;
  const startOver = async () => {
    if (await confirm("Start over?", "This conversation goes away. Nothing from it is kept.", "Start over")) turn.reset();
  };

  // The tab bar goes away during a turn, so nothing competes with Done.
  useEffect(() => {
    hideTabs(phase !== "idle");
    return () => hideTabs(false);
  }, [phase]);

  useFocusEffect(
    useCallback(
      () => () => {
        turn.letGo();
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [],
    ),
  );

  return (
    <Conversation
      turn={turn}
      top={
        <>
          <Top
            right={
              <View style={{ flexDirection: "row", gap: 18, alignItems: "center" }}>
                {phase === "idle" && turn.turns.length > 1 ? <LinkText title="Start over" onPress={startOver} /> : null}
                <LinkText title={voiceOn ? "Voice on" : "Words only"} onPress={() => update({ voiceOn: !voiceOn })} />
              </View>
            }
          />
          <Lab>Talk. No notes, nothing reviewed.</Lab>
        </>
      }
    />
  );
}
