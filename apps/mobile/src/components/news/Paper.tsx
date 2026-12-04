import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, type TextStyle, View } from "react-native";

/**
 * The paper's look (DESIGN.md §14 "News", brief 6.3b §7; mockup docs/design/news.png): a
 * cream stock panel with a drop shadow between the dark header and footer, a heavy Didone
 * masthead with dateline, issue and going across the top and a double rule beneath,
 * headlines in the same face, body in a Baskerville, kickers in the condensed face in a
 * dark red, hairline rules between pieces, its own tab strip. This look appears nowhere
 * else in the app.
 */

export const PAPER = {
  cream: "#f3ead6",
  creamDeep: "#ebe0c8",
  ink: "#1d1a16",
  body: "#2a2622",
  faint: "#5a5048",
  rule: "#1d1a16",
  hairline: "#cdbf9e",
  kicker: "#7a2e12",
  /** Our runners in the results, the one place the paper uses the app's accent. */
  ours: "#b4530f",
  fonts: {
    mast: "PlayfairDisplay_900Black",
    head: "PlayfairDisplay_700Bold",
    body: "LibreBaskerville_400Regular",
    italic: "LibreBaskerville_400Regular_Italic",
    bold: "LibreBaskerville_700Bold",
    kicker: "BarlowCondensed_700Bold",
  },
} as const;

export type PaperSection = "today" | "column" | "results" | "following" | "archive";
export const PAPER_SECTIONS: ReadonlyArray<{ key: PaperSection; label: string }> = [
  { key: "today", label: "Today" },
  { key: "column", label: "Column" },
  { key: "results", label: "Results" },
  { key: "following", label: "Following" },
  { key: "archive", label: "Archive" },
];

export function Paper({
  dateline,
  issue,
  going,
  section,
  onSection,
  footerLeft,
  onFooterLeft,
  children,
}: {
  dateline: string;
  issue: number;
  going: string;
  section: PaperSection;
  onSection: (s: PaperSection) => void;
  footerLeft?: string;
  onFooterLeft?: () => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.paper}>
      <LinearGradient colors={[PAPER.cream, PAPER.creamDeep]} style={StyleSheet.absoluteFill} />
      <View style={styles.mastWrap}>
        <View style={styles.dateline}>
          <Kicker muted>{dateline}</Kicker>
          <Kicker muted>No. {issue.toLocaleString("en-GB")}</Kicker>
          <Kicker muted>{going}</Kicker>
        </View>
        <Text style={styles.mast} numberOfLines={1} adjustsFontSizeToFit>
          The Sporting Gallop
        </Text>
        <Text style={styles.strap}>Racing's daily, since 1869 · Newmarket</Text>
      </View>
      <View style={styles.rule2} />
      <View style={styles.tabs}>
        {PAPER_SECTIONS.map((s) => (
          <Pressable
            key={s.key}
            accessibilityRole="button"
            accessibilityState={{ selected: section === s.key }}
            onPress={() => onSection(s.key)}
            style={[styles.tab, section === s.key && styles.tabOn]}
          >
            <Text style={[styles.tabText, section === s.key && styles.tabTextOn]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {children}
      </ScrollView>
      <View style={styles.footer}>
        {footerLeft && onFooterLeft ? (
          <Pressable accessibilityRole="button" onPress={onFooterLeft} hitSlop={8}>
            <Text style={styles.footText}>{footerLeft} ›</Text>
          </Pressable>
        ) : (
          <Text style={styles.footText}> </Text>
        )}
        <Text style={styles.footText}>Printed in Newmarket · 2d</Text>
      </View>
    </View>
  );
}

/** The condensed red label over a piece. */
export function Kicker({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[styles.kicker, muted && styles.kickerMuted]}>{children}</Text>;
}

export function Headline({ children, size = 22 }: { children: ReactNode; size?: number }) {
  return (
    <Text style={[styles.head, { fontSize: size, lineHeight: Math.round(size * 1.1) }]}>
      {children}
    </Text>
  );
}

export function Body({
  children,
  size = 12,
  style,
}: {
  children: ReactNode;
  size?: number;
  style?: TextStyle;
}) {
  return (
    <Text style={[styles.bodyText, { fontSize: size, lineHeight: Math.round(size * 1.5) }, style]}>
      {children}
    </Text>
  );
}

export function Byline({ children }: { children: ReactNode }) {
  return <Text style={styles.byline}>{children}</Text>;
}

export function Rule() {
  return <View style={styles.rule} />;
}

export function Hairline() {
  return <View style={styles.hairline} />;
}

const styles = StyleSheet.create({
  paper: {
    flex: 1,
    marginHorizontal: 12,
    marginTop: 12,
    borderRadius: 3,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  mastWrap: { paddingTop: 12, paddingHorizontal: 14, paddingBottom: 6, alignItems: "center" },
  dateline: { alignSelf: "stretch", flexDirection: "row", justifyContent: "space-between" },
  mast: {
    fontFamily: PAPER.fonts.mast,
    fontSize: 40,
    lineHeight: 44,
    color: PAPER.ink,
    letterSpacing: 0.8,
    marginTop: 6,
  },
  strap: {
    fontFamily: PAPER.fonts.italic,
    fontSize: 11,
    color: PAPER.faint,
    marginTop: 4,
  },
  rule2: {
    marginHorizontal: 14,
    marginTop: 4,
    height: 3,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: PAPER.rule,
  },
  tabs: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: PAPER.rule,
  },
  tab: {
    height: 38,
    justifyContent: "center",
    paddingHorizontal: 2,
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  tabOn: { borderBottomColor: PAPER.ink },
  tabText: {
    fontFamily: PAPER.fonts.kicker,
    fontSize: 15,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: PAPER.faint,
  },
  tabTextOn: { color: PAPER.ink },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12 },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopColor: PAPER.hairline,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footText: { fontFamily: PAPER.fonts.italic, fontSize: 10, color: PAPER.faint },
  kicker: {
    fontFamily: PAPER.fonts.kicker,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    color: PAPER.kicker,
  },
  kickerMuted: { color: PAPER.faint },
  head: { fontFamily: PAPER.fonts.head, color: PAPER.ink, marginTop: 3 },
  bodyText: { fontFamily: PAPER.fonts.body, color: PAPER.body },
  byline: { fontFamily: PAPER.fonts.italic, fontSize: 11, color: PAPER.faint, marginTop: 3 },
  rule: { height: 1, backgroundColor: PAPER.rule, marginVertical: 10 },
  hairline: { height: 1, backgroundColor: PAPER.hairline, marginVertical: 8 },
});
