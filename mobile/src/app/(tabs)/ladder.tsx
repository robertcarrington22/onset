import { useRouter } from "expo-router";
import { useState } from "react";
import { rungStatus } from "@/plan";
import { update, useStore } from "@/store";
import { Btn, Field, H, Lede, LinkText, Row, Screen, Top } from "@/ui";

export default function Ladder() {
  const router = useRouter();
  const s = useStore((x) => x);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");

  const add = () => {
    const name = title.trim();
    if (!name) return;
    update({ ladder: [{ id: `own${Date.now()}`, title: name, avoid: false, tries: 0 }, ...s.ladder] });
    setTitle("");
    setAdding(false);
  };

  return (
    <Screen top={<Top right={<LinkText title="Move" onPress={() => router.push("/ladder-edit")} />} />}>
      <H>Your ladder.</H>
      <Lede>Hardest at the top. Pick any rung, any time.</Lede>
      {s.ladder.map((r) => (
        <Row
          key={r.id}
          title={r.title}
          sub={`${rungStatus(r, s)}${r.avoid ? " · I avoid this" : ""}`}
          onPress={() => router.push({ pathname: "/rung", params: { id: r.id } })}
        />
      ))}
      {adding ? (
        <>
          <Field label="What's the situation?" value={title} onChangeText={setTitle} autoFocus onSubmitEditing={add} />
          <Btn title="Add it" kind="secondary" style={{ marginTop: 8 }} onPress={add} />
        </>
      ) : (
        <LinkText title="Add my own" onPress={() => setAdding(true)} />
      )}
    </Screen>
  );
}
