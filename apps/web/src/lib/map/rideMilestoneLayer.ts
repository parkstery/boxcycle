import mapboxgl, { type CustomLayerInterface, type Map as MapboxMap } from "mapbox-gl";
import {
  AnimationMixer, BoxGeometry, Camera, CanvasTexture, DoubleSide, ExtrudeGeometry, Group, HemisphereLight, InstancedMesh, Object3D, Color,
  LoopOnce, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, Shape,
  SkinnedMesh, SRGBColorSpace, Vector3, WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import {
  getPointOnRouteByDistance, headingAtRouteDistanceMeters, lineStringLengthMeters, offsetLngLatByBearingMeters,
  offsetLngLatLateral,
  type LineStringGeometry,
} from "../geo/geo";
import { rideDistanceAlongRoute } from "../geo/routeProgressMath";
import type { RideMilestone } from "../route/rideMilestones";
import { preservedRiderAssetUrl, resolvePreservedRiderModel } from "../riderPrototype/config";
import { disposeRiderObject } from "../riderPrototype/preservedRiderRig";
import { resolveBeforeIdByRank } from "./layerOrder";
import { readMilestoneRoads, resolveMilestoneSides, resolveMilestoneRoadWidth, RIDE_MILESTONE_GUIDE_OFFSETS_M } from "./rideMilestonePlacement";

const LAYER_ID = "boxcycle-ride-milestones";
const PULSE_MS = 1150;
const DEG_TO_RAD = Math.PI / 180;
const APPROACH_PULSE_M = 28;
const ROAD_MARK_WIDTH_M = 4.6;
const CROSSING_LINE_WIDTH_M = 10;
const CROSSING_LINE_COLOR = 0x8600ff;
const FLAG_HEIGHT_M = 2.65;
const GUIDE_VISIBLE_M = -RIDE_MILESTONE_GUIDE_OFFSETS_M[0] + 30;
const ARCH_HALF_WIDTH_M = 3.5;
const ARCH_SHOULDER_HEIGHT_M = 4.02;
const CONFETTI_MS = 1900;
const IVORY = 0xfff2d5;
const NAVY = 0x142238;
const EDGE = 0x475e79;
const TEAL = "#38cddd";
const GOLD = "#ffc35a";
const CHECKPOINTS = { "¼": "1/4", HALF: "HALF", "¾": "3/4" } as const;
const CELEBRATION_COLORS = [NAVY, IVORY, 0xffc35a];

function milestoneColor(label: RideMilestone["label"]) {
  return label === "HALF" || label === "FINISH" ? GOLD : TEAL;
}

type MilestonePlacement = {
  roadWidth: number;
  sides: ReturnType<typeof resolveMilestoneSides>;
  guides: RideMilestone[];
  retryNearGate: boolean;
};

export type RideMilestonePresentation = {
  route?: { geometry: LineStringGeometry; distanceM: number };
  guides?: readonly RideMilestone[];
  next?: { gate: RideMilestone; remainingM: number };
  crossing?: { gate: RideMilestone; startedAt: number };
  arrival?: { gate: RideMilestone; startedAt: number };
};

function addBox(group: Group, material: MeshBasicMaterial, size: [number, number, number], pos: [number, number, number]) {
  const mesh = new Mesh(new BoxGeometry(...size), material);
  mesh.position.set(...pos);
  group.add(mesh);
  return mesh;
}

function paintTexture(width: number, height: number, paint: (pen: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (pen) paint(pen);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function addRoadPaint(surface: Group, material: MeshBasicMaterial, width: number, length: number, forward: number, across: number) {
  const mesh = new Mesh(new PlaneGeometry(width, length), material);
  mesh.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  mesh.position.set(forward, 0.16, across);
  surface.add(mesh);
  return mesh;
}

function addSignFace(group: Group, texture: CanvasTexture, width: number, height: number, pos: [number, number, number]) {
  const face = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture }));
  face.position.set(...pos);
  face.rotation.y = -Math.PI / 2;
  group.add(face);
}

function addFrame(group: Group, profile: [number, number][], depth: number, bevel: number, faceColor: number) {
  const shape = new Shape();
  shape.moveTo(...profile[0]);
  for (const point of profile.slice(1)) shape.lineTo(...point);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1,
  });
  geometry.translate(0, 0, bevel - depth / 2);
  geometry.rotateY(-Math.PI / 2);
  group.add(new Mesh(geometry, [
    new MeshBasicMaterial({ color: faceColor }),
    new MeshBasicMaterial({ color: EDGE }),
  ]));
}

