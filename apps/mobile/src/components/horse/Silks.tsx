import type { Silks as SilksSpec } from "@stable/sim";
import { View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { Pane } from "../../ui";

/** A 40px jockey jacket in the owner's colours inside a 52px glass square. */
export function Silks({ silks }: { silks: SilksSpec }) {
  return (
    <Pane
      radiusOverride={12}
      contentStyle={{ width: 50, height: 50, alignItems: "center", justifyContent: "center" }}
    >
      <View accessibilityRole="image" accessibilityLabel={`Owner's silks: ${silks.description}`}>
        <Svg width={40} height={40} viewBox="0 0 40 40">
          <Circle cx={20} cy={8} r={5} fill={silks.cap} stroke="rgba(0,0,0,0.35)" strokeWidth={1} />
          <Path d="M9 15l5-3h12l5 3 3 9-5 2v12H11V26l-5-2z" fill={silks.body} />
          {silks.pattern === "sash" ? <Path d="M11 32L29 14l3 3L13 35z" fill={silks.trim} /> : null}
          {silks.pattern === "stripe" ? (
            <Rect x={17} y={12} width={6} height={26} fill={silks.trim} />
          ) : null}
          {silks.pattern === "hoops" ? (
            <>
              <Rect x={11} y={18} width={18} height={4} fill={silks.trim} />
              <Rect x={11} y={26} width={18} height={4} fill={silks.trim} />
            </>
          ) : null}
          {silks.pattern === "chevron" ? (
            <Path d="M11 24l9-7 9 7v5l-9-7-9 7z" fill={silks.trim} />
          ) : null}
          <Path
            d="M9 15l5-3h12l5 3 3 9-5 2v12H11V26l-5-2z"
            fill="none"
            stroke="rgba(0,0,0,0.35)"
            strokeWidth={1}
          />
        </Svg>
      </View>
    </Pane>
  );
}
