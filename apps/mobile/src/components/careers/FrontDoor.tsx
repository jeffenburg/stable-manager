import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useWorldStore } from "../../state/world-store";
import { BodyText, Caption, colors, DisplayText, Label, Pane, Screen, space, type } from "../../ui";
import { CareersScreen } from "./CareersScreen";
import { CatalogueScreen } from "./CatalogueScreen";
import { HowYouStartScreen } from "./HowYouStartScreen";
import { WelcomeScreen } from "./WelcomeScreen";
import { WhoYouAreScreen } from "./WhoYouAreScreen";

type View_ = "welcome" | "careers" | "new" | "catalogue" | "lot";

/**
 * Everything before a career is open (DESIGN.md §14 "New career flow"):
 * Welcome first, the Careers list behind Continue when there is more than one
 * save, the new-career flow behind New career, and the loading state while a
 * world is generated or a save is read.
 */
export function FrontDoor() {
  const status = useWorldStore((s) => s.status);
  const careers = useWorldStore((s) => s.careers);
  const openError = useWorldStore((s) => s.openError);
  const refreshCareers = useWorldStore((s) => s.refreshCareers);
  const openCareer = useWorldStore((s) => s.openCareer);
  const clearOpenError = useWorldStore((s) => s.clearOpenError);
  const abandonStart = useWorldStore((s) => s.abandonStart);
  const [view, setView] = useState<View_>("welcome");
  const [now, setNow] = useState(() => new Date().toISOString());

  useEffect(() => {
    if (status === "idle") {
      setNow(new Date().toISOString());
      void refreshCareers();
    }
  }, [status, refreshCareers]);

  // A save that would not open sends the player to the list, where the reason is shown.
  useEffect(() => {
    if (openError) setView("careers");
  }, [openError]);

  if (status === "starting") {
    if (view === "lot") {
      return (
        <Screen>
          <Pane padding={14} contentStyle={styles.buildContent}>
            <Label>In the ring</Label>
            <BodyText>The lot screen opens in the next step.</BodyText>
            <Caption>Back to the catalogue for now.</Caption>
          </Pane>
          <Pressable accessibilityRole="button" onPress={() => setView("catalogue")} hitSlop={8}>
            <DisplayText size={16} weight={700} color={colors.accent}>
              ‹ Back
            </DisplayText>
          </Pressable>
        </Screen>
      );
    }
    if (view === "catalogue") {
      return <CatalogueScreen onBack={() => setView("new")} onOpenLot={() => setView("lot")} />;
    }
    return (
      <HowYouStartScreen
        onBack={() => {
          abandonStart();
          setView("new");
        }}
        onCatalogue={() => setView("catalogue")}
      />
    );
  }

  if (status === "loading") {
    if (view === "new" || view === "catalogue" || view === "lot") return <BuildOverlay />;
    return (
      <Screen>
        <View style={styles.centre}>
          <ActivityIndicator color={colors.accent} size="large" />
          <DisplayText size={type.headline} weight={800} uppercase tracking={0.02}>
            Opening the yard
          </DisplayText>
          <Caption>Reading the save.</Caption>
        </View>
      </Screen>
    );
  }

  if (view === "new") {
    return <WhoYouAreScreen onBack={() => setView("welcome")} />;
  }

  if (view === "careers") {
    return (
      <CareersScreen
        now={now}
        onBack={() => {
          clearOpenError();
          setView("welcome");
        }}
        onNew={() => {
          clearOpenError();
          setView("new");
        }}
      />
    );
  }

  const last = careers?.[0] ?? null;
  return (
    <WelcomeScreen
      last={last}
      count={careers?.length ?? 0}
      now={now}
      onNew={() => setView("new")}
      onContinue={() => {
        if (careers && careers.length === 1 && last) void openCareer(last.id);
        else setView("careers");
      }}
    />
  );
}

const BUILD_LINES = [
  "Foaling 1,500 horses and naming them",
  "Opening 40 yards and hiring their people",
  "Drawing up a season of racing",
  "Registering your silks",
  "Opening the sales catalogue",
] as const;
const BUILD_LINE_MS = 320;

/** The day-tick overlay's look for the build: the date rolls, the lines land one by one. */
function BuildOverlay() {
  const [shown, setShown] = useState(1);
  useEffect(() => {
    if (shown >= BUILD_LINES.length) return;
    const t = setTimeout(() => setShown(shown + 1), BUILD_LINE_MS);
    return () => clearTimeout(t);
  }, [shown]);
  return (
    <Screen scroll={false}>
      <View style={styles.centre}>
        <Pane padding={16} contentStyle={styles.buildContent}>
          <Label>New career</Label>
          <DisplayText size={type.screenTitle} weight={800} uppercase tracking={0.01}>
            Building the world
          </DisplayText>
          <View style={styles.buildLines}>
            {BUILD_LINES.slice(0, shown).map((line, i) => (
              <BodyText
                key={line}
                size={type.row}
                color={i === shown - 1 ? colors.text : colors.textSoft}
              >
                {line}
              </BodyText>
            ))}
          </View>
          <Caption>About a second.</Caption>
        </Pane>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, justifyContent: "center", gap: 10 },
  buildContent: { gap: space[2] },
  buildLines: { minHeight: 96, gap: 4, marginTop: space[1] },
});
