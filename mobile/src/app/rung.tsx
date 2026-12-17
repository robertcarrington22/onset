import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { rungStatus } from "@/plan";
import { update, useStore } from "@/store";
import { Block, Btn, confirm, Field, H, Lede, LinkText, Muted, Opt, Said, Screen, Top } from "@/ui";

export default function RungScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useStore((x) => x);
  const [naming, setNaming] = useState<string | null>(null);
  const rung = s.ladder.find((r) => r.id === id);
  if (!rung) return null;
  const notes = s.reports.filter((r) => r.rungId === id);
  const setAvoid = () => update({ ladder: s.ladder.map((r) => (r.id === id ? { ...r, avoid: !r.avoid } : r)) });
  const rename = () => {
    const name = (naming ?? "").trim().replace(/\.$/, "");
    if (name) update({ ladder: s.ladder.map((r) => (r.id === id ? { ...r, title: name } : r)) });
    setNaming(null);
  };
  const remove = async () => {
    if (!(await confirm("Take this off your list?", "What you wrote about it stays in your notes.", "Take it off"))) return;
    router.back();
    update({ ladder: s.ladder.filter((r) => r.id !== id) });
  };

  return (
    <Screen
      top={<Top back />}
      foot={<Btn title="Set this up" onPress={() => router.push({ pathname: "/real/set", params: { rung: rung.id } })} />}
    >
      {naming === null ? (
        <H>{rung.title.replace(/\.$/, "")}</H>
      ) : (
        <>
          <Field label="Call it" value={naming} onChangeText={setNaming} autoFocus onSubmitEditing={rename} returnKeyType="done" />
          <Btn title="Save" kind="secondary" style={{ marginTop: 8 }} onPress={rename} />
        </>
      )}
      <Muted style={{ marginTop: 6 }}>{rungStatus(rung, s)}</Muted>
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
      {naming === null ? <LinkText title="Rename" onPress={() => setNaming(rung.title)} /> : null}
      <LinkText title="Take it off my list" onPress={() => void remove()} />
    </Screen>
  );
}