function addCrossingLine(surface: Group, length: number) {
  addRoadPaint(surface, new MeshBasicMaterial({ color: CROSSING_LINE_COLOR }), CROSSING_LINE_WIDTH_M, length, 0, 0);
}

function addFinishChecker(surface: Group) {
  const material = new MeshBasicMaterial({ map: paintTexture(512, 128, (pen) => {
    pen.fillStyle = "#101c2d";
    pen.fillRect(0, 0, 512, 128);
    pen.fillStyle = "#fff2d5";
    pen.fillRect(4, 10, 504, 108);
    pen.fillStyle = "#142238";
    for (let row = 0; row < 2; row++) {
      for (let col = row; col < 14; col += 2) {
        const cell = 500 / 14;
        pen.fillRect(6 + col * cell, 16 + row * 48, Math.ceil(cell), 48);
      }
    }
  }) });
  const checker = addRoadPaint(surface, material, 1, 0.82, 0, 0);
  checker.position.y = 0.18;
  return checker;
}

function buildRoadMilestone(key: keyof typeof CHECKPOINTS) {
  const half = key === "HALF";
  const color = milestoneColor(key);
  const group = new Group();
  const surface = new Group();
  group.add(surface);
  addCrossingLine(surface, 0.75);
  const metal = new MeshBasicMaterial({ color: NAVY });
  const flagTexture = paintTexture(192, 400, (pen) => {
    const outline = new Path2D();
    outline.moveTo(6, 392);
    outline.lineTo(6, 100);
    outline.bezierCurveTo(6, 41, 66, 9, 185, 6);
    outline.lineTo(185, 304);
    outline.closePath();
    pen.save();
    pen.clip(outline);
    pen.fillStyle = "#142238";
    pen.fillRect(0, 0, 192, 400);
    pen.fillStyle = color;
    pen.beginPath();
    pen.moveTo(0, 332);
    pen.lineTo(192, 237);
    pen.lineTo(192, 387);
    pen.lineTo(0, 400);
    pen.fill();
    pen.strokeStyle = "#fff2d5";
    pen.lineWidth = 7;
    pen.beginPath();
    pen.moveTo(0, 332);
    pen.lineTo(192, 237);
    pen.stroke();
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `850 ${half ? 59 : 88}px system-ui`;
    pen.fillStyle = "#fff2d5";
    pen.fillText(CHECKPOINTS[key], 97, 163, 163);
    pen.restore();
    pen.strokeStyle = "#fff2d5";
    pen.lineWidth = 5;
    pen.stroke(outline);
  });
  const material = new MeshBasicMaterial({ map: flagTexture, alphaTest: 0.35, side: DoubleSide });
  const flags = Array.from({ length: half ? 2 : 1 }, () => {
    const edge = new Group();
    const stand = new Group();
    addBox(stand, metal, [0.32, 0.09, 0.25], [0, 0.045, -0.38]);
    addBox(stand, metal, [0.075, FLAG_HEIGHT_M, 0.075], [0, FLAG_HEIGHT_M / 2, -0.41]);
    const flag = new Mesh(new PlaneGeometry(0.92, FLAG_HEIGHT_M - 0.20), material);
    flag.position.set(-0.046, 1.43, 0);
    flag.rotation.y = -Math.PI / 2;
    edge.add(stand, flag);
    group.add(edge);
    return { edge, stand };
  });
  return { group, surface, flags };
}

