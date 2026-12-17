// Most little wins happen away from the phone. One tap, no proof, nothing too small.
import { useRouter } from "expo-router";
import { useState } from "react";
import { TextInput, View } from "react-native";
import { useFlow, useFrame } from "@/flow";
import { glassy, T, Tile } from "@/glass";
import { Page } from "@/page";
import { READING } from "@/type-size";
import { addWin, OWN } from "@/wins";

export default function AddWin() {
  const router = useRouter();
  const c = useFlow();
  const f = useFrame();
  const [own, setOwn] = useState("");
  const keep = (text: string) => {
    addWin(text, "added");
    router.back();
  };
  return (
    <Page title={"What was\nthe win"} size={52} close foot={own.trim() ? { title: "Add it", onPress: () => keep(own.trim()) } : null}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {OWN.map(([title, kept]) => (
          <Tile key={title} label={title} onPress={() => keep(kept)} round={26} style={{ width: f.large ? "100%" : "48%", flexGrow: 1, paddingVertical: 12, minHeight: 76, justifyContent: "center", paddingHorizontal: 18 }}>
            <T size={18} strong wide={f.large ? undefined : f.x(170) - 36}>{title}</T>
          </Tile>
        ))}
      </View>
      <TextInput
        maxFontSizeMultiplier={READING}
        value={own}
        onChangeText={setOwn}
        onSubmitEditing={() => own.trim() && keep(own.trim())}
        accessibilityLabel="Something else"
        placeholder="Something else"
        placeholderTextColor={c.on2}
        returnKeyType="done"
        maxLength={120}
        style={[{ minHeight: 64, paddingHorizontal: 20, fontSize: 18, color: c.on }, glassy(false, 26)]}
      />
    </Page>
  );
}
