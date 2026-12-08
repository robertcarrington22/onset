import { Redirect } from "expo-router";
import { useStore } from "@/store";

export default function Index() {
  const setupDone = useStore((s) => s.setupDone);
  return <Redirect href={setupDone ? "/today" : "/setup"} />;
}