function buildFinish() {
  const group = new Group();
  const surface = new Group();
  const header = new Group();
  group.add(surface, header);
  addCrossingLine(surface, 1.32);
  const checker = addFinishChecker(surface);
  const gold = new MeshBasicMaterial({ color: GOLD });
  const navy = new MeshBasicMaterial({ color: NAVY });
  addFrame(header, [
    [-3.14, 3.86], [-3.14, 4.34], [-2.38, 4.98], [2.38, 4.98],
    [3.14, 4.34], [3.14, 3.86], [2.76, 4.06], [-2.76, 4.06],
  ], 0.49, 0.035, 0xffc35a);
  const face = new Group();
  face.position.x = -0.035;
  header.add(face);
  addFrame(face, [
    [-2.99, 3.99], [-2.99, 4.30], [-2.34, 4.84], [2.34, 4.84],
    [2.99, 4.30], [2.99, 3.99], [2.72, 4.19], [-2.72, 4.19],
  ], 0.48, 0.018, NAVY);
  const title = paintTexture(640, 100, (pen) => {
    pen.fillStyle = "#142238";
    pen.fillRect(0, 0, 640, 100);
    pen.fillStyle = "#fff2d5";
    for (const left of [51, 535]) {
      for (let row = 0; row < 2; row++) {
        for (let col = row % 2; col < 4; col += 2) pen.fillRect(left + col * 15, 35 + row * 15, 15, 15);
      }
    }
    pen.font = "850 75px system-ui";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText("FINISH", 320, 51);
  });
  addSignFace(header, title, 4.74, 0.62, [-0.28, 4.50, 0]);
  const sides = [-1, 1].map(() => ({
    foot: addBox(group, navy, [0.76, 0.12, 0.86], [0, 0, 0]),
    leg: addBox(group, gold, [0.46, 1, 0.72], [0, 0, 0]),
    face: addBox(group, navy, [0.024, 1, 0.57], [-0.237, 0, 0]),
  }));
  const confetti = new InstancedMesh(new BoxGeometry(0.13, 0.024, 0.13), new MeshBasicMaterial({ color: 0xffffff }), 30);
  const piece = new Object3D();
  for (let i = 0; i < confetti.count; i++) confetti.setColorAt(i, new Color(CELEBRATION_COLORS[i % CELEBRATION_COLORS.length]));
  confetti.visible = false;
  confetti.frustumCulled = false;
  group.add(confetti);
  return { group, surface, checker, header, sides, confetti, piece };
}

function buildRoadGuide() {
  const group = new Group();
  const materials = [TEAL, GOLD].map((color) => new MeshBasicMaterial({
    alphaTest: 0.35,
    map: paintTexture(128, 96, (pen) => {
      pen.beginPath();
      pen.moveTo(64, 10);
      pen.lineTo(118, 81);
      pen.lineTo(95, 81);
      pen.lineTo(64, 44);
      pen.lineTo(33, 81);
      pen.lineTo(10, 81);
      pen.closePath();
      pen.lineJoin = "round";
      pen.strokeStyle = "#101c2d";
      pen.lineWidth = 12;
      pen.stroke();
      pen.strokeStyle = "#fff2d5";
      pen.lineWidth = 6;
      pen.stroke();
      pen.fillStyle = color;
      pen.fill();
    }),
  }));
  const chevron = addRoadPaint(group, materials[0], 1, 1.42, 0, 0);
  chevron.position.y = 0.18;
  return { group, chevron, materials };
}

function buildRoadWave() {
  const group = new Group();
  const material = new MeshBasicMaterial({
    map: paintTexture(128, 64, (pen) => {
      const across = pen.createLinearGradient(0, 0, 128, 0);
      across.addColorStop(0, "transparent");
      across.addColorStop(0.18, "white");
      across.addColorStop(0.82, "white");
      across.addColorStop(1, "transparent");
      pen.fillStyle = across;
      pen.fillRect(0, 0, 128, 64);
      pen.globalCompositeOperation = "destination-in";
      const sweep = pen.createLinearGradient(0, 0, 0, 64);
      sweep.addColorStop(0, "transparent");
      sweep.addColorStop(0.58, "rgba(255,255,255,0.36)");
      sweep.addColorStop(0.75, "white");
      sweep.addColorStop(1, "transparent");
      pen.fillStyle = sweep;
      pen.fillRect(0, 0, 128, 64);
    }),
    transparent: true,
    depthWrite: false,
  });
  const band = addRoadPaint(group, material, ROAD_MARK_WIDTH_M, 1.35, 0, 0);
  band.position.y = 0.21;
  return { group, band, material };
}

