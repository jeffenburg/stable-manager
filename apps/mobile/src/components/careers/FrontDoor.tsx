import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useWorldStore } from "../../state/world-store";
import { Caption, colors, DisplayText, Screen, type } from "../../ui";
import { CareersScreen } from "./CareersScreen";
import { NewCareerForm } from "./NewCareerForm";
import { WelcomeScreen } from "./WelcomeScreen";

type View_ = "welcome" | "careers" | "new";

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

  if (status === "loading") {
    const generating = view === "new";
    return (
      <Screen>
        <View style={styles.centre}>
          <ActivityIndicator color={colors.accent} size="large" />
          <DisplayText size={type.headline} weight={800} uppercase tracking={0.02}>
            {generating ? "Generating the world" : "Opening the yard"}
          </DisplayText>
          <Caption>
            {generating ? "1,500 horses, 40 stables, a season of racing." : "Reading the save."}
          </Caption>
        </View>
      </Screen>
    );
  }

  if (view === "new") {
    return <NewCareerForm onBack={() => setView("welcome")} />;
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

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
});
