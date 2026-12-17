import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { update, useStore } from "@/store";
import { size, useTokens } from "@/theme";
import { Btn, Group, H, Icon, Lede, Row, Screen, Top } from "@/ui";

// Buttons rather than drag, for one-handed and screen-reader use.
export default function LadderEdit() {
  const router = useRouter();
  const t = useTokens();
  const ladder = useStore((s) => s.ladder);

  const move = (i: number, by: number) => {
    const next = [...ladder];
    const [rung] = next.splice(i, 1);
    next.splice(i + by, 0, rung);
    update({ ladder: next });
  };

  const arrow = (name: "up" | "down", i: number, by: number, disabled: boolean, title: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Move ${title} ${name}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => move(i, by)}
      style={{ width: size.target, height: size.target, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.3 : 1 }}
    >
      <Icon name={name} color={t.ink} />
    </Pressable>
  );

  return (
    <Screen top={<Top back />} foot={<Btn title="Done" onPress={() => router.back()} />}>
      <H>Move anything</H>
      <Lede>Your order wins. I'll work with it.</Lede>
      <Group>
      {ladder.map((r, i) => (
        <Row
          key={r.id}
          title={r.title}
          right={
            <View style={{ flexDirection: "row" }}>
              {arrow("up", i, -1, i === 0, r.title)}
              {arrow("down", i, 1, i === ladder.length - 1, r.title)}
            </View>
          }
        />
      ))}
      </Group>
    </Screen>
  );
}
