import { Text, type TextProps, type TextStyle } from "react-native";
import { bandColor, colors, fontFamily, type } from "./tokens";

/**
 * Text primitives. Display is Barlow Condensed for names, titles, tabs,
 * buttons and every number people compare; body is Inter.
 */

interface DisplayProps extends TextProps {
  size?: number;
  weight?: 700 | 800;
  color?: string;
  uppercase?: boolean;
  /** Tracking as a fraction of the size (the notes use 0.01–0.06em). */
  tracking?: number;
  align?: TextStyle["textAlign"];
}

export function DisplayText({
  size = type.sectionTab,
  weight = 700,
  color = colors.text,
  uppercase = false,
  tracking = 0.02,
  align,
  style,
  children,
  ...rest
}: DisplayProps) {
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: weight === 800 ? fontFamily.displayHeavy : fontFamily.display,
          fontSize: size,
          lineHeight: Math.round(size * 1.05),
          color,
          letterSpacing: size * tracking,
          textTransform: uppercase ? "uppercase" : "none",
          textAlign: align,
          fontVariant: ["tabular-nums"],
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

interface NumberProps extends TextProps {
  value: number | null | undefined;
  size?: number;
  weight?: 700 | 800;
  /** Colour the number by the attribute band (1–100). Otherwise plain text colour. */
  band?: boolean;
  color?: string;
  /** Digits after the point. */
  decimals?: number;
  align?: TextStyle["textAlign"];
  /** Shown when value is null or undefined. */
  placeholder?: string;
}

/** A compared number: condensed, tabular, right-aligned by default, optionally banded. */
export function NumberText({
  value,
  size = type.numberMd,
  weight = 700,
  band = false,
  color,
  decimals = 0,
  align = "right",
  placeholder = "—",
  style,
  ...rest
}: NumberProps) {
  const missing = value === null || value === undefined;
  const resolved = missing ? colors.faint : (color ?? (band ? bandColor(value) : colors.text));
  return (
    <DisplayText
      {...rest}
      size={size}
      weight={weight}
      color={resolved}
      tracking={0}
      align={align}
      style={style}
    >
      {missing ? placeholder : value.toFixed(decimals)}
    </DisplayText>
  );
}

interface BodyProps extends TextProps {
  size?: number;
  color?: string;
  weight?: 400 | 500 | 600 | 700;
  italic?: boolean;
  align?: TextStyle["textAlign"];
}

const bodyFamily: Record<400 | 500 | 600 | 700, string> = {
  400: fontFamily.body,
  500: fontFamily.bodyMedium,
  600: fontFamily.bodySemibold,
  700: fontFamily.bodyBold,
};

export function BodyText({
  size = type.body,
  color = colors.text,
  weight = 400,
  italic = false,
  align,
  style,
  children,
  ...rest
}: BodyProps) {
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: bodyFamily[weight],
          fontSize: size,
          lineHeight: Math.round(size * 1.45),
          color,
          fontStyle: italic ? "italic" : "normal",
          textAlign: align,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** 10px uppercase column and field labels. */
export function Label({ color = colors.muted, style, children, ...rest }: BodyProps) {
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: fontFamily.body,
          fontSize: type.label,
          lineHeight: 14,
          color,
          textTransform: "uppercase",
          letterSpacing: 0.6,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** 11px secondary line under a title. */
export function Caption(props: BodyProps) {
  return <BodyText size={type.caption} color={colors.muted} {...props} />;
}