/** The map owns the GL context. This layer owns only its renderer and meshes. */
export class RideMilestoneLayer implements CustomLayerInterface {
  readonly id = LAYER_ID;
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;
  private scene = new Scene();
  private camera = new Camera();
  private matrix = new Matrix4();
  private axis = new Matrix4().makeRotationX(Math.PI / 2);
  private yaw = new Matrix4();
  private scale = new Vector3();
  private marker: mapboxgl.Marker | null = null;
  private markerElement: HTMLDivElement | null = null;
  private markerGate: RideMilestone | null = null;
  private checkpoints = {
    "¼": buildRoadMilestone("¼"),
    HALF: buildRoadMilestone("HALF"),
    "¾": buildRoadMilestone("¾"),
  };
  private finish = buildFinish();
  private wave = buildRoadWave();
  private guide = buildRoadGuide();
  private placement = new WeakMap<RideMilestone, MilestonePlacement>();
  private renderer: WebGLRenderer | null = null;
  private frame: RideMilestonePresentation = {};
  private reducedMotion = false;
  private riderLoadStarted = false;
  private disposed = false;
  private rider: { group: Group; mixer: AnimationMixer; duration: number } | null = null;
  private framedArrival: number | null = null;
  private map: MapboxMap;

  constructor(map: MapboxMap) {
    this.map = map;
    for (const { group } of [...Object.values(this.checkpoints), this.finish, this.wave, this.guide]) {
      group.visible = false;
      this.scene.add(group);
    }
    this.scene.add(new HemisphereLight(0xfff7e8, 0x7a746a, 2.6));
    map.on("style.load", this.refreshStyle);
    map.on("idle", this.attach);
    map.on("zoomend", this.syncApproach);
  }

  onAdd(_map: MapboxMap, gl: WebGL2RenderingContext) {
    try {
      this.renderer = new WebGLRenderer({ canvas: this.map.getCanvas(), context: gl });
      this.renderer.autoClear = false;
    } catch {
      // Keep the distance marker available if the renderer cannot use the map context.
    }
    this.syncApproach();
  }

  onRemove() {
    this.renderer?.dispose();
    this.renderer = null;
    this.syncApproach();
  }

  private attach = () => {
    if (this.disposed || !this.map.style || this.map.getLayer(this.id)) return;
    if (!this.frame.next && !this.frame.crossing && !this.frame.arrival && !this.frame.guides?.length) return;
    try {
      if (this.map.getStyle().layers?.length) this.map.addLayer(this, resolveBeforeIdByRank(this.map, this.id));
    } catch {
      // A style replacement can temporarily reject addLayer. Retry on style.load/idle.
    }
  };

  private refreshStyle = () => {
    this.placement = new WeakMap();
    this.attach();
  };

  private getPlacement(gate: RideMilestone, remainingM: number) {
    const cached = this.placement.get(gate);
    if (cached && (!cached.retryNearGate || remainingM > 40)) return cached;
    const route = this.frame.route;
    const routePoints = [];
    if (route) {
      const length = lineStringLengthMeters(route.geometry);
      const at = rideDistanceAlongRoute(gate.distanceM, route.distanceM, length);
      for (let delta = -15; delta <= 15; delta += 3) {
        const distance = Math.max(0, Math.min(length, at + delta));
        const point = getPointOnRouteByDistance(route.geometry, distance);
        if (point) routePoints.push(point);
      }
    }
    const footprint = readMilestoneRoads(this.map, gate.position, routePoints);
    const roadWidth = resolveMilestoneRoadWidth(footprint, gate.headingDeg);
    const placement: MilestonePlacement = {
      roadWidth,
      sides: resolveMilestoneSides(footprint, gate.headingDeg, roadWidth, gate.label),
      guides: RIDE_MILESTONE_GUIDE_OFFSETS_M.flatMap((distance) => this.routePose(gate, distance) ?? []),
      retryNearGate: remainingM > 40,
    };
    this.placement.set(gate, placement);
    return placement;
  }

  update(frame: RideMilestonePresentation, reducedMotion: boolean) {
    if (!frame.next && !frame.crossing && !frame.arrival && !frame.guides?.length &&
        !this.frame.next && !this.frame.crossing && !this.frame.arrival && !this.frame.guides?.length) return;
    this.frame = frame;
    this.reducedMotion = reducedMotion;
    if (!reducedMotion && (frame.next?.gate.label === "FINISH" || frame.arrival)) this.loadRider();
    this.updateMarker();
    this.attach();
    this.syncApproach();
    if (frame.arrival && this.framedArrival !== frame.arrival.startedAt) {
      this.framedArrival = frame.arrival.startedAt;
      this.frameArrival(frame.arrival.gate);
    }
    this.map.triggerRepaint();
  }

