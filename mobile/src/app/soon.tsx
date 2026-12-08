import { useRouter } from "expo-router";
import { useState } from "react";
import { Btn, Chip, Chips, Field, H, Lab, Lede, Screen, Top } from "@/ui";

export default function Soon() {
  const router = useRouter();
  const [what, setWhat] = useState("");
  const [line, setLine] = useState("");
  return (
    <Screen top={<Top close />} foot={<Btn title="Done" onPress={() => router.back()} />}>
      <Lab>Two minutes before</Lab>
      <H>What's coming up?</H>
      <Chips>
        {["A phone call", "Saying my name", "A meeting", "Something else"].map((c) => (
          <Chip key={c} title={c} on={what === c} onPress={() => setWhat(c)} />
        ))}
      </Chips>
      <Field label="Your first line" value={line} onChangeText={setLine} placeholder="Hi, this is me, calling about my refill." />
      <Lede style={{ marginTop: 16 }}>It counts if you say it. Say the line out loud a couple of times, then go.</Lede>
    </Screen>
  );
}
