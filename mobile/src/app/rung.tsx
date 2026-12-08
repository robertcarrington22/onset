import { useLocalSearchParams, useRouter } from "expo-router";
import { rungStatus } from "@/plan";
import { update, useStore } from "@/store";
import { Block, Btn, H, Lab, Lede, Muted, Opt, Said, Screen, Top } from "@/ui";

export default function RungScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useStore((x) => x);
  const rung = s.ladder.find((r) => r.id === id);
  if (!rung) return null;
  const notes = s.reports.filter((r) => r.rungId === id);
  const setAvoid = () => update({ ladder: s.ladder.map((r) => (r.id === id ? { ...r, avoid: !r.avoid } : r)) });

  return (
    <Screen
      top={<Top back />}
      foot={<Btn title="Set this up" onPress={() => router.push({ pathname: "/real/set", params: { rung: rung.id } })} />}
    >
      <Lab>{rungStatus(rung, s)}</Lab>
      <H>{rung.title}.</H>
      {notes.length ? (
        notes.slice(-3).reverse().map((n, i) => (
          <Block key={i}>
            <Said>{n.what}</Said>
            <Muted>{n.on}</Muted>
          </Block>
        ))
      ) : (
        <Lede>Nothing here yet. Set it up when you want it.</Lede>
      )}
      <Opt title="I avoid this" on={rung.avoid} onPress={setAvoid} />
    </Screen>
  );
}