  private syncApproach = () => {
    const container = this.map.getContainer?.();
    if (!container) return;
    const current = this.renderer && this.map.getZoom() >= 6 && (this.frame.arrival ?? this.frame.next)?.gate.label;
    if (current) container.dataset.rideMilestone = current;
    else delete container.dataset.rideMilestone;
  };

  private updateMarker() {
    const gate = this.frame.arrival?.gate ?? this.frame.next?.gate;
    if (gate?.label !== "FINISH") {
      this.marker?.remove();
      this.marker = null;
      this.markerElement = null;
      this.markerGate = null;
      return;
    }
    if (!this.marker || !this.markerElement) {
      this.markerElement = document.createElement("div");
      this.markerElement.className = "ride-milestone-label";
      this.marker = new mapboxgl.Marker({
        element: this.markerElement, anchor: "bottom", occludedOpacity: 0,
      }).setLngLat(gate.position).addTo(this.map);
    }
    if (this.markerGate !== gate) {
      this.markerGate = gate;
      this.marker.setLngLat(gate.position);
      this.marker.setAltitude?.(5.15);
    }
    const remaining = this.frame.next?.remainingM ?? 0;
    const text = this.frame.arrival ? "완주" : `${gate.label} · ${Math.ceil(remaining)} m`;
    if (this.markerElement.textContent !== text) this.markerElement.textContent = text;
  }

  private frameArrival(gate: RideMilestone) {
    if (!this.renderer) return;
    const behind = offsetLngLatByBearingMeters(gate.position, gate.headingDeg + 180, 11);
    const eye = offsetLngLatByBearingMeters(behind, gate.headingDeg + 90, 5);
    const target = offsetLngLatByBearingMeters(gate.position, gate.headingDeg, 2);
    const ground = Math.max(this.map.queryTerrainElevation(eye) ?? 0, this.map.queryTerrainElevation(target) ?? 0);
    const camera = this.map.getFreeCameraOptions();
    camera.position = mapboxgl.MercatorCoordinate.fromLngLat(eye, ground + 8.5);
    camera.lookAtPoint(target, undefined, (this.map.queryTerrainElevation(target) ?? 0) + 1.7);
    this.map.setFreeCameraOptions(camera);
  }

