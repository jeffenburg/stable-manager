import type { ReactNode } from "react";
import { useWorldStore } from "../state/world-store";
import { FrontDoor } from "./careers/FrontDoor";

/**
 * Renders its children while a career is open; otherwise the front door
 * (Welcome, the Careers list, the new-career flow, DESIGN.md §14), which also
 * shows the loading state while a world is generated or a save is read. Closing a career unmounts the
 * navigator, so the next one opens on Home.
 */
export function WorldGate({ children }: { children: ReactNode }) {
  const status = useWorldStore((s) => s.status);
  const world = useWorldStore((s) => s.world);
  if (world && status === "ready") return <>{children}</>;
  return <FrontDoor />;
}
