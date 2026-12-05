import type { SaleLot } from "@stable/sim";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, StyleSheet, View } from "react-native";
import { useWorldStore } from "../../state/world-store";
import { BodyText, Caption, colors, DisplayText, Label, Pane, Screen, space, type } from "../../ui";
import { CareersScreen } from "./CareersScreen";
import { CatalogueScreen } from "./CatalogueScreen";
import { LotScreen } from "./LotScreen";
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
  const setDevOpen = useWorldStore((s) => s.setDevOpen);
  const openCareer = useWorldStore((s) => s.openCareer);
  const clearOpenError = useWorldStore((s) => s.clearOpenError);
  const abandonStart = useWorldStore((s) => s.abandonStart);
  const [view, setView] = useState<View_>("welcome");
  const [openLot, setOpenLot] = useState<SaleLot | null>(null);
  const [now, setNow] = useState(() => new Date().toISOString());

  useEffect(() => {
    if (status === "idle") {
      setNow(new Date().toISOString());
      void refreshCareers();
    }
  }, [status, refreshCareers]);

  // The phone's Back (5 Dec 2026: with no navigator here it closed the app): each screen's
  // own back; the catalogue asks first, since going back drops the new world and its sale.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (status === "loading") return true;
      if (status === "starting") {
        if (view === "lot") {
          setView("catalogue");
          return true;
        }
        Alert.alert(
          "Leave the sale?",
          "Going back drops this world and the sale; you start again from who you are.",
          [
            { text: "Stay", style: "cancel" },
            {
              text: "Go back",
              style: "destructive",
              onPress: () => {
                abandonStart();
                setView("new");
              },
            },
          ],
        );
        return true;
      }
      if (view === "new" || view === "careers") {
        clearOpenError();
        setView("welcome");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [status, view, abandonStart, clearOpenError]);

  // A save that would not open sends the player to the list, where the reason is shown.
  useEffect(() => {
    if (openError) setView("careers");
  }, [openError]);

  if (status === "starting") {
    if (view === "lot" && openLot) {
      return <LotScreen lot={openLot} onBack={() => setView("catalogue")} />;
    }
    // Every career starts at the sales (4 Dec 2026): the choice of start is retired, and
    // owners will come to the yard as its reputation grows, later. Back drops the world.
    return (
      <CatalogueScreen
        onBack={() => {
          abandonStart();
          setView("new");
        }}
        onOpenLot={(lot) => {
          setOpenLot(lot);
          setView("lot");
        }}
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
      onDev={() => setDevOpen(true)}
    />
  );
}

const BUILD_LINES = [
  "Foaling 3,000 horses and naming them",
  "Opening 64 yards and hiring their people",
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
