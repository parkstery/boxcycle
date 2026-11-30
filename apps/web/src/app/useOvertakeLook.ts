import { useEffect, useMemo } from "react";
import { OvertakeLookDetector } from "../lib/riderPrototype/overtakeLook";
import {
  cancelOvertakeLook, lateralSideOfPeer, playOvertakeLook, subscribeOvertakeFrames,
} from "../lib/riderPrototype/overtakeThumbsRuntime";

export function useOvertakeLook(status: "idle" | "running" | "paused", trailId: string, uid: string | undefined): void {
  const idle = status === "idle";
  const detector = useMemo(
    () => trailId && uid && !idle ? new OvertakeLookDetector() : null,
    [trailId, uid, idle],
  );
  useEffect(() => {
    if (status !== "running" || !detector) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const unsubscribe = subscribeOvertakeFrames((frame) => {
      const side = detector.update(frame, (id) => lateralSideOfPeer(id, frame.nowMs));
      if (side && !reducedMotion.matches) playOvertakeLook(side, performance.now());
    });
    reducedMotion.addEventListener("change", cancelOvertakeLook);
    return () => {
      unsubscribe();
      reducedMotion.removeEventListener("change", cancelOvertakeLook);
      detector.suspend();
      cancelOvertakeLook();
    };
  }, [status, detector]);
}
