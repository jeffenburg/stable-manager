import {
  capPatternColour,
  describeSilks,
  type SilksSpec,
  silksHex,
  sleevePatternColour,
} from "@stable/sim";
import { useId } from "react";
import { View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from "react-native-svg";
import { Pane } from "../ui";

/** The torso, the two sleeves and the cap in a 40 × 40 box. */
const BODY = { x: 13, y: 13, w: 14, h: 22 };
const BODY_PATH = "M13 13h14v20a2 2 0 01-2 2H15a2 2 0 01-2-2z";
const LEFT_SLEEVE = "M13 13L6 17l2 9 5-2z";
const RIGHT_SLEEVE = "M27 13l7 4-2 9-5-2z";
const CAP = { cx: 20, cy: 7, r: 5 };
const OUTLINE = "rgba(0,0,0,0.4)";

function star(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + radius * Math.cos(a)).toFixed(2)} ${(cy + radius * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

/** The body design in the second colour, clipped to the torso. */
function BodyPattern({ spec, fill }: { spec: SilksSpec; fill: string }) {
  const { x, y, w, h } = BODY;
  switch (spec.body) {
    case "plain":
      return null;
    case "hoops":
      return (
        <>
          <Rect x={x} y={17} width={w} height={3} fill={fill} />
          <Rect x={x} y={23} width={w} height={3} fill={fill} />
          <Rect x={x} y={29} width={w} height={3} fill={fill} />
        </>
      );
    case "stripes":
      return (
        <>
          <Rect x={15} y={y} width={2.5} height={h} fill={fill} />
          <Rect x={18.75} y={y} width={2.5} height={h} fill={fill} />
          <Rect x={22.5} y={y} width={2.5} height={h} fill={fill} />
        </>
      );
    case "sash":
      return <Path d="M13 30L27 14v5L13 35z" fill={fill} />;
    case "cross_belts":
      return (
        <>
          <Path d="M13 30L27 14v5L13 35z" fill={fill} />
          <Path d="M27 30L13 14v5l14 16z" fill={fill} />
        </>
      );
    case "check": {
      const cells: React.ReactElement[] = [];
      const s = 3.5;
      for (let r = 0; r < 7; r++)
        for (let c = 0; c < 4; c++)
          if ((r + c) % 2 === 0)
            cells.push(
              <Rect
                key={`${r}-${c}`}
                x={x + c * s}
                y={y + r * s}
                width={s}
                height={s}
                fill={fill}
              />,
            );
      return <>{cells}</>;
    }
    case "quarters":
      return (
        <>
          <Rect x={x} y={y} width={w / 2} height={h / 2} fill={fill} />
          <Rect x={x + w / 2} y={y + h / 2} width={w / 2} height={h / 2} fill={fill} />
        </>
      );
    case "halved":
      return <Rect x={x} y={y} width={w / 2} height={h} fill={fill} />;
    case "star":
      return <Path d={star(20, 23, 6.5)} fill={fill} />;
    case "chevron":
      return <Path d="M13 27l7-7 7 7v5l-7-7-7 7z" fill={fill} />;
    case "diamond":
      return <Path d="M20 16l6 7-6 7-6-7z" fill={fill} />;
    case "spots":
      return (
        <>
          <Circle cx={16.5} cy={17} r={1.8} fill={fill} />
          <Circle cx={23.5} cy={17} r={1.8} fill={fill} />
          <Circle cx={20} cy={23} r={1.8} fill={fill} />
          <Circle cx={16.5} cy={29} r={1.8} fill={fill} />
          <Circle cx={23.5} cy={29} r={1.8} fill={fill} />
        </>
      );
    case "epaulets":
      return (
        <>
          <Rect x={x} y={y} width={5} height={4} fill={fill} />
          <Rect x={x + w - 5} y={y} width={5} height={4} fill={fill} />
        </>
      );
  }
}

/** The sleeve design in the second colour, clipped to both sleeves. */
function SleevePattern({ spec, fill }: { spec: SilksSpec; fill: string }) {
  switch (spec.sleeves) {
    case "plain":
      return null;
    case "hooped":
      return (
        <>
          <Rect x={4} y={16} width={32} height={2.5} fill={fill} />
          <Rect x={4} y={21} width={32} height={2.5} fill={fill} />
        </>
      );
    case "armlets":
      return <Rect x={4} y={20} width={32} height={3} fill={fill} />;
    case "striped":
      return (
        <>
          <Rect x={8.5} y={12} width={2.2} height={16} fill={fill} />
          <Rect x={29.3} y={12} width={2.2} height={16} fill={fill} />
        </>
      );
    case "halved":
      return <Rect x={4} y={12} width={32} height={7.5} fill={fill} />;
    case "chevrons":
      return (
        <>
          <Path d="M5 21l5-4 4 2v3l-4-2-5 4z" fill={fill} />
          <Path d="M35 21l-5-4-4 2v3l4-2 5 4z" fill={fill} />
        </>
      );
    case "spots":
      return (
        <>
          <Circle cx={9.5} cy={18} r={1.5} fill={fill} />
          <Circle cx={10.5} cy={23} r={1.5} fill={fill} />
          <Circle cx={30.5} cy={18} r={1.5} fill={fill} />
          <Circle cx={29.5} cy={23} r={1.5} fill={fill} />
        </>
      );
  }
}

/** The cap design in the second colour, clipped to the cap. */
function CapPattern({ spec, fill }: { spec: SilksSpec; fill: string }) {
  const { cx, cy, r } = CAP;
  switch (spec.cap) {
    case "plain":
      return null;
    case "quartered":
      return (
        <>
          <Rect x={cx - r} y={cy - r} width={r} height={r} fill={fill} />
          <Rect x={cx} y={cy} width={r} height={r} fill={fill} />
        </>
      );
    case "star":
      return <Path d={star(cx, cy, 3.4)} fill={fill} />;
    case "hooped":
      return <Rect x={cx - r} y={cy - 1.2} width={2 * r} height={2.4} fill={fill} />;
    case "striped":
      return <Rect x={cx - 1.2} y={cy - r} width={2.4} height={2 * r} fill={fill} />;
    case "spots":
      return (
        <>
          <Circle cx={cx - 2} cy={cy - 1.5} r={1.1} fill={fill} />
          <Circle cx={cx + 2} cy={cy - 1.5} r={1.1} fill={fill} />
          <Circle cx={cx} cy={cy + 2} r={1.1} fill={fill} />
        </>
      );
    case "check": {
      const s = 2.5;
      const cells: React.ReactElement[] = [];
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++)
          if ((i + j) % 2 === 0)
            cells.push(
              <Rect
                key={`${i}-${j}`}
                x={cx - r + i * s}
                y={cy - r + j * s}
                width={s}
                height={s}
                fill={fill}
              />,
            );
      return <>{cells}</>;
    }
  }
}

/**
 * A jockey's jacket and cap drawn from a silks spec (DESIGN.md §9). `size` is
 * the drawn jacket; `framed` wraps it in the glass square from the design notes.
 */
export function Silks({
  spec,
  size = 40,
  framed = true,
  label,
}: {
  spec: SilksSpec;
  size?: number;
  framed?: boolean;
  /** Accessibility prefix, "Owner's silks" by default. */
  label?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const bodyClip = `body${uid}`;
  const sleeveClip = `sleeves${uid}`;
  const capClip = `cap${uid}`;
  const c2 = silksHex(spec.body_colour_2);
  const picture = (
    <View
      accessibilityRole="image"
      accessibilityLabel={`${label ?? "Silks"}: ${describeSilks(spec)}`}
    >
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Defs>
          <ClipPath id={bodyClip}>
            <Path d={BODY_PATH} />
          </ClipPath>
          <ClipPath id={sleeveClip}>
            <Path d={LEFT_SLEEVE} />
            <Path d={RIGHT_SLEEVE} />
          </ClipPath>
          <ClipPath id={capClip}>
            <Circle cx={CAP.cx} cy={CAP.cy} r={CAP.r} />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#${capClip})`}>
          <Circle cx={CAP.cx} cy={CAP.cy} r={CAP.r} fill={silksHex(spec.cap_colour)} />
          <CapPattern spec={spec} fill={silksHex(capPatternColour(spec))} />
        </G>
        <Circle cx={CAP.cx} cy={CAP.cy} r={CAP.r} fill="none" stroke={OUTLINE} strokeWidth={0.8} />
        <G clipPath={`url(#${sleeveClip})`}>
          <Path d={LEFT_SLEEVE} fill={silksHex(spec.sleeve_colour)} />
          <Path d={RIGHT_SLEEVE} fill={silksHex(spec.sleeve_colour)} />
          <SleevePattern spec={spec} fill={silksHex(sleevePatternColour(spec))} />
        </G>
        <G clipPath={`url(#${bodyClip})`}>
          <Path d={BODY_PATH} fill={silksHex(spec.body_colour)} />
          <BodyPattern spec={spec} fill={c2} />
        </G>
        <Path d={LEFT_SLEEVE} fill="none" stroke={OUTLINE} strokeWidth={0.8} />
        <Path d={RIGHT_SLEEVE} fill="none" stroke={OUTLINE} strokeWidth={0.8} />
        <Path d={BODY_PATH} fill="none" stroke={OUTLINE} strokeWidth={0.8} />
        <Path d="M17.5 13h5l-2.5 3.5z" fill="rgba(0,0,0,0.35)" />
      </Svg>
    </View>
  );
  if (!framed) return picture;
  const frame = Math.round(size * 1.3);
  return (
    <Pane
      radiusOverride={12}
      contentStyle={{ width: frame, height: frame, alignItems: "center", justifyContent: "center" }}
    >
      {picture}
    </Pane>
  );
}
