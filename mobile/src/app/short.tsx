import { useRouter } from "expo-router";
import { useMemo } from "react";
import { todaysLines } from "@/plan";
import { countSession } from "@/reminders";
import { getState } from "@/store";
import { Btn, H, Lab, Muted, Screen, Spoken, Top } from "@/ui";

export default function Short() {
  const router = useRouter();
  const line = useMemo(() => todaysLines(getState(), 1)[0], []);
  return (
    <Screen
      top={<Top close step={50} />}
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
      <Lab>One minute</Lab>
      <H>One line, said twice</H>
      <Spoken style={{ marginTop: 18 }}>{line}</Spoken>
      <Muted style={{ marginTop: 10 }}>However it comes out, you're done after that.</Muted>
    </Screen>
  );
}
