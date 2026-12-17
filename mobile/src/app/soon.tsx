import { useRouter } from "expo-router";
import { useState } from "react";
import { addLine } from "@/my-lines";
import { Btn, Chip, Chips, Field, H, Lede, Screen, Top } from "@/ui";

const STARTS = [["A phone call", "Hi, I’m calling about "], ["Saying my name", "I’m "], ["A meeting", "I’d like to add "], ["Ordering", "Can I get "]] as const;

export default function Soon() {
  const router = useRouter();
  const [line, setLine] = useState("");
  const said = STARTS.some(([, start]) => start === line) ? "" : line.trim();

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
      <H>What’s coming up</H>
      <Chips>
        {/* Each one starts the line, so there is less to think up with two minutes to go. */}
        {STARTS.map(([title, start]) => (
          <Chip key={title} title={title} on={line.startsWith(start)} onPress={() => setLine(start)} />
        ))}
      </Chips>
      <Field label="Your first line" value={line} onChangeText={setLine} placeholder="Hi, this is me, calling about my refill." />
      <Lede style={{ marginTop: 16 }}>Say it out loud once or twice, then go. It's saved to your lines, so it's there next time.</Lede>
    </Screen>
  );
}
