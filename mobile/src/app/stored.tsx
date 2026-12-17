import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Share } from "react-native";
import { copyOut, eraseEverything } from "@/store";
import { clearLab } from "@/engine/lab";
import { removeValue } from "@/kv";
import { space } from "@/theme";
import { Btn, Group, H, Lede, Row, Screen, Sheet, Top } from "@/ui";

export default function Stored() {
  const router = useRouter();
  const [asking, setAsking] = useState(false);

  const erase = async () => {
    if (Platform.OS !== "web") await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
    eraseEverything();
    clearLab();
    removeValue("onset.lab.counts");
    setAsking(false);
    router.dismissAll();
    router.replace("/setup");
  };

  const download = () => void Share.share({ message: copyOut() }).catch(() => null);

  return (
    <Screen
      top={<Top back />}
      foot={
        <>
          <Btn title="Save a copy" kind="secondary" onPress={download} />
          <Btn title="Bring back a copy" kind="quiet" onPress={() => router.push("/restore")} />
          <Btn title="Erase everything" kind="quiet" onPress={() => setAsking(true)} />
        </>
      }
    >
      <H>What's stored</H>
      <Group>
      <Row title="Recordings" sub="Onset doesn't keep them. Audio passes through Cloudflare to become text. The file stays on your phone so you can hear it back or send it again, and it's deleted when you move on." />
      <Row title="Who else sees your words" sub="The text goes to Anthropic's Claude to write replies and notes and to play the other person when you rehearse, under Anthropic's API terms. Replies pass through Cloudflare to become the voice. Onset keeps none of it there." />
      <Row title="Lines written for your sounds" sub="The sounds you pick and the names of your situations go to Claude so it can write practice lines. Nothing else about you goes with them." />
      <Row title="How your speech is measured" sub="On this phone, and only in Practice. Nothing about how Talk or a rehearsal sounded is measured, anywhere." />
      <Row title="Your notes, situations, and numbers" sub="On this phone, until you erase them. Save a copy somewhere safe before you change phones, then bring it back on the new one." />
      <Row title="How much the service gets used" sub="A daily count for each internet address, so nobody can run up the bill. It's only a number, and it deletes itself a day or two later." />
      <Row title="The camera" sub="Off unless you turn it on, and only in Practice. It reads face movement as numbers and keeps no video. What it learns about your pauses is a short list of numbers on this phone." />
      <Row title="Ads and data sales" sub="None, ever." />
      </Group>

      <Sheet visible={asking} title="Erase everything?" onClose={() => setAsking(false)}>
        <Lede style={{ paddingHorizontal: 8 }}>Your situations, notes, numbers, and pattern will be gone from Onset, and I can't bring them back.</Lede>
        <Btn title="Erase everything" style={{ marginTop: space.lg }} onPress={erase} />
        <Btn title="Keep it" kind="quiet" onPress={() => setAsking(false)} />
      </Sheet>
    </Screen>
  );
}
