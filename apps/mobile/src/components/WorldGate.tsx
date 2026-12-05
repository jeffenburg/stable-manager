import { isGameOver } from "@stable/sim";
import { type ReactNode, useEffect } from "react";
import { BackHandler } from "react-native";
import DevScreen from "../app/dev";
import { useWorldStore } from "../state/world-store";
import { FrontDoor } from "./careers/FrontDoor";
import { GameOverScreen } from "./GameOverScreen";

/**
 * Renders its children while a career is open; otherwise the front door
 * (Welcome, the Careers list, the new-career flow, DESIGN.md §14), which also
 * shows the loading state while a world is generated or a save is read. Closing a career unmounts the
 * navigator, so the next one opens on Home.
 */
export function WorldGate({ children }: { children: ReactNode }) {
  const status = useWorldStore((s) => s.status);
  const world = useWorldStore((s) => s.world);
  const seen = useWorldStore((s) => s.gameOverSeen);
  const acknowledge = useWorldStore((s) => s.acknowledgeGameOver);
  const devOpen = useWorldStore((s) => s.devOpen);
  const setDevOpen = useWorldStore((s) => s.setDevOpen);
  // A career opened from the dev screen (Regenerate) closes it: the next front door is the welcome.
  useEffect(() => {
    if (world && devOpen) setDevOpen(false);
  }, [world, devOpen, setDevOpen]);
  // The phone's Back closes the dev screen opened from the front door.
  useEffect(() => {
    if (!devOpen || world) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setDevOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [devOpen, world, setDevOpen]);
  if (world && status === "ready" && isGameOver(world) && !seen) {
    return <GameOverScreen onKeep={acknowledge} />;
  }
  if (world && status === "ready") return <>{children}</>;
  // The dev screen from the front door: no navigator is mounted, so the gate shows it.
  if (devOpen && !world && status !== "loading") return <DevScreen />;
  return <FrontDoor />;
}
