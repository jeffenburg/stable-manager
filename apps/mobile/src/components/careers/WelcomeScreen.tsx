import Constants from "expo-constants";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatShortDate } from "../../lib/format";
import { type CareerRow, lastPlayedWords } from "../../lib/saves";
import { BodyText, Button, Caption, colors, DisplayText, Screen, shadow } from "../../ui";

/**
 * Welcome (DESIGN.md §14 "New career flow"): the first screen on every cold
 * start. The course under the lighter wash, the eyebrow, the title, one line
 * of promise, New career and Continue · <last stable>, then the meta line.
 */
export function WelcomeScreen({
  last,
  count,
  now,
  onNew,
  onContinue,
}: {
  /** The most recently played career, if any. */
  last: CareerRow | null;
  /** How many careers are saved. */
  count: number;
  now: string;
  onNew: () => void;
  onContinue: () => void;
}) {
  const insets = useSafeAreaInsets();
  const version = Constants.expoConfig?.version ?? "dev";
  return (
    <Screen wash="light" scroll={false} topInset={false}>
      <View style={styles.spacer} />
      <View style={styles.titleBlock}>
        {/* Room for the game crest when the artwork lands: a 96 px square, empty for now. */}
        <View style={styles.logoSlot} accessibilityElementsHidden />
        <DisplayText size={16} weight={700} uppercase tracking={0.18} color={colors.accent}>
          A racing life
        </DisplayText>
        <DisplayText size={64} weight={800} uppercase tracking={0.01} style={styles.title}>
          {"Stable\nManager"}
        </DisplayText>
        <BodyText color={colors.textSoft} style={[styles.promise, shadow.text]}>
          Twelve boxes, a rented yard and a licence. Everything else you have to earn.
        </BodyText>
      </View>
      <View style={styles.buttons}>
        <Button label="New career" height={52} onPress={onNew} />
        {last ? (
          <Button
            label={`Continue · ${last.name}`}
            variant="secondary"
            height={52}
            onPress={onContinue}
            accessibilityLabel={
              count > 1 ? `Continue, ${count} careers saved` : `Continue ${last.name}`
            }
          />
        ) : null}
      </View>
      <View style={[styles.meta, { paddingBottom: Math.max(insets.bottom, 18) }]}>
        <Caption style={shadow.text}>
          {last
            ? `Last played ${lastPlayedWords(last.updated_at, now)} · ${formatShortDate(last.current_date)}${count > 1 ? ` · ${count} careers` : ""}`
            : "No careers on this phone yet"}
        </Caption>
        <Caption style={shadow.text}>v{version}</Caption>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  spacer: { flex: 1 },
  titleBlock: { paddingHorizontal: 8, gap: 6 },
  logoSlot: { width: 96, height: 96, marginBottom: 14 },
  title: {
    lineHeight: 58,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  promise: { maxWidth: 300, marginTop: 6 },
  buttons: { gap: 10, paddingHorizontal: 8, marginTop: 28 },
  meta: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    marginTop: 18,
  },
});
