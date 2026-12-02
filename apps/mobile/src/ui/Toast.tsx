import { useEffect } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useToastStore } from "../state/toast-store";
import { Pane } from "./Pane";
import { Caption, DisplayText } from "./Text";
import { colors, space } from "./tokens";

/** How long a toast stays, set by reading time, not by work. */
const TOAST_MS = 2600;
/** Clear of the bottom tab bar. */
const ABOVE_TAB_BAR = 76;

/**
 * The toast host (design notes "Toast"): a glass pane with the accent on its
 * left edge that rises from above the tab bar, stays long enough to read, and
 * goes on its own; a tap sends it early. Mounted once in the root layout.
 */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const toast = useToastStore((s) => s.toast);
  const dismiss = useToastStore((s) => s.dismiss);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => dismiss(toast.id), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast, dismiss]);

  if (!toast) return null;
  return (
    <Animated.View
      key={toast.id}
      entering={FadeInDown.duration(220)}
      exiting={FadeOutDown.duration(180)}
      pointerEvents="box-none"
      style={[styles.host, { bottom: insets.bottom + ABOVE_TAB_BAR }]}
    >
      <Pressable
        accessibilityRole="alert"
        accessibilityLabel={`${toast.title}${toast.body ? `. ${toast.body}` : ""}`}
        onPress={() => dismiss(toast.id)}
      >
        <Pane paddingVertical={10} paddingHorizontal={14} leftBorder={colors.accent}>
          <DisplayText size={15} weight={700} numberOfLines={1}>
            {toast.title}
          </DisplayText>
          {toast.body ? <Caption numberOfLines={2}>{toast.body}</Caption> : null}
        </Pane>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    left: space[4],
    right: space[4],
    zIndex: 50,
    elevation: 50,
  },
});
