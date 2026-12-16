// The water behind a screen. Give it a scene and it moves there by itself.
import { Canvas, Picture, Skia, type SkPicture } from "@shopify/react-native-skia";
import { useIsFocused } from "expo-router/react-navigation";
import { useEffect } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import { useFrameCallback, useSharedValue } from "react-native-reanimated";
import { scheduleOnUI } from "react-native-worklets";
import { flow, ink, makeSea, paint, ripple, setScene, type Palette, type Scene, type Sea } from "./sim";

// `rings` goes up by one each time a ripple should leave the button.
export function Water({ scene, palette, rings = 0, calm }: { scene: Scene; palette: Palette; rings?: number; calm: boolean }) {
  const { width, height } = useWindowDimensions();
  const k = width / 390;
  const h = height / k;
  const focused = useIsFocused();
  const sea = useSharedValue<Sea | null>(null);
  const waited = useSharedValue(0);
  const picture = useSharedValue<SkPicture>(blank());

  useEffect(() => {
    scheduleOnUI(
      (p: Scene, colors: Palette, tall: number, still: boolean) => {
        "worklet";
        const now = sea.get();
        if (!now || now.h !== tall || now.calm !== still) sea.set(makeSea(tall, p, still));
        else if (now.name !== p.name || p.stones) setScene(now, p);
        ink(sea.get()!, colors);
        waited.set(1); // draw at once, even when still
      },
      scene,
      palette,
      h,
      calm,
    );
  }, [scene, palette, h, calm, sea, waited]);

  useEffect(() => {
    if (!rings || !scene.rock) return;
    scheduleOnUI(
      (r: number[]) => {
        "worklet";
        const now = sea.get();
        if (now) ripple(now, r[0], r[1], r[2], r[3]);
      },
      scene.rock,
    );
  }, [rings]); // only when asked for another

  const clock = useFrameCallback((frame) => {
    "worklet";
    const s = sea.get();
    if (!s) return;
    // Sixty a second is plenty for water, so a faster screen skips every other one.
    const since = waited.get() + Math.min(0.1, (frame.timeSincePreviousFrame ?? 16) / 1000);
    // A still picture is drawn once, when its scene is set.
    if (since < 0.0145 || (s.calm && since < 0.9)) {
      waited.set(s.calm ? 0 : since);
      return;
    }
    waited.set(0);
    const dt = Math.min(0.05, since);
    flow(s, dt);
    const tape = Skia.PictureRecorder();
    const c = tape.beginRecording(Skia.XYWHRect(0, 0, width, height));
    c.scale(k, k);
    paint(s, c);
    picture.set(tape.finishRecordingAsPicture());
  });

  useEffect(() => clock.setActive(focused), [clock, focused]);

  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Picture picture={picture} />
    </Canvas>
  );
}

function blank() {
  const tape = Skia.PictureRecorder();
  tape.beginRecording(Skia.XYWHRect(0, 0, 1, 1));
  return tape.finishRecordingAsPicture();
}
