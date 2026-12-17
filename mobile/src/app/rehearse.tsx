import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Conversation } from "@/conversation";
import { SCENES, type Listener, type SceneAsk } from "@/engine/scene";
import { useTalk } from "@/engine/talk";
import { useCalm, useFlow, useFrame, useScene } from "@/flow";
import { Big, Primary } from "@/flow-ui";
import { countSession } from "@/reminders";
import { getState, update, useStore } from "@/store";
import { space } from "@/theme";
import { Btn, Field, Group, H, Lede, LinkText, Row, Screen, Segmented, Top } from "@/ui";
import { Water } from "@/water/water";

const LISTENERS = [
  ["patient", "Patient"],
  ["ordinary", "Ordinary"],
  ["brisk", "Brisk"],
] as const;
const ABOUT: Record<Listener, string> = {
  patient: "They have time today.",
  ordinary: "Polite and to the point.",
  brisk: "Busy, with short replies. They still let you finish.",
};

type Pick = { ask: SceneAsk; title: string; opener: string | null };

// The step between reading a line and saying it to a real person: the partner
// plays the other side. Like Talk, nothing about how it sounded is measured.
export default function Rehearse() {
  const router = useRouter();
  const params = useLocalSearchParams<{ what?: string; where?: string }>();
  const s = useStore((x) => x);
  const [listener, setListener] = useState<Listener>("patient");
  const [own, setOwn] = useState("");
  const [take, setTake] = useState(0); // a new number starts the same scene over
  const [pick, setPick] = useState<Pick | null>(null);
  const [over, setOver] = useState(false);

  const mine = (what: string, where = ""): Pick => ({ ask: { id: "own", what, where, listener }, title: what, opener: null });

  if (pick && over) {
    return (
      <After
        pick={pick}
        again={() => {
          setTake(take + 1);
          setOver(false);
        }}
      />
    );
  }
  if (pick) return <Scene key={take} pick={pick} leave={() => setPick(null)} end={() => setOver(true)} />;

  const real = params.what ? { what: params.what, where: params.where ?? "" } : s.real ? { what: s.real.what, where: s.real.where } : null;
  const situations = (s.ladder ?? []).filter((r) => r.title !== real?.what).slice(0, 8);

  return (
    <Screen top={<Top close />}>
      <H>Rehearse it</H>
      <Lede>Your partner plays the other person. Make up any names and dates you like.</Lede>

      <Group foot={ABOUT[listener]}>
        <Segmented label="Who's on the other end" options={LISTENERS} value={listener} onChange={setListener} />
      </Group>

      {real ? (
        <Group title="This week's real thing">
          <Row title={real.what} sub={real.where || undefined} onPress={() => setPick(mine(real.what, real.where))} />
        </Group>
      ) : null}

      <Group title="Ready to go">
        {SCENES.map((x) => (
          <Row key={x.id} title={x.title} sub={x.sub} onPress={() => setPick({ ask: { id: x.id, listener }, title: x.title, opener: x.opener })} />
        ))}
      </Group>

      {situations.length ? (
        <Group title="Your situations">
          {situations.map((r) => (
            <Row key={r.id} title={r.title} onPress={() => setPick(mine(r.title))} />
          ))}
        </Group>
      ) : null}

      <Group title="Nothing in mind">
        <Row title="Talk about anything" sub="No notes and nothing measured" onPress={() => router.push("/talk")} />
      </Group>

      <Field label="Something else" value={own} onChangeText={setOwn} placeholder="Ask my landlord about the heat" maxLength={160} returnKeyType="go" onSubmitEditing={() => own.trim() && setPick(mine(own.trim()))} />
      {own.trim() ? <Btn title="Start" style={{ marginTop: space.sm }} onPress={() => setPick(mine(own.trim()))} /> : null}
    </Screen>
  );
}

function Scene({ pick, leave, end }: { pick: Pick; leave: () => void; end: () => void }) {
  // Someone new, so not the voice they know from Talk.
  const turn = useTalk({ scene: pick.ask, opener: pick.opener, voice: () => (getState().voice === "thalia" ? "luna" : "thalia") });
  useEffect(() => {
    turn.begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <Conversation turn={turn} onLeave={leave} leave="Leave the rehearsal" end={{ title: "That’s the end", onPress: end }} />;
}

const DONE: Record<string, string> = { pharmacy: "You called\nthe pharmacy", appointment: "You called\nthe front desk", order: "You ordered\nat the counter", meeting: "You introduced\nyourself", stranger: "You asked\na stranger" };

// Said out loud once already. The next step is the real one, or another go.
function After({ pick, again }: { pick: Pick; again: () => void }) {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const calm = useCalm();
  const scene = useScene("run");
  const real = useStore((s) => s.real);
  const same = Boolean(real) && pick.title === real?.what;
  useEffect(() => {
    update((s) => ({ rehearsals: (s.rehearsals ?? 0) + 1 }));
    countSession(`You rehearsed: ${pick.title.replace(/\.$/, "")}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const said = DONE[pick.ask.id] ?? "You said it\nout loud";
  const home = () => router.dismissTo("/today");
  // Another real thing already waiting isn't this one, so there's nowhere to send them but back.
  const on = {
    title: real && !same ? "Done" : "Now the real one",
    onPress: () => {
      home();
      if (same) router.push("/real/open");
      else if (!real) router.push({ pathname: "/real/set", params: { what: pick.title } });
    },
  };
  if (f.huge) {
    return (
      <Screen foot={<><Btn {...on} /><Btn title="Once more" kind="quiet" onPress={again} />{real && !same ? null : <Btn title="Another day" kind="quiet" onPress={home} />}</>}>
        <H>{said.replace("\n", " ")}</H>
      </Screen>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.water.layers[2] }}>
      <StatusBar style="light" />
      <Water scene={scene} palette={c.water} calm={calm} />
      <Big color={c.on} size={54} top={128} calm={calm}>{said}</Big>
      <Primary {...on} />
      <View style={{ position: "absolute", left: 0, right: 0, top: f.y(782), flexDirection: "row", justifyContent: "center", gap: 26 }}>
        <LinkText title="Once more" onPress={again} />
        {real && !same ? null : <LinkText title="Another day" onPress={home} />}
      </View>
    </View>
  );
}
