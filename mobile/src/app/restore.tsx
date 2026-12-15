import { useRouter } from "expo-router";
import { useState } from "react";
import { layOutReminders } from "@/reminders";
import { copyIn, getState } from "@/store";
import { Block, Btn, confirm, Field, H, Lede, Muted, Screen, Top } from "@/ui";

// Pasted text, so it works from Notes, Mail or Messages with no file picker.
export default function Restore() {
  const router = useRouter();
  const [copy, setCopy] = useState("");
  const [bad, setBad] = useState(false);

  const bring = async () => {
    if (getState().setupDone && !(await confirm("Replace what's here?", "Everything on this phone is replaced by the copy.", "Replace it"))) return;
    if (!copyIn(copy)) {
      setBad(true);
      return;
    }
    void layOutReminders().catch(() => {});
    if (router.canDismiss()) router.dismissAll();
    router.replace("/today");
  };

  return (
    <Screen top={<Top back />} foot={<Btn title="Bring it back" disabled={!copy.trim()} onPress={() => void bring()} />}>
      <H>Bring back a copy.</H>
      <Lede>Paste the whole copy you saved from Settings, under What's stored.</Lede>
      <Field
        accessibilityLabel="Your saved copy"
        multiline
        value={copy}
        onChangeText={(v) => {
          setCopy(v);
          setBad(false);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Paste it here"
        style={{ minHeight: 120, maxHeight: 220 }}
      />
      {bad ? (
        <Block tone="sys">
          <Muted>That isn't a whole copy from Onset, so nothing changed. Check that it starts with a curly bracket and ends with one.</Muted>
        </Block>
      ) : null}
    </Screen>
  );
}
