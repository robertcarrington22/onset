import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Conversation } from "@/conversation";
import { SCENES, type Listener, type SceneAsk } from "@/engine/scene";
import { useTalk } from "@/engine/talk";
import { saveRead } from "@/reads";
import { countSession } from "@/reminders";
import { getState, update, useStore } from "@/store";
import { space, text, useTokens } from "@/theme";
import { Btn, Field, Group, H, Lab, Lede, LinkText, Muted, Opt, Row, Screen, Segmented, Top } from "@/ui";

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
  const voiceOn = useStore((s) => s.voiceOn);
  // Someone new, so not the voice they know from Talk.
  const turn = useTalk({ scene: pick.ask, opener: pick.opener, voice: () => (getState().voice === "thalia" ? "luna" : "thalia") });
  const said = turn.turns.some((m) => m.role === "user");

  useEffect(() => {
    turn.begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Conversation
      turn={turn}
      top={
        <>
          <Top back onBack={leave} right={<LinkText title={voiceOn ? "Voice on" : "Words only"} onPress={() => update({ voiceOn: !voiceOn })} />} />
          <Lab>{pick.title}</Lab>
        </>
      }
      extra={said ? <Btn title="That's the end" kind="quiet" onPress={end} /> : null}
    />
  );
}

function After({ pick, again }: { pick: Pick; again: () => void }) {
  const router = useRouter();
  const t = useTokens();
  const [meant, setMeant] = useState<"" | "yes" | "most" | "swap">("");
  const [saved, setSaved] = useState(false);
  const real = useStore((s) => s.real);

  // Each run counts once, with their answer.
  const save = () => {
    if (saved || !meant) return;
    setSaved(true);
    saveRead({ from: "rehearsal", meant });
    update((s) => ({ rehearsals: (s.rehearsals ?? 0) + 1 }));
    countSession(real ? `You rehearsed: ${real.what}` : "You rehearsed a conversation");
  };

  return (
    <Screen
      top={<Top />}
      foot={
        <>
          <Btn title="Done" disabled={!meant} onPress={() => { save(); if (router.canGoBack()) router.back(); else router.replace("/today"); }} />
          <Btn title="Once more" kind="secondary" disabled={!meant} onPress={() => { save(); again(); }} />
        </>
      }
    >
      <View style={{ paddingTop: 10 }}>
        <H>How was that, to you?</H>
        <Text style={[text.strong, { color: t.ink, marginTop: space.lg }]}>Did you say what you meant to say?</Text>
        <Opt title="Yes" on={meant === "yes"} onPress={() => setMeant("yes")} />
        <Opt title="Mostly" on={meant === "most"} onPress={() => setMeant("most")} />
        <Opt title="I changed or skipped a word" on={meant === "swap"} onPress={() => setMeant("swap")} />
        {meant === "swap" ? <Muted style={{ marginTop: space.sm }}>Once more is there if you want to say it with that word in.</Muted> : null}
        {!real ? <Muted style={{ marginTop: space.lg }}>When you want to do the real one, set it up from Today.</Muted> : null}
      </View>
    </Screen>
  );
}
