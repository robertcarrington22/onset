import { useRouter } from "expo-router";
import { useMemo } from "react";
import { todaysLines } from "@/plan";
import { countSession } from "@/reminders";
import { getState } from "@/store";
import { Btn, Lede, Muted, Screen, Spoken, Top } from "@/ui";

export default function Short() {
  const router = useRouter();
  const line = useMemo(() => todaysLines(getState(), 1)[0], []);
  return (
    <Screen
      top={<Top close />}
      foot={
        <Btn
          title="I said it"
          onPress={() => {
            countSession("You said one line on a low day");
            router.back();
          }}
        />
      }
    >
      <Lede>One line, said twice</Lede>
      <Spoken style={{ marginTop: 22, fontSize: 46, lineHeight: 51, letterSpacing: -1.1 }}>{line.replace(/\.$/, "")}</Spoken>
      <Muted style={{ marginTop: 10 }}>However it comes out, you're done after that.</Muted>
    </Screen>
  );
}
