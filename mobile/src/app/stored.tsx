import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Share } from "react-native";
import { eraseEverything, getState } from "@/store";
import { space } from "@/theme";
import { Btn, H, H2, Lede, Row, Screen, Sheet, Top } from "@/ui";

export default function Stored() {
  const router = useRouter();
  const [asking, setAsking] = useState(false);

  const erase = async () => {
    if (Platform.OS !== "web") await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
    eraseEverything();
    setAsking(false);
    router.dismissAll();
    router.replace("/setup");
  };

  const download = () => {
    const { profile, ...rest } = getState();
    void Share.share({ message: JSON.stringify({ ...rest, pattern: profile }, null, 2) }).catch(() => null);
  };

  return (
    <Screen
      top={<Top back />}
      foot={
        <>
          <Btn title="Download my data" kind="secondary" onPress={download} />
          <Btn title="Erase everything" kind="quiet" onPress={() => setAsking(true)} />
        </>
      }
    >
      <H>What's stored.</H>
      <Row title="Recordings" sub="Onset doesn't keep them. Audio passes through Cloudflare to become text, and the file on your phone is deleted right after." />
      <Row title="Who else sees your words" sub="The text goes to Anthropic's Claude to write replies and notes, under Anthropic's API terms. Replies pass through Cloudflare to become the voice. Onset keeps none of it there." />
      <Row title="Lines written for your sounds" sub="The sounds you pick and the names of your situations go to Claude so it can write practice lines. Nothing else about you goes with them." />
      <Row title="How your speech is measured" sub="On this phone, and only in Practice. Nothing about how a Talk turn sounded is measured, anywhere." />
      <Row title="Your notes, situations, and numbers" sub="On this phone, until you erase them." />
      <Row title="The camera" sub="Off unless you turn it on, and only in Practice. It reads face movement as numbers and keeps no video. What it learns about your pauses is a short list of numbers on this phone." />
      <Row title="Ads and data sales" sub="None, ever." />

      <Sheet visible={asking} onClose={() => setAsking(false)}>
        <H2>Erase everything?</H2>
        <Lede>Your situations, notes, numbers, and pattern will be gone from Onset, and I can't bring them back.</Lede>
        <Btn title="Erase everything" style={{ marginTop: space.lg }} onPress={erase} />
        <Btn title="Keep it" kind="quiet" onPress={() => setAsking(false)} />
      </Sheet>
    </Screen>
  );
}
