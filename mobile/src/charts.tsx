// Small charts for the Progress tab. Every one is a single series in the
// accent colour, so there's never a legend: the card title names it. Axes are
// fixed, gridlines stay faint, and a tap on a mark shows its value. Each chart
// carries a text summary for VoiceOver in place of a table.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Circle, Line, Path, Text as SvgText } from "react-native-svg";
import { space, text, useTokens } from "@/theme";

// One big number with its label underneath. For headlines with no plot.
export function Hero({ big, label }: { big: string; label: string }) {
  const t = useTokens();
  return (
    <View accessible accessibilityLabel={`${big} ${label}`} style={{ flex: 1 }}>
      <Text style={[text.heading, { color: t.ink, fontSize: 34, lineHeight: 40, fontVariant: ["tabular-nums"] }]}>{big}</Text>
      <Text style={[text.small, { color: t.ink2 }]}>{label}</Text>
    </View>
  );
}

export function HeroRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", gap: space.lg, marginTop: 6 }}>{children}</View>;
}

export type Column = { key: string; label: string; value: number; shown: string };

// Columns on a fixed 0 to max axis. Tap one to see its value. With four or
// fewer, every value is labeled, since there's room and nothing to hunt for.
export function Columns({ data, max, height = 112, summary, guide }: { data: Column[]; max: number; height?: number; summary: string; guide?: { value: number; label: string } }) {
  const t = useTokens();
  const [picked, setPicked] = useState<string | null>(null);
  const labelAll = data.length <= 4;
  const y = (v: number) => (Math.max(0, Math.min(max, v)) / max) * height;
  return (
    <View accessible accessibilityLabel={summary} style={{ marginTop: 12 }}>
      <View style={{ height: height + 20, justifyContent: "flex-end" }}>
        {[0.5, 1].map((f) => (
          <View key={f} style={{ position: "absolute", left: 0, right: 0, bottom: y(max * f), height: 1, backgroundColor: t.line, opacity: f === 1 ? 1 : 0.6 }} />
        ))}
        {guide ? (
          <View style={{ position: "absolute", left: 0, right: 0, bottom: y(guide.value), borderTopWidth: 1, borderStyle: "dashed", borderColor: t.muted }}>
            <Text style={[text.label, { color: t.muted, position: "absolute", right: 0, top: -16, fontSize: 10 }]}>{guide.label}</Text>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "flex-end", height, gap: 6 }}>
          {data.map((d) => {
            const on = picked === d.key;
            return (
              <Pressable
                key={d.key}
                onPress={() => setPicked(on ? null : d.key)}
                hitSlop={4}
                style={{ flex: 1, height, justifyContent: "flex-end", alignItems: "center" }}
              >
                {labelAll || on ? (
                  <Text style={[text.small, { color: t.ink, fontSize: 12, marginBottom: 2 }]} numberOfLines={1}>
                    {d.shown}
                  </Text>
                ) : null}
                <View
                  style={{
                    width: "70%",
                    maxWidth: 28,
                    height: Math.max(3, y(d.value)),
                    backgroundColor: d.value > 0 ? t.accent : t.line,
                    opacity: picked && !on ? 0.45 : 1,
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                  }}
                />
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
        {data.map((d) => (
          <Text key={d.key} style={[text.label, { flex: 1, textAlign: "center", color: t.muted, fontSize: 10 }]} numberOfLines={1}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

// Horizontal bars, longest first, each with its name and count beside it.
export function Bars({ rows, summary }: { rows: { label: string; value: number; shown: string }[]; summary: string }) {
  const t = useTokens();
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <View accessible accessibilityLabel={summary} style={{ marginTop: 10, gap: 8 }}>
      {rows.map((r) => (
        <View key={r.label}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={[text.small, { color: t.ink }]}>{r.label}</Text>
            <Text style={[text.small, { color: t.ink2 }]}>{r.shown}</Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: t.line, marginTop: 4, overflow: "hidden" }}>
            <View style={{ height: 8, width: `${(r.value / top) * 100}%`, backgroundColor: t.accent, borderRadius: 4 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

// A share of a whole as one bar, like 3 of 5.
export function Share({ part, whole, summary }: { part: number; whole: number; summary: string }) {
  const t = useTokens();
  const pct = whole ? (part / whole) * 100 : 0;
  return (
    <View accessible accessibilityLabel={summary} style={{ height: 10, borderRadius: 5, backgroundColor: t.line, marginTop: 10, overflow: "hidden" }}>
      <View style={{ height: 10, width: `${pct}%`, backgroundColor: t.accent, borderRadius: 5 }} />
    </View>
  );
}

// The week as the plan's own slots, filling as days are practiced. Any days
// count, so the slots aren't tied to dates and no day can show as empty. Days
// past the plan add a slot. Open slots are plain outlines, never marked.
export function PlanDots({ done, plan, summary }: { done: number; plan: number; summary: string }) {
  const t = useTokens();
  const slots = Math.max(plan, done);
  return (
    <View accessible accessibilityLabel={summary} style={{ flexDirection: "row", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
      {Array.from({ length: slots }, (_, i) => (
        <View
          key={i}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: i < done ? t.accent : "transparent",
            borderWidth: 1.5,
            borderColor: i < done ? t.accent : t.line,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {i < done ? <Text style={[text.label, { color: t.paper, fontSize: 13 }]}>{i + 1}</Text> : null}
        </View>
      ))}
    </View>
  );
}

// Progress toward one next milestone: a name, a count, and a bar that only fills.
export function Goal({ title, value, step, from = 0 }: { title: string; value: number; step: number; from?: number }) {
  const t = useTokens();
  const pct = Math.max(0, Math.min(1, (value - from) / (step - from || 1))) * 100;
  return (
    <View accessible accessibilityLabel={`Next: ${title}. ${value} so far.`} style={{ marginTop: 12 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <Text style={[text.small, { color: t.ink, flex: 1 }]} numberOfLines={1}>{title}</Text>
        <Text style={[text.small, { color: t.ink2 }]}>{value.toLocaleString()} of {step.toLocaleString()}</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: t.line, marginTop: 5, overflow: "hidden" }}>
        <View style={{ height: 8, width: `${pct}%`, backgroundColor: t.accent, borderRadius: 4 }} />
      </View>
    </View>
  );
}

// An earned milestone: a filled mark and its name. Quiet, no confetti.
export function Mark({ title, fresh }: { title: string; fresh?: boolean }) {
  const t = useTokens();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: t.accent, alignItems: "center", justifyContent: "center" }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.paper }} />
      </View>
      <Text style={[text.body, { color: t.ink, flex: 1 }]}>{title}</Text>
      {fresh ? <Text style={[text.label, { color: t.accent }]}>NEW</Text> : null}
    </View>
  );
}

// A line on a fixed axis. `climb` fills under it, for running totals that only rise.
export function LineChart({
  points,
  min,
  max,
  summary,
  climb,
  ends,
}: {
  points: { label: string; value: number }[];
  min: number;
  max: number;
  summary: string;
  climb?: boolean;
  ends?: [string, string];
}) {
  const t = useTokens();
  const [picked, setPicked] = useState<number | null>(null);
  const w = 300;
  const h = 100;
  const left = ends ? 14 : 4;
  const x = (i: number) => left + (i * (w - left - 8)) / Math.max(1, points.length - 1);
  const y = (v: number) => 8 + ((max - v) * (h - 16)) / (max - min || 1);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  const last = points.length - 1;
  const shown = picked ?? last;
  return (
    <View accessible accessibilityLabel={summary} style={{ marginTop: 10 }}>
      <View>
      <Svg width="100%" height={h + 4} viewBox={`0 0 ${w} ${h}`}>
        <Line x1={left} x2={w - 4} y1={y(min)} y2={y(min)} stroke={t.line} />
        <Line x1={left} x2={w - 4} y1={y(max)} y2={y(max)} stroke={t.line} opacity={0.6} />
        {ends ? (
          <>
            <SvgText x={0} y={y(max) + 4} fontSize={10} fill={t.muted}>{ends[1]}</SvgText>
            <SvgText x={0} y={y(min) + 4} fontSize={10} fill={t.muted}>{ends[0]}</SvgText>
          </>
        ) : null}
        {climb && points.length > 1 ? <Path d={`${d} L${x(last)} ${y(min)} L${x(0)} ${y(min)} Z`} fill={t.accentSoft} /> : null}
        {points.length > 1 ? <Path d={d} stroke={t.accent} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
        {points.map((p, i) => (
          <Circle
            key={i}
            cx={x(i)}
            cy={y(p.value)}
            r={i === shown ? 5 : points.length <= 12 ? 3 : 0}
            fill={t.accent}
            stroke={t.paper}
            strokeWidth={2}
          />
        ))}
      </Svg>
      {/* Tap targets as wide as each point's slice of the chart, since the dots are small. */}
      <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, flexDirection: "row" }}>
        {points.map((_, i) => (
          <Pressable key={i} style={{ flex: 1 }} onPress={() => setPicked(i)} />
        ))}
      </View>
      </View>
      {points.length ? (
        <Text style={[text.small, { color: t.ink2 }]}>
          {points[shown].label}: {points[shown].value}
        </Text>
      ) : null}
    </View>
  );
}
