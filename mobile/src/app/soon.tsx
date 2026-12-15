import { useRouter } from "expo-router";
import { useState } from "react";
import { addLine } from "@/my-lines";
import { Btn, Chip, Chips, Field, H, Lab, Lede, Screen, Top } from "@/ui";

export default function Soon() {
  const router = useRouter();
  const [what, setWhat] = useState("");
  const [line, setLine] = useState("");
  const said = line.trim();

  // Saying it here runs it as a one-line Practice, which counts as a session.
  const sayNow = () => {
    addLine(said);
    router.replace({ pathname: "/practice", params: { say: said } });
  };

  return (
    <Screen
      top={<Top close />}
      foot={
        said ? (
          <>
            <Btn title="Say it now" onPress={sayNow} />
            <Btn
              title="Save it for later"
              kind="quiet"
              onPress={() => {
                addLine(said);
                router.back();
              }}
            />
          </>
        ) : (
          <>
            <Btn title="Rehearse it" onPress={() => router.replace("/rehearse")} />
            <Btn title="Done" kind="quiet" onPress={() => router.back()} />
          </>
        )
      }
    >
      <Lab>Two minutes before</Lab>
      <H>What's coming up?</H>
      <Chips>
        {["A phone call", "Saying my name", "A meeting", "Something else"].map((c) => (
          <Chip key={c} title={c} on={what === c} onPress={() => setWhat(c)} />
        ))}
      </Chips>
      <Field label="Your first line" value={line} onChangeText={setLine} placeholder="Hi, this is me, calling about my refill." />
      <Lede style={{ marginTop: 16 }}>Say it out loud once or twice, then go. It's saved to your lines, so it's there next time.</Lede>
    </Screen>
  );
}
