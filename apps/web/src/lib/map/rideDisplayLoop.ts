/** 표시 전용 주기. 센서·주행 저장·네트워크 타이머에는 적용하지 않는다. */
export function shouldPauseRideDisplay(session: "running" | "paused" | null | undefined, staging: boolean): boolean {
  // App은 시작 전 모델/카메라 준비 중에도 paused를 전달한다. 그때는 표시가 필요하다.
  return session === "paused" && !staging;
}

export function resolveRideDisplayFps(search: string, coarsePointer: boolean): number {
  const requested = new URLSearchParams(search).get("ridefps");
  if (requested === "30" || requested === "60") return Number(requested);
  return coarsePointer ? 30 : 60;
}

export interface RideDisplayLoopHost {
  request(callback: (now: number) => void): number;
  cancel(id: number): void;
  hidden(): boolean;
  onVisibility(callback: () => void): () => void;
  onViewport(callback: (visible: boolean) => void): () => void;
}

export type RideDisplayLoopController = (() => void) & { setPaused(paused: boolean): void };

/** 주기 누적 오차 없이 60/90/120 Hz 화면에서 같은 표시 횟수를 유지한다. */
export function startRideDisplayLoop(
  host: RideDisplayLoopHost,
  fps: number,
  tick: (now: number) => void,
  resume: () => void,
  initialPaused = false,
): RideDisplayLoopController {
  const interval = 1000 / fps;
  let lastDue: number | null = null;
  let frame: number | null = null;
  let inViewport = true;
  let disposed = false;
  let paused = initialPaused;
  const active = () => !disposed && !paused && !host.hidden() && inViewport;
  const schedule = () => {
    if (active() && frame == null) frame = host.request(run);
  };
  const run = (now: number) => {
    frame = null;
    if (!active()) return;
    try {
      const elapsed = lastDue == null ? interval : now - lastDue;
      if (elapsed + 0.1 >= interval) {
        lastDue = lastDue == null || elapsed > interval * 2
          ? now : lastDue + interval;
        tick(now);
      }
    } finally {
      // 한 프레임의 예외로 표시 루프가 영구 정지하지 않는다.
      schedule();
    }
  };
  const visibilityChanged = () => {
    if (!active()) {
      if (frame != null) host.cancel(frame);
      frame = null;
      lastDue = null;
    } else if (frame == null) {
      lastDue = null;
      resume();
      schedule();
    }
  };
  const offVisibility = host.onVisibility(visibilityChanged);
  const offViewport = host.onViewport((visible) => {
    inViewport = visible;
    visibilityChanged();
  });
  visibilityChanged();
  const dispose = () => {
    disposed = true;
    if (frame != null) host.cancel(frame);
    frame = null;
    offVisibility();
    offViewport();
  };
  return Object.assign(dispose, {
    setPaused(value: boolean) {
      if (paused === value) return;
      paused = value;
      visibilityChanged();
    },
  });
}

export function browserRideDisplayHost(element: HTMLElement): RideDisplayLoopHost {
  return {
    request: (callback) => requestAnimationFrame(callback),
    cancel: (id) => cancelAnimationFrame(id),
    hidden: () => document.hidden,
    onVisibility: (callback) => {
      document.addEventListener("visibilitychange", callback);
      return () => document.removeEventListener("visibilitychange", callback);
    },
    onViewport: (callback) => {
      if (typeof IntersectionObserver === "undefined") return () => {};
      const observer = new IntersectionObserver(([entry]) => {
        if (entry) callback(entry.isIntersecting);
      });
      observer.observe(element);
      return () => observer.disconnect();
    },
  };
}
