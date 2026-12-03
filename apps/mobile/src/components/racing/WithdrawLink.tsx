import type { Horse } from "@stable/sim";
import { Alert, Pressable, StyleSheet } from "react-native";
import { showToast } from "../../state/toast-store";
import { useWorldStore } from "../../state/world-store";
import { Caption, colors } from "../../ui";

/**
 * "Withdraw <horse>": a quiet text action under one of our runners, allowed
 * until the off (DESIGN.md §7). Asks once; the fee stays paid.
 */
export function WithdrawLink({
  entryId,
  horse,
  raceWords,
  onWithdrawn,
}: {
  entryId: string;
  horse: Horse;
  /** "the Class 5 Handicap at Newmarket on Saturday" */
  raceWords: string;
  onWithdrawn?: () => void;
}) {
  const withdraw = useWorldStore((s) => s.withdraw);
  const confirm = () =>
    Alert.alert(
      `Withdraw ${horse.name}?`,
      `${horse.name} comes out of ${raceWords}. The entry fee stays paid.`,
      [
        { text: "Keep running", style: "cancel" },
        {
          text: "Withdraw",
          style: "destructive",
          onPress: () => {
            const result = withdraw(entryId);
            if (result.ok) {
              showToast(`Withdrawn · ${horse.name}`, raceWords);
              onWithdrawn?.();
            } else {
              showToast(`Could not withdraw ${horse.name}`, result.reason);
            }
          },
        },
      ],
    );
  return (
    <Pressable accessibilityRole="button" onPress={confirm} hitSlop={8} style={styles.link}>
      <Caption color={colors.bad}>Withdraw {horse.name}</Caption>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: "flex-start", paddingVertical: 4, paddingHorizontal: 2 },
});