  private loadRider() {
    if (this.riderLoadStarted) return;
    this.riderLoadStarted = true;
    const url = resolvePreservedRiderModel() === "rider15"
      ? preservedRiderAssetUrl("rider-gestures.glb")
      : `${import.meta.env.BASE_URL}rider/celebration/rider15-gestures.glb`;
    void new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url).then(({ scene, animations }) => {
      const clip = animations.find((animation) => animation.name === "Celebrate_Open");
      if (this.disposed || !clip) {
        disposeRiderObject(scene);
        return;
      }
      scene.traverse((node) => { node.frustumCulled = false; });
      scene.visible = false;
      const mixer = new AnimationMixer(scene);
      const action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
      this.rider = { group: scene, mixer, duration: clip.duration };
      this.scene.add(scene);
      this.map.triggerRepaint();
    }).catch(() => {
      // Gate, distance and completion label still work without a gesture asset.
    });
  }

  render(_gl: WebGL2RenderingContext, projection: number[]) {
    const renderer = this.renderer;
    if (!renderer || this.map.getZoom() < 6) return;
    const { next, crossing, arrival, guides } = this.frame;
    if (!next && !crossing && !arrival && !guides?.length) return;
    const now = performance.now();
    const event = arrival ?? crossing;
    const elapsed = event ? now - event.startedAt : Infinity;
    if (!next && !arrival && elapsed >= PULSE_MS && !guides?.length) return;
    renderer.resetState();
    if (guides) {
      for (const guide of guides) this.drawChevron(guide, 1.30, projection);
    }
    if (next && next.gate !== event?.gate) {
      this.drawMilestone(next.gate, Infinity, next.remainingM, projection);
      if (next.remainingM <= GUIDE_VISIBLE_M) this.drawRoadGuides(next.gate, next.remainingM, projection);
      if (!this.reducedMotion && next.remainingM < APPROACH_PULSE_M) {
        const progress = ((APPROACH_PULSE_M - next.remainingM) / 9) % 1;
        this.drawRoadWave(next.gate, -Math.min(12, next.remainingM) * progress, progress, projection);
      }
    }
    if (event && (arrival || elapsed < PULSE_MS)) {
      this.drawMilestone(event.gate, elapsed, 0, projection);
      if (arrival) this.drawRoadGuides(arrival.gate, 0, projection);
      if (crossing && !arrival && !this.reducedMotion) {
        const progress = elapsed / PULSE_MS;
        this.drawRoadWave(event.gate, 18 * progress, progress, projection);
      }
    }
    if (arrival && this.rider) {
      const { group, mixer, duration } = this.rider;
      mixer.setTime(Math.min(duration - 0.001, elapsed / 1000));
      this.drawAt(group, arrival.gate, projection);
    }
    if (arrival || (crossing && elapsed < PULSE_MS && !this.reducedMotion)) this.map.triggerRepaint();
  }

  private drawMilestone(gate: RideMilestone, elapsed: number, remainingM: number, projection: number[]) {
    const { roadWidth, sides } = this.getPlacement(gate, remainingM);
    const terrain = !!this.map.getTerrain();
    const ground = terrain ? this.map.queryTerrainElevation(gate.position) ?? 0 : 0;
    const heightAt = (side: (typeof sides)[number]) => {
      if (!terrain || side.elevated) return 0;
      const at = offsetLngLatLateral(gate.position, gate.headingDeg, side.offset);
      return (this.map.queryTerrainElevation(at) ?? ground) - ground;
    };
    if (gate.label === "FINISH") {
      const { group, surface, checker, header, sides: meshes } = this.finish;
      checker.scale.x = Math.min(9.5, roadWidth * 0.94);
      const [left, right] = sides;
      const heights = sides.map(heightAt);
      const center = (right.offset + left.offset) / 2;
      const widthScale = (right.offset - left.offset) / (2 * ARCH_HALF_WIDTH_M);
      const headerY = Math.max(0, ...heights);
      header.position.set(0, headerY, center);
      header.scale.z = widthScale;
      for (const [index, side] of sides.entries()) {
        const { foot, leg, face } = meshes[index];
        const height = heights[index];
        const startY = side.elevated ? 2.95 : height + 0.08;
        const endY = headerY + ARCH_SHOULDER_HEIGHT_M;
        const endZ = center + (index === 0 ? -2.96 : 2.96) * widthScale;
        const dy = endY - startY;
        const dz = endZ - side.offset;
        foot.visible = !side.elevated;
        foot.position.set(0, height + 0.06, side.offset);
        for (const beam of [leg, face]) {
          beam.position.y = (startY + endY) / 2;
          beam.position.z = (side.offset + endZ) / 2;
          beam.rotation.x = Math.atan2(dz, dy);
          beam.scale.y = Math.hypot(dy, dz) + 0.07;
        }
      }
      this.updateConfetti(elapsed);
      this.followRoadGrade(surface, gate);
      this.drawAt(group, gate, projection);
      return;
    }
    const { group, surface, flags } = this.checkpoints[gate.label];
    for (const [index, side] of sides.entries()) {
      const { edge, stand } = flags[index];
      stand.visible = !side.elevated;
      edge.position.set(0, side.elevated ? 2.65 : heightAt(side), side.offset);
    }
    this.followRoadGrade(surface, gate);
    this.drawAt(group, gate, projection);
  }

  private updateConfetti(elapsed: number) {
    const { confetti, piece } = this.finish;
    const t = elapsed / CONFETTI_MS;
    confetti.visible = !this.reducedMotion && t >= 0 && t < 1;
    if (!confetti.visible) return;
    for (let i = 0; i < confetti.count; i++) {
      const angle = i * 2.39996;
      const spread = 0.6 + (1 + (i % 5) * 0.45) * t;
      piece.position.set(Math.cos(angle) * spread, 1.4 + (5.3 + (i % 4) * 0.6) * t - 5.1 * t * t, Math.sin(angle) * spread * 1.55);
      piece.rotation.set(angle + t * 7, angle, t * 9);
      piece.scale.setScalar(Math.min(1, (1 - t) * 4));
      piece.updateMatrix();
      confetti.setMatrixAt(i, piece.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
  }

  private routePose(gate: RideMilestone, offsetM: number): RideMilestone | null {
    const { route } = this.frame;
    if (!route) return null;
    const { geometry, distanceM } = route;
    const length = lineStringLengthMeters(geometry);
    const at = rideDistanceAlongRoute(gate.distanceM, distanceM, length) + offsetM;
    if (at < 0 || at > length) return null;
    const position = getPointOnRouteByDistance(geometry, at);
    if (!position) return null;
    const headingDeg = headingAtRouteDistanceMeters(geometry, at) ?? gate.headingDeg;
    return { ...gate, position, headingDeg };
  }

  private drawRoadGuides(gate: RideMilestone, remainingM: number, projection: number[]) {
    const { roadWidth, guides } = this.getPlacement(gate, remainingM);
    const width = Math.min(1.62, roadWidth * 0.40);
    for (const pose of guides) this.drawChevron(pose, width, projection);
  }

  private drawChevron(pose: RideMilestone, width: number, projection: number[]) {
    const { group, chevron, materials } = this.guide;
    chevron.material = materials[milestoneColor(pose.label) === GOLD ? 1 : 0];
    chevron.scale.x = width;
    this.followRoadGrade(group, pose);
    this.drawAt(group, pose, projection);
  }

  private drawRoadWave(gate: RideMilestone, offsetM: number, progress: number, projection: number[]) {
    const pose = this.routePose(gate, offsetM);
    if (!pose) return;
    const { group, band, material } = this.wave;
    const { roadWidth } = this.getPlacement(gate, 0);
    material.color.set(milestoneColor(gate.label));
    material.opacity = 0.95 * Math.sin(Math.PI * progress);
    const width = Math.min(1.9, roadWidth * 0.63) * (0.73 + 0.27 * progress);
    band.scale.set(width / ROAD_MARK_WIDTH_M, 0.8 + progress, 1);
    this.followRoadGrade(group, pose);
    this.drawAt(group, pose, projection);
  }

  private followRoadGrade(surface: Group, gate: RideMilestone) {
    if (!this.map.getTerrain()) {
      surface.rotation.set(0, 0, 0);
      return;
    }
    const slopeAt = (bearingDeg: number) => {
      const start = this.map.queryTerrainElevation(offsetLngLatByBearingMeters(gate.position, bearingDeg + 180, 3));
      const end = this.map.queryTerrainElevation(offsetLngLatByBearingMeters(gate.position, bearingDeg, 3));
      return start != null && end != null ? Math.atan2(end - start, 6) : 0;
    };
    surface.rotation.set(-slopeAt(gate.headingDeg + 90), 0, slopeAt(gate.headingDeg));
  }

  private drawAt(object: Group, gate: RideMilestone, projection: number[]) {
    const terrain = this.map.queryTerrainElevation(gate.position, { exaggerated: true }) ?? 0;
    const coord = mapboxgl.MercatorCoordinate.fromLngLat(gate.position, terrain);
    const scale = coord.meterInMercatorCoordinateUnits();
    this.matrix.makeTranslation(coord.x, coord.y, coord.z)
      .scale(this.scale.set(scale, -scale, scale))
      .multiply(this.axis)
      .multiply(this.yaw.makeRotationY((90 - gate.headingDeg) * DEG_TO_RAD));
    this.camera.projectionMatrix.fromArray(projection).multiply(this.matrix);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    object.visible = true;
    this.renderer?.render(this.scene, this.camera);
    object.visible = false;
  }

  dispose() {
    this.disposed = true;
    this.marker?.remove();
    this.map.off("style.load", this.refreshStyle);
    this.map.off("idle", this.attach);
    this.map.off("zoomend", this.syncApproach);
    if (this.map.style && this.map.getLayer(this.id)) this.map.removeLayer(this.id);
    this.onRemove();
    this.rider?.mixer.stopAllAction();
    this.rider?.group.traverse((node) => {
      if (node instanceof SkinnedMesh) node.skeleton.dispose();
    });
    for (const material of this.guide.materials) {
      if (material === this.guide.chevron.material) continue;
      material.map?.dispose();
      material.dispose();
    }
    this.finish.confetti.dispose();
    disposeRiderObject(this.scene);
  }
}
