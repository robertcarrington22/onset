// One set, before the mic is on. The lines are shown first, so nothing is a surprise.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, TextInput } from "react-native";
import { useFlow } from "@/flow";
import { GlassRow, glassy, T } from "@/glass";
import { Page } from "@/page";
import { practiceSet, type SetKey } from "@/sets";
import { update, useStore } from "@/store";
import { READING } from "@/type-size";

export default function OpenSet() {
  const router = useRouter();
  const c = useFlow();
  const { key } = useLocalSearchParams<{ key: SetKey }>();
  const s = useStore((x) => x);
  const [name, setName] = useState(s.name);
  const set = useMemo(() => practiceSet(s, key), [s.said, s.name, s.changed, key]);
  const asking = key === "name" && !s.name.trim();
  const save = () => update({ name: name.trim() });
  return (
    <Page
      title={set.title}
      note={asking ? "What do you go by? It stays on this phone" : key === "swap" && !set.lines.length ? "When you say a different word than the one on screen, it comes here to be said" : set.note}
      foot={asking ? (name.trim() ? { title: "Use this name", onPress: save } : null) : set.lines.length ? { title: "Start", onPress: () => router.push({ pathname: "/practice", params: { set: key } }) } : null}
    >
      {asking ? (
        <TextInput
          maxFontSizeMultiplier={READING}
          value={name}
          onChangeText={setName}
          onSubmitEditing={() => name.trim() && save()}
          autoFocus
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="done"
          accessibilityLabel="Your name"
          placeholder="Your name"
          placeholderTextColor={c.on2}
          maxLength={40}
          style={[{ minHeight: 64, paddingHorizontal: 22, fontSize: 22, color: c.on }, glassy(false, 28)]}
        />
      ) : (
        set.lines.map((l) => <GlassRow key={l} title={l.replace(/\.$/, "")} tall={68} />)
      )}
      {key === "name" && !asking ? (
        <Pressable accessibilityRole="button" onPress={() => { setName(s.name); update({ name: "" }); }} style={{ minHeight: 44, justifyContent: "center" }}>
          <T strong center>Use a different name</T>
        </Pressable>
      ) : null}
    </Page>
  );
}
