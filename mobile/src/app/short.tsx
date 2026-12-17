import { useRouter } from "expo-router";
import { useMemo } from "react";
import { useFrame } from "@/flow";
import { todaysLines } from "@/plan";
import { countSession } from "@/reminders";
import { getState } from "@/store";
import { space } from "@/theme";
import { fitWord, grown } from "@/type-size";
import { Btn, Lede, Muted, Screen, Spoken, Top } from "@/ui";

export default function Short() {
  const router = useRouter();
  const line = useMemo(() => todaysLines(getState(), 1)[0], []);
  const f = useFrame();
  const say = line.replace(/\.$/, "");
  const px = fitWord(say, grown(46, f.text), f.width - 2 * space.gutter);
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
      <Spoken allowFontScaling={false} style={{ marginTop: 22, fontSize: px, lineHeight: px * 1.12, letterSpacing: px * -0.024 }}>{say}</Spoken>
      <Muted style={{ marginTop: 10 }}>However it comes out, you're done after that.</Muted>
    </Screen>
  );
}
