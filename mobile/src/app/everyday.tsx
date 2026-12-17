// Everyday practice, by where they'd say it, because that's how people think of it.
import { useRouter } from "expo-router";
import { Page } from "@/page";
import { GlassRow } from "@/glass";
import { EVERYDAY } from "@/sets";
import { useStore } from "@/store";

export default function Everyday() {
  const router = useRouter();
  const mine = useStore((s) => s.myLines);
  return (
    <Page title="Everyday">
      {EVERYDAY.map((e) => <GlassRow key={e.key} title={e.title} sub={e.note} onPress={() => router.push({ pathname: "/set", params: { key: e.key } })} />)}
      <GlassRow title="A whole conversation" sub="Order, call or ask, with someone answering" onPress={() => router.push("/rehearse")} />
      <GlassRow title="Your own lines" sub={mine.length ? `${mine.length} saved` : "Your order, your hello, anything you say a lot"} onPress={() => router.push("/lines")} />
    </Page>
  );
}
