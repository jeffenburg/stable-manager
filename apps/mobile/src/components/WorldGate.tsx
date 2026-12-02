import type { ReactNode } from "react";
import { useWorldStore } from "../state/world-store";
import { CareersScreen } from "./careers/CareersScreen";

/**
 * Renders its children while a career is open; otherwise the Careers screen
 * (DESIGN.md §14 "Careers screen"), which also shows the loading state while
 * a world is generated or a save is read. Closing a career unmounts the
 * navigator, so the next one opens on Home.
 */
export function WorldGate({ children }: { children: ReactNode }) {
  const status = useWorldStore((s) => s.status);
  const world = useWorldStore((s) => s.world);
  if (world && status === "ready") return <>{children}</>;
  return <CareersScreen />;
}
