/** 외부 지도/인증 없이 실제 Mapbox+제품 라이더+표시 루프를 검증한다. */
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { browserRideDisplayHost, resolveRideDisplayFps, startRideDisplayLoop, type RideDisplayLoopController } from "../../src/lib/map/rideDisplayLoop";
import { getRiderPreservedDebugState, syncRiderPreservedModels } from "../../src/lib/map/riderPreservedLayer";
import type { RiderGlbModelSpec } from "../../src/lib/riderPrototype/iso2dMarker";
import { applyFollowCameraJumpTo } from "../../src/components/map/rideCameraFollow";
import { MAPBOX_TOKEN } from "../../src/app/env";

const center: [number, number] = [127.035, 37.505];
mapboxgl.accessToken = MAPBOX_TOKEN;
const map = new mapboxgl.Map({ container: "map", center, zoom: 21, pitch: 70, bearing: 0,
  style: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#e5e7eb" } }] },
  antialias: true, attributionControl: false });
let ticks = 0, renders = 0, moving = true, phase = 0, last = performance.now();
let customSpecs: RiderGlbModelSpec[] | null = null;
let specs: RiderGlbModelSpec[] = [];
const status = document.querySelector("#status")!;
const fps = resolveRideDisplayFps(location.search, matchMedia("(pointer: coarse)").matches);
let loop: RideDisplayLoopController | null = null;
map.on("render", () => { renders++; });
map.on("load", () => {
  loop = startRideDisplayLoop(browserRideDisplayHost(map.getContainer()), fps, (now) => {
    ticks++;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (moving) phase += dt * 1.25;
    specs = customSpecs ?? [{ id: "self", kind: "self", lngLat: center, bearingDeg: 90, phaseRev: phase, speedMps: moving ? 5 : 0 }];
    syncRiderPreservedModels(map, specs);
    const c = map.getCenter();
    applyFollowCameraJumpTo(map, { center: [c.lng, c.lat], bearing: map.getBearing(), pitch: map.getPitch(),
      zoom: map.getZoom(), riderLngLat: center, t: now });
    status.textContent = JSON.stringify({ fps, ticks, renders, ...getRiderPreservedDebugState(map) }, null, 2);
  }, () => { last = performance.now(); });
});

const check = {
  state: () => ({ fps, ticks, renders, ...getRiderPreservedDebugState(map) }),
  moving(value: boolean) { moving = value; customSpecs = null; },
  pause(value: boolean) { loop?.setPaused(value); if (value) map.stop(); },
  scene(mode: "near" | "far" | "outside" | "mixed") {
    moving = false;
    const point = (x: number, y: number): [number, number] => map.unproject([x, y]).toArray();
    const spec = (id: string, lngLat: [number, number]): RiderGlbModelSpec => ({ id, kind: "peer", lngLat, bearingDeg: 90, phaseRev: phase });
    if (mode === "near") {
      map.jumpTo({ center, zoom: 22, pitch: 0 });
      customSpecs = [spec("near", center)];
    } else if (mode === "far") {
      map.jumpTo({ center, zoom: 16, pitch: 0 });
      customSpecs = [spec("far", center)];
    } else if (mode === "outside") {
      map.jumpTo({ center, zoom: 22, pitch: 0 });
      customSpecs = [spec("outside", [center[0] + 0.1, center[1]])];
    } else {
      map.jumpTo({ center, zoom: 21, pitch: 80 });
      customSpecs = [spec("near", point(400, 310)), spec("far", point(400, 40))];
    }
    syncRiderPreservedModels(map, customSpecs);
  },
  restore() { customSpecs = null; moving = true; map.jumpTo({ center, zoom: 21, pitch: 70 }); },
};
(window as unknown as { __rideDisplayCheck: typeof check }).__rideDisplayCheck = check;
