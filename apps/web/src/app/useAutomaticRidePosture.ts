import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { AutomaticRidePosture, RIDE_POSTURE_SAMPLE_MS } from "../lib/riderPrototype/automaticRidePosture";
import type { CalorieIntensityId } from "../lib/ride/caloriesEstimate";
import type { RiderRidePosture } from "../lib/riderPrototype/riderRidePosture";
import { CADENCE_SPEED_MAX_KMH } from "../lib/sensor/cadenceRideInput";

type Input = {
  status: "idle" | "running" | "paused";
  sensorActive: boolean;
  fitness: CalorieIntensityId | null;
  rpm: number | null;
  speedKmh: number;
};

export function useAutomaticRidePosture({ status, sensorActive, fitness, rpm, speedKmh }: Input) {
  const session = useRef<AutomaticRidePosture | null>(null);
  const posture = useRef<RiderRidePosture>("Ride_Hoods");
  const createSession = useEffectEvent(() => new AutomaticRidePosture(fitness, CADENCE_SPEED_MAX_KMH));
  const sample = useEffectEvent(() => {
    if (status === "running" && sensorActive && session.current) {
      posture.current = session.current.sample(performance.now(), rpm, speedKmh);
    }
  });
  useEffect(() => {
    if (status === "idle") session.current = null;
    else session.current ??= createSession();
    if (status !== "running" || !sensorActive) {
      posture.current = session.current?.suspend() ?? "Ride_Hoods";
      return;
    }
    sample();
    const timer = window.setInterval(() => sample(), RIDE_POSTURE_SAMPLE_MS);
    return () => window.clearInterval(timer);
  }, [status, sensorActive]);
  return useCallback(() => posture.current, []);
}
