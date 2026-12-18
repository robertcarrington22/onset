import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { addLine } from "@/my-lines";
import { update, useStore } from "@/store";
import { size, space, text, useTokens } from "@/theme";
import { Words } from "@/type-size";
import { Btn, Chip, Chips, Field, Group, H, Icon, Lede, Muted, Screen, Top } from "@/ui";

// Starters, not suggestions of what's hard. Tapping one fills the field to finish.
const STARTERS = ["My name is ", "Can I get a ", "Hi, this is ", "I'd like to make an appointment for ", "Hello, "];

// The things they actually say. Practice ends on them, and "Something coming
// up?" saves here too.
export default function Lines() {
  const router = useRouter();
  const t = useTokens();
  const mine = useStore((s) => s.myLines ?? []);
  const [draft, setDraft] = useState("");

  const add = () => {
    if (addLine(draft)) setDraft("");
  };
  const remove = (id: string) => update((s) => ({ myLines: (s.myLines ?? []).filter((l) => l.id !== id) }));

  return (
    <Screen
      top={<Top back />}
      foot={mine.length ? <Btn title={mine.length === 1 ? "Say it now" : "Say these now"} onPress={() => router.push({ pathname: "/practice", params: { mine: "1" } })} /> : null}
    >
      <H>Your lines</H>
      <Lede>The words you actually say. Your name, your order, how you answer the phone. Sessions end on two of them.</Lede>

      <Field label="Add a line" value={draft} onChangeText={setDraft} onSubmitEditing={add} submitBehavior="submit" returnKeyType="done" placeholder="My name is Sam." />
      {draft.trim() ? (
        <Btn title="Add it" kind="secondary" style={{ marginTop: 8 }} onPress={add} />
      ) : (
        <Chips>
          {STARTERS.map((c) => (
            <Chip key={c} title={`${c.trim()}…`} onPress={() => setDraft(c)} />
          ))}
        </Chips>
      )}

      {mine.length ? (
        <Group title="Saved">
          {mine.map((l) => (
            <View key={l.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line }}>
              <Words style={[text.body, { color: t.ink, flex: 1 }]}>{l.text}</Words>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${l.text}`}
                onPress={() => remove(l.id)}
                hitSlop={4}
                style={({ pressed }) => ({ width: size.target, height: size.target, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
              >
                <Icon name="close" color={t.muted} size={18} />
              </Pressable>
            </View>
          ))}
        </Group>
      ) : (
        <Muted style={{ marginTop: space.lg }}>Nothing saved yet.</Muted>
      )}
    </Screen>
  );
}
