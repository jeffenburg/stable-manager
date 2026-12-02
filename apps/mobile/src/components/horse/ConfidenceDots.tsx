import { StyleSheet, View } from "react-native";
import { colors, Label } from "../../ui";

/** "Confidence ●●●○○": how far the yard's estimates have narrowed. */
export function ConfidenceDots({ value }: { value: number }) {
  return (
    <View
      style={styles.row}
      accessibilityLabel={`Confidence ${value} of 5`}
      accessibilityRole="image"
    >
      <Label>Confidence</Label>
      <View style={styles.dots}>
        {[1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={[styles.dot, i <= value && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 2 },
  dots: { flexDirection: "row", gap: 2 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.15)" },
  dotOn: { backgroundColor: colors.accent },
});
