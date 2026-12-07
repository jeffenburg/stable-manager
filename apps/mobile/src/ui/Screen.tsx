import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { ImageBackground, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SCREEN_BACKGROUNDS, type ScreenBackground } from "./assets";
import { colors, gradients, space } from "./tokens";

interface ScreenProps {
  /** Rendered above the scrolling content, outside the scroll view (the player header). */
  header?: ReactNode;
  /** Rendered below the content, outside the scroll view (action buttons). */
  footer?: ReactNode;
  /** When false the content area is a plain flex column (for FlatLists). */
  scroll?: boolean;
  /** Apply the top safe-area inset. Off when a header handles it. */
  topInset?: boolean;
  bottomInset?: boolean;
  /** "light" is Welcome's wash; everything else uses the standard one. */
  wash?: "standard" | "light";
  /** The photo under the wash: the racecourse unless the screen names another. */
  background?: ScreenBackground;
  children?: ReactNode;
}

/**
 * Every screen: the racecourse photo under a darkening wash, then content.
 * The notes anchor the photo at 30% from the top; React Native's cover
 * resize is centred, which reads close enough on a phone.
 */
export function Screen({
  header,
  footer,
  scroll = true,
  topInset = true,
  bottomInset = false,
  wash = "standard",
  background = "course",
  children,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const body = (
    <View
      style={[styles.body, { paddingBottom: bottomInset ? insets.bottom + space[3] : space[3] }]}
    >
      {children}
    </View>
  );
  return (
    <ImageBackground source={SCREEN_BACKGROUNDS[background]} resizeMode="cover" style={styles.root}>
      <LinearGradient
        colors={wash === "light" ? gradients.washLight.colors : gradients.wash.colors}
        locations={wash === "light" ? gradients.washLight.locations : gradients.wash.locations}
        style={StyleSheet.absoluteFill}
      />
      <View style={{ paddingTop: topInset ? insets.top : 0 }}>{header}</View>
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {body}
        </ScrollView>
      ) : (
        <View style={styles.flex}>{body}</View>
      )}
      {footer}
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  body: { flex: 1, paddingHorizontal: space[4], paddingTop: space[3], gap: space[3] },
});
