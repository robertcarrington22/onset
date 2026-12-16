// A browser has to fetch the drawing engine first. The phone has it built in.
import { WithSkiaWeb } from "@shopify/react-native-skia/lib/module/web";
import type { ComponentProps } from "react";
import type { Water as Canvas } from "./water-canvas";

export function Water(props: ComponentProps<typeof Canvas>) {
  return <WithSkiaWeb opts={{ locateFile: (file: string) => `/${file}` }} getComponent={async () => ({ default: (await import("./water-canvas")).Water })} componentProps={props} />;
}
