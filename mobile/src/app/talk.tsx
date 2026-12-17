// Talk about anything. No notes, nothing reviewed, and nothing kept.
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
import { Conversation } from "@/conversation";
import { useTalk } from "@/engine/talk";
import { confirm } from "@/ui";

export default function Talk() {
  const router = useRouter();
  const turn = useTalk();
  const leave = async () => {
    const said = turn.turns.some((m) => m.role === "user");
    if (said && !(await confirm("Leave this talk?", "Nothing from it is kept.", "Leave"))) return;
    if (router.canGoBack()) router.back();
    else router.replace("/today");
  };
  useFocusEffect(
    useCallback(
      () => () => {
        turn.letGo();
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [],
    ),
  );
  return <Conversation turn={turn} onLeave={() => void leave()} leave="Leave this talk" />;
}
