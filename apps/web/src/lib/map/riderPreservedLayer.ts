import type { CustomLayerInterface, Map as MapboxMap } from "mapbox-gl";
import { cancelOvertakeLook, cancelThumbGesture, currentOvertakeLook, currentThumbGesture } from "../riderPrototype/overtakeThumbsRuntime";
import { RiderWheelMotion } from "../riderPrototype/riderWheelMotion";
import { isPeerRenderCaptureActive, notePeerRenderFrame, type PeerRiderRenderSample } from "../debug/peerIngestDiag";
import { moveLayerByRank, resolveBeforeIdByRank } from "./layerOrder";
import {
  installRiderRenderCostProbe,
  isPerfLabEnabled,
  measureRiderPose,
  measureRiderRenderFrame,
  noteRiderPerfScene,
  noteRenderingDiagnostic,
} from "../debug/perfLabFacade";
import { isMapCutKeyActive } from "./mapCut";
import { shouldAnimateRiderPose, shouldUseRiderLod2 } from "../rider/riderDetailLod";
import { projectRiderScreenBounds, shouldAnimateScreenRider } from "../rider/riderScreenLod";
import { RiderRepaintGate } from "./riderRepaint";
import { MercatorCoordinate } from "mapbox-gl";
import {
  AmbientLight,
  Camera,
  DirectionalLight,
  Group,
  type Object3D,
  HemisphereLight,
  Matrix4,
  MeshStandardMaterial,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { RiderGlbModelSpec } from "../riderPrototype/iso2dMarker";
import {
  PRESERVED_RIDER_CUSTOM_LAYER_ID,
  PRESERVED_RIDER_MODELS,
  isRiderSwayDisabledByQuery,
  preservedRiderAssetUrl,
  resolvePreservedRiderModel,
} from "../riderPrototype/config";
import { PreservedRiderRig, type PreservedGuideData } from "../riderPrototype/preservedRiderRig";
import type { PreservedRiderHandle } from "../riderPrototype/preservedRiderHandle";
import { Rider15Rig } from "../riderPrototype/rider15Rig";
import { readRequestedRiderSkinMode } from "../riderPrototype/riderSkinMode";
import { PreservedRiderStatic } from "../riderPrototype/preservedRiderStatic";
import { getRiderModelProfile } from "../riderPrototype/riderModelProfile";
import {
  applyRiderToonMaterials,
  attachRiderToonOutlines,
  effectiveRiderToonOutlineMax,
  isRiderToonEnabled,
  pickRiderToonOutlineIds,
  riderToonOutlineMax,
  riderToonPeerOutlinesAllowed,
  subscribeRiderToon,
} from "../riderPrototype/riderToon";
import { computeRiderSway, RiderSwayEnvelope, RiderSwaySpeedFollow } from "../riderPrototype/riderSway";
import { RiderRidePostureFollow } from "../riderPrototype/riderRidePosture";
import { RiderTerrainSlope, riderTerrainRotation } from "../riderPrototype/riderTerrainSlope";
import {
  DEFAULT_AMBIENT_INTENSITY,
  DEFAULT_HEMISPHERE_INTENSITY,
  DEFAULT_KEY_INTENSITY,
  DEFAULT_KEY_POSITION,
  KEY_LIGHT_RADIUS,
  keyLightPositionFromAzimuthElevationDeg,
  registerRiderLightLabTarget,
  unregisterRiderLightLabTarget,
  type RiderLightLabState,
  type RiderLightLabTarget,
} from "../riderPrototype/riderLightRig";

/**
 * 라이더가 **레지스트리가 정한 자리**에 있는가.
 *
 * 종전에는 「스타일의 마지막 레이어인가」로 판정했다. 그러면 DEV 진단 레이어처럼
 * 라이더보다 위에 있어야 할 것이 하나라도 있으면 **매 프레임 헛되게 이동**한다.
 */
function isPreservedRiderAtRankPosition(
  map: mapboxgl.Map,
  styleLayers: readonly { id: string }[],
): boolean {
  const idx = styleLayers.findIndex((l) => l.id === PRESERVED_RIDER_CUSTOM_LAYER_ID);
  if (idx < 0) return false;
  const above = styleLayers[idx + 1]?.id;
  const want = resolveBeforeIdByRank(map, PRESERVED_RIDER_CUSTOM_LAYER_ID);
  return above === want;
}

class PreservedRiderCustomLayer implements CustomLayerInterface, RiderLightLabTarget {
  readonly id = PRESERVED_RIDER_CUSTOM_LAYER_ID;
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;

  private map: MapboxMap | null = null;
  private renderer: WebGLRenderer | null = null;
  private readonly scene = new Scene();
  private readonly camera = new Camera();
  private readonly riderRoot = new Group();
  private rig: PreservedRiderHandle | null = null;
  private lod2: PreservedRiderStatic | null = null;
  private specs: readonly RiderGlbModelSpec[] = [];
  private readonly repaintGate = new RiderRepaintGate();
  private readonly detailedRiders = new Map<string, boolean>();
  private renderStats = { detailed: 0, static: 0, culled: 0, outlined: 0 };
  /** 만화 음영·윤곽선(비교 스위치·`?ridertoon=1`). 바뀌면 모델을 다시 연다. */
  private toon = isRiderToonEnabled();
  private readonly toonOutlineMax = riderToonOutlineMax();
  private unsubscribeToon: (() => void) | null = null;
  private toonOutlines: Object3D | null = null;
  /** 고스트 전용 덮어쓰기 재질 — 그 라이더를 그리는 동안만 `scene.overrideMaterial` 로 쓴다 */
  private ghostMaterial: MeshStandardMaterial | null = null;
  /** 직전 프레임에 상세로 그린 라이더의 화면 크기 — 윤곽선 대상 선택용. */
  private toonSizes = new Map<string, number>();
  private specsAtMs: number | null = null;
  private readonly wheelMotion = new RiderWheelMotion(2.105);
  private readonly swayEnvelope = new RiderSwayEnvelope();
  private readonly swaySpeed = new RiderSwaySpeedFollow();
  /** rider15 주행 자세(Hoods·Aero·Sprint) 전환 — 라이더 id 별 600 ms 섞기. */
  private readonly ridePosture = new RiderRidePostureFollow();
  private readonly terrainSlope = new RiderTerrainSlope();
  private generation = 0;
  private loadState: "idle" | "loading" | "ready" | "error" = "idle";
  private loadError: string | null = null;
  private lod2State: "none" | "loading" | "ready" | "error" = "none";

  // 조절판이 강도·방향만 갱신할 수 있도록 광원 참조를 잡아 둔다(지시02 — 렌더 구조는 그대로).
  private readonly ambientLight = new AmbientLight(0xffffff, DEFAULT_AMBIENT_INTENSITY);
  private readonly hemisphereLight = new HemisphereLight(0xdcecff, 0x657080, DEFAULT_HEMISPHERE_INTENSITY);
  private readonly keyLight = new DirectionalLight(0xffffff, DEFAULT_KEY_INTENSITY);

  constructor() {
    this.scene.add(this.riderRoot);
    this.keyLight.position.copy(DEFAULT_KEY_POSITION);
    this.scene.add(this.ambientLight);
    this.scene.add(this.hemisphereLight);
    this.scene.add(this.keyLight);
    registerRiderLightLabTarget(this);
  }

  /** 조절판(`?lightlab=1`) 전용 진입점 — 강도·Key 방향만 갱신, 다음 프레임에 반영. */
  applyLightLabState(state: RiderLightLabState): void {
    this.ambientLight.intensity = state.ambient;
    this.hemisphereLight.intensity = state.hemisphere;
    this.keyLight.intensity = state.keyIntensity;
    this.keyLight.position.copy(
      keyLightPositionFromAzimuthElevationDeg(state.keyAzimuthDeg, state.keyElevationDeg, KEY_LIGHT_RADIUS),
    );
    this.map?.triggerRepaint();
  }

  onAdd(map: MapboxMap, gl: WebGL2RenderingContext): void {
    this.map = map;
    this.renderer = new WebGLRenderer({
      canvas: map.getCanvas(),
      context: gl,
      antialias: true,
      alpha: true,
    });
    /**
     * 출력 색공간을 **명시적으로** 고정한다 — three 의 기본값에 기대지 않는다.
     * r152 에서 기본값이 Linear → sRGB 로 바뀌었고, 0.134 를 쓰던 시절 이 코드는
     * 그 기본값에 의존하고 있었다. 2026-09-25 에 0.134 → 0.186 으로 올리면서
     * 라이더 색이 조용히 달라지는 경로가 되었으므로, 다음 업그레이드에서 또
     * 흔들리지 않도록 여기서 선언한다. 값을 바꾸려면 화면을 보고 바꿔라.
     */
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.autoClear = false;
    this.installSkinShaderFallback();
    this.loadState = "loading";
    this.loadError = null;
    void this.loadApprovedCandidate(++this.generation);
    this.unsubscribeToon = subscribeRiderToon((enabled) => {
      if (enabled === this.toon || !this.map) return;
      // 재질은 로드 직후에만 바꾸므로 모델을 다시 연다. 새 리그가 오기 전까지 기존 리그를 그린다.
      this.toon = enabled;
      void this.loadApprovedCandidate(++this.generation);
    });
  }

  /**
   * GPU 스키닝 셰이더가 컴파일 실패하면 CPU 로 자동 폴백한다.
   * 실패한 정점 셰이더 안에 스킨 마커(`uSkinDQ`)가 있을 때만 내리고,
   * 그 외 셰이더 오류는 기본 보고(콘솔)만 남긴다. 기본 보고를 살리기 위해
   * 이전 콜백이 있으면 그대로 잇는다(기본값 null).
   */
  private installSkinShaderFallback(): void {
    const renderer = this.renderer;
    if (!renderer) return;
    const previous = renderer.debug.onShaderError;
    renderer.debug.onShaderError = (gl, program, glVertexShader, glFragmentShader) => {
      try {
        const source = gl.getShaderSource(glVertexShader);
        if (typeof source === "string" && source.includes("uSkinDQ")) this.fallbackSkinToCpu();
      } catch {
        /* 셰이더 소스를 못 읽으면 폴백 없이 보고만 */
      }
      if (typeof previous === "function") {
        try {
          previous(gl, program, glVertexShader, glFragmentShader);
        } catch {
          /* 이전 보고가 실패해도 폴백은 끝났다 */
        }
      } else if (import.meta.env.DEV) {
        console.warn("[riderPreserved] shader error (skin fallback checked)");
      }
    };
  }

  private fallbackSkinToCpu(): void {
    const rig = this.rig;
    if (rig?.skinModeValue === "gpu") {
      if (import.meta.env.DEV) console.warn("[riderPreserved] skin shader failed, falling back to cpu");
      rig.setSkinMode?.("cpu");
      this.map?.triggerRepaint();
    }
  }

  private resolveGhostMaterial(): MeshStandardMaterial {
    if (!this.ghostMaterial) {
      this.ghostMaterial = new MeshStandardMaterial({
        color: 0xdbe8ff,
        emissive: 0x3d7bff,
        emissiveIntensity: 0.45,
        roughness: 0.85,
        metalness: 0,
        transparent: true,
        opacity: 0.5,
      });
      this.ghostMaterial.name = "rider-ghost";
    }
    return this.ghostMaterial;
  }

  onRemove(): void {
    this.wheelMotion.prune(new Set());
    this.generation++;
    this.terrainSlope.prune(new Set());
    unregisterRiderLightLabTarget(this);
    this.rig?.dispose();
    this.rig = null;
    this.toonOutlines = null;
    this.unsubscribeToon?.();
    this.unsubscribeToon = null;
    this.lod2?.dispose();
    this.lod2 = null;
    this.ghostMaterial?.dispose();
    this.ghostMaterial = null;
    this.riderRoot.clear();
    this.renderer?.dispose();
    this.renderer = null;
    this.map = null;
  }

  setSpecs(specs: readonly RiderGlbModelSpec[]): void {
    const nowMs = performance.now();
    if (import.meta.env.DEV) this.specsAtMs = performance.timeOrigin + nowMs;
    this.wheelMotion.prune(new Set(specs.map((spec) => spec.id)));
    for (const spec of specs) this.wheelMotion.update(spec.id, spec.speedMps ?? 0, nowMs);
    this.specs = specs.slice();
    this.riderRoot.visible = specs.length > 0;
    // 자세는 render에서만 푼다. setSpecs에서 첫 라이더를 중복 계산하지 않는다.
    const animating = specs.some((spec) =>
      currentThumbGesture(spec.id, nowMs) != null || spec.halfwayCheer?.isActive(nowMs)
      || (spec.id === "live-self" && currentOvertakeLook(nowMs) != null));
    if (this.repaintGate.needsRepaint(specs, nowMs, animating) && !isMapCutKeyActive("riders")) {
      this.map?.triggerRepaint();
    }
  }

  getDebugState(): {
    loadState: string;
    loadError: string | null;
    hasRig: boolean;
    hasSpec: boolean;
    selfRidePosture: RiderGlbModelSpec["ridePosture"] | null;
    lod2State: "none" | "loading" | "ready" | "error";
    renderStats: { detailed: number; static: number; culled: number; outlined: number };
    toon: boolean;
  } {
    return {
      loadState: this.loadState,
      loadError: this.loadError,
      hasRig: this.rig != null,
      hasSpec: this.specs.length > 0,
      selfRidePosture: this.specs.find((spec) => spec.id === "live-self")?.ridePosture ?? null,
      lod2State: this.lod2State,
      renderStats: { ...this.renderStats },
      toon: this.toon,
    };
  }

  render(_gl: WebGL2RenderingContext, matrix: Array<number>): void {
    const map = this.map;
    const renderer = this.renderer;
    const rig = this.rig;
    if (!map || !renderer || !rig) return;
    const renderCut = isMapCutKeyActive("riders");
    this.renderStats = { detailed: 0, static: 0, culled: 0, outlined: 0 };
    if (isPerfLabEnabled()) noteRenderingDiagnostic("rider-render", renderCut ? "skipped-by-mapcut" : "enabled");
    if (renderCut) return;
    if (this.specs.length === 0) {
      this.swayEnvelope.prune(new Set());
      this.swaySpeed.prune(new Set());
      this.terrainSlope.prune(new Set());
      if (isPerfLabEnabled()) noteRiderPerfScene(map.getZoom(), 0, this.lod2State);
      return;
    }

    /*
     * 2026-09-27 — 이 한 프레임의 비용을 잰다.
     * DEV 또는 `?perflab=1` 일 때만 누적하고, 그 외 운영은 콜백만 부른다.
     * 아래 루프는 보이는 라이더마다 해당 모델 장면을 한 번씩 그린다.
     * 화면 밖 동행은 생략하고 작은 동행은 정적 LOD2를 쓴다.
     */
    installRiderRenderCostProbe();
    /*
     * 점으로만 보이는 줌에서는 **자세를 새로 풀지 않는다**(2026-09-27).
     * 실측상 렌더 비용의 40~46% 가 자세 계산이고, 그 자세는 화면에서 보이지 않는다.
     * 위상·위치 같은 상태는 바깥에서 계속 돌므로 가까이 가면 다음 프레임에 바로 맞는다.
     */
    const zoom = map.getZoom();
    const zoomAllowsPose = shouldAnimateRiderPose(zoom);
    const nowMs = performance.now();
    const captureRiders: PeerRiderRenderSample[] | null =
      import.meta.env.DEV && isPeerRenderCaptureActive() ? [] : null;
    const captureAnchor = captureRiders ? new Vector3() : null;
    const swayDisabledByQuery = isRiderSwayDisabledByQuery();
    const liveIds = new Set(this.specs.map((spec) => spec.id));
    const canvas = map.getCanvas();
    const terrainEnabled = map.getTerrain() != null;
    const elevationAt = (lngLat: { lng: number; lat: number }) =>
      map.queryTerrainElevation(lngLat, { exaggerated: true });
    /*
     * envelope 감쇠는 이 render 안에서만 적분한다.
     * setSpecs의 repaintGate가 정지 후 감쇠 시간 동안만 재그리기를 요청한다.
     * render 안에서는 다음 프레임을 예약하지 않는다.
     */
    const toonOutlines = this.toonOutlines;
    const outlineIds = toonOutlines ? pickRiderToonOutlineIds(
      this.toonSizes, effectiveRiderToonOutlineMax(this.toonOutlineMax, riderToonPeerOutlinesAllowed()),
    ) : null;
    const nextToonSizes = new Map<string, number>();
    measureRiderRenderFrame(this.specs.length, () => {
    renderer.resetState();
    for (const spec of this.specs) {
      const [lng, lat] = spec.lngLat;
      let altitude: number;
      try {
        // 경로선이 drape된 화면 지형과 같은 높이(지형 강조 배율 포함)에 놓는다.
        altitude = map.queryTerrainElevation({ lng, lat }, { exaggerated: true }) ?? 0;
      } catch {
        altitude = 0;
      }
      const coordinate = MercatorCoordinate.fromLngLat({ lng, lat }, altitude);
      const meterScale = coordinate.meterInMercatorCoordinateUnits();
      const yaw = (90 - spec.bearingDeg) * Math.PI / 180;
      const lean = (spec.leanDeg ?? 0) * Math.PI / 180;
      const terrainPitch = this.terrainSlope.update(
        spec.id, spec.lngLat, spec.bearingDeg, nowMs, terrainEnabled, elevationAt,
      );
      const local = new Matrix4()
        .makeTranslation(coordinate.x, coordinate.y, coordinate.z)
        .scale(new Vector3(meterScale, -meterScale, meterScale))
        .multiply(new Matrix4().makeRotationX(Math.PI / 2))
        .multiply(new Matrix4().makeRotationY(yaw));
      const bounds = projectRiderScreenBounds(
        new Matrix4().fromArray(matrix).multiply(local)
          .multiply(riderTerrainRotation(terrainPitch, lean)).elements,
        canvas.clientWidth, canvas.clientHeight,
      );
      // 본인 프레이밍은 유지. 화면 밖 동행·페이서는 자세/키트/그리기 모두 생략한다.
      if ((spec.kind ?? "self") !== "self" && !bounds.visible) {
        this.renderStats.culled++;
        continue;
      }
      const animatePose = (spec.kind ?? "self") === "self"
        ? zoomAllowsPose
        : shouldAnimateScreenRider(bounds.sizePx, this.detailedRiders.get(spec.id) ?? true);
      this.detailedRiders.set(spec.id, animatePose);
      const enabled = animatePose && !swayDisabledByQuery;
      let thumb = currentThumbGesture(spec.id, nowMs);
      if (!animatePose || Math.abs(spec.leanDeg ?? 0) >= 15) {
        cancelThumbGesture(spec.id);
        thumb = null;
      }
      const cheer = spec.halfwayCheer;
      if (thumb) cheer?.interruptPlayback();
      const cheerDuration = animatePose && !thumb && cheer?.isActive(nowMs) ? rig.getGestureDuration?.("fighting") : undefined;
      // 인사와 응원의 손 접점은 Hoods를 기준으로 한다.
      const posture = rig.setRidePosture
        ? this.ridePosture.update(spec.id, thumb || cheerDuration ? undefined : spec.ridePosture, nowMs)
        : undefined;
      if (posture) rig.setRidePosture?.(posture);
      const hoodsReady = posture?.to === "Ride_Hoods" && posture.amount === 1;
      const cheerElapsed = cheerDuration ? cheer?.sample(nowMs, hoodsReady, cheerDuration) : null;
      const gestureKey = thumb ? (thumb.kind === "hi" ? (`hi-${thumb.side}` as const) : thumb.side) : null;
      let look = spec.id === "live-self" ? currentOvertakeLook(nowMs) : null;
      if (look && (thumb || cheerDuration || !animatePose || Math.abs(spec.leanDeg ?? 0) >= 15)) {
        cancelOvertakeLook();
        look = null;
      }
      if (cheerElapsed != null) rig.setThumbGesture?.("fighting", cheerElapsed);
      else if (look) rig.setThumbGesture?.(`look-${look.side}`, (nowMs - look.startedAtMs) / 1000, `look-${look.startedAtMs}`);
      else rig.setThumbGesture?.(gestureKey, thumb ? (nowMs - thumb.startedAtMs) / 1000 : 0, thumb?.id);
      if (animatePose) measureRiderPose(() => rig.setPhase(spec.phaseRev ?? 0, this.wheelMotion.get(spec.id)));
      // 공용 rig 1개와 LOD2 정적 메시. 본인은 줌, 동행은 화면 크기로 선택한다.
      const staticRider = this.lod2;
      const useLod2 = shouldUseRiderLod2(this.lod2State === "ready" && staticRider != null, animatePose);
      if (useLod2 && staticRider) {
        this.renderStats.static++;
        rig.object.visible = false;
        staticRider.object.visible = true;
        staticRider.setVisualKind(spec.kind ?? "self");
      } else {
        this.renderStats.detailed++;
        if (staticRider) staticRider.object.visible = false;
        rig.object.visible = true;
        rig.setVisualKind(spec.kind ?? "self");
        if (toonOutlines && outlineIds) {
          // 본인은 무한대, 크기를 못 잰 라이더(카메라 바로 앞)는 크게 본다. 다음 프레임 선택에 쓴다(한 프레임 늦음).
          nextToonSizes.set(spec.id, (spec.kind ?? "self") === "self" ? Number.POSITIVE_INFINITY : (bounds.sizePx ?? 1e6));
          const outlined = outlineIds.has(spec.id) || ((spec.kind ?? "self") === "self" && this.toonOutlineMax > 0);
          toonOutlines.visible = outlined;
          if (outlined) this.renderStats.outlined++;
        }
      }
      const env = this.swayEnvelope.update(spec.id, spec.phaseRev ?? 0, nowMs, enabled);
      const factor = this.swaySpeed.update(spec.id, spec.speedMps, nowMs);
      const sway = computeRiderSway(spec.phaseRev ?? 0, rig.crankPhaseR, env * factor);
      rig.setSway({ shaderRollRad: sway.shaderRollRad, bobM: sway.bobM });
      const bikeRoll = rig.supportsSway ? sway.bikeRollRad : 0;
      local.multiply(riderTerrainRotation(terrainPitch, lean + bikeRoll));
      this.camera.projectionMatrix.fromArray(matrix).multiply(local);
      this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
      if (spec.ghost) {
        // 윤곽선 메시는 같은 재질로 덮이면 몸통이 한 겹 더 생긴다 — 고스트는 윤곽선 없이 푸른 반투명만.
        if (toonOutlines) toonOutlines.visible = false;
        this.scene.overrideMaterial = this.resolveGhostMaterial();
      }
      renderer.render(this.scene, this.camera);
      this.scene.overrideMaterial = null;
      if (captureRiders && captureAnchor && spec.kind !== "pacer") {
        // Project the same model origin and matrix just used for the WebGL draw.
        captureAnchor.set(0, 0, 0).applyMatrix4(this.camera.projectionMatrix);
        captureRiders.push({
          id: spec.id,
          lngLat: [lng, lat],
          altitudeM: altitude,
          bearingDeg: spec.bearingDeg,
          screenAnchorPx: [
            (captureAnchor.x + 1) * canvas.clientWidth / 2,
            (1 - captureAnchor.y) * canvas.clientHeight / 2,
          ],
          lod: useLod2 ? "static" : "detailed",
        });
      }
    }
    }, zoom, this.lod2State);
    if (toonOutlines) this.toonSizes = nextToonSizes;
    if (captureRiders) {
      const center = map.getCenter();
      notePeerRenderFrame({
        atMs: performance.timeOrigin + nowMs,
        specsAtMs: this.specsAtMs,
        camera: { bearing: map.getBearing(), pitch: map.getPitch(), zoom, center: [center.lng, center.lat] },
        riders: captureRiders,
      });
    }
    this.swayEnvelope.prune(liveIds);
    this.swaySpeed.prune(liveIds);
    this.ridePosture.prune(liveIds);
    this.terrainSlope.prune(liveIds);
    for (const id of this.detailedRiders.keys()) if (!liveIds.has(id)) this.detailedRiders.delete(id);
  }

  private async loadApprovedCandidate(generation: number): Promise<void> {
    try {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      const modelId = resolvePreservedRiderModel();
      if (modelId === "rider15") {
        // 표준 스킨 모델 — 가이드 가중치가 없으므로 rider.glb 만 연다.
        const gltf = await loader.loadAsync(preservedRiderAssetUrl("rider.glb"));
        if (generation !== this.generation || !this.map) return;
        // 만화 재질은 색 키트가 재질을 잡기 전(리그 생성 전)에 바꾼다.
        if (this.toon) applyRiderToonMaterials(gltf.scene);
        const rig = new Rider15Rig(gltf, getRiderModelProfile("rider15"));
        void loader.loadAsync(preservedRiderAssetUrl("rider-gestures.glb")).then((gestures) => {
          if (generation !== this.generation) return;
          // 11-28: 동작 파일은 손·팔 보정 모프를 모두 가진 같은 모델이다. 그 모델로 리그를 바꿔 끼워
          // 엄지척·hi 의 팔꿈치·손 모양을 모델 그대로 쓴다. 실패하면 처음 리그에 뼈 제스처만 단다.
          let gestureRig: Rider15Rig | null = null;
          try {
            if (this.toon) applyRiderToonMaterials(gestures.scene);
            gestureRig = new Rider15Rig(gestures, getRiderModelProfile("rider15"));
            gestureRig.installThumbClips(gestures.animations);
          } catch {
            gestureRig?.dispose();
            gestureRig = null;
          }
          if (gestureRig && this.swapRig(generation, gestureRig)) return;
          // 윤곽선 묶음은 모델 루트 밖(rig.object 아래)이라 상체 동작 복제에 끼지 않는다.
          rig.installThumbClips(gestures.animations);
        }).catch(() => { /* 상대 알림은 제스처 자산 실패와 독립적으로 전달된다. */ });
        if (this.installRig(generation, rig)) void this.loadLod2(generation, "rider-lod2.glb");
        return;
      }
      const [gltf, response] = await Promise.all([
        loader.loadAsync(preservedRiderAssetUrl("rider.glb")),
        fetch(preservedRiderAssetUrl("guide-weights.json")),
      ]);
      if (!response.ok) throw new Error(`guide weights ${response.status}`);
      const guides = await response.json() as PreservedGuideData;
      if (generation !== this.generation || !this.map) return;
      const model = PRESERVED_RIDER_MODELS[modelId];
      const rig = new PreservedRiderRig(gltf.scene, guides, getRiderModelProfile(model.profile), {
        skinMode: readRequestedRiderSkinMode(),
      });
      if (this.installRig(generation, rig) && "lod2" in model) void this.loadLod2(generation, model.lod2);
    } catch (error) {
      this.loadState = "error";
      this.loadError = error instanceof Error ? error.message : String(error);
      if (import.meta.env.DEV) console.warn("[riderPreserved] candidate load failed", error);
    }
  }

  /** 새 LOD0 리그를 장면에 꽂는다. 그 사이 세대가 바뀌었거나 지도가 떨어졌으면 리그를 버리고 false. */
  private installRig(generation: number, rig: PreservedRiderHandle): boolean {
    if (generation !== this.generation || !this.map) {
      rig.dispose();
      return false;
    }
    this.rig?.dispose();
    this.lod2?.dispose();
    this.lod2 = null;
    this.lod2State = "none";
    this.riderRoot.clear();
    this.rig = rig;
    this.riderRoot.add(rig.object);
    this.attachToonOutlines(rig);
    this.riderRoot.visible = this.specs.length > 0;
    if (this.specs[0]) rig.setPhase(this.specs[0].phaseRev ?? 0, this.wheelMotion.get(this.specs[0].id));
    this.loadState = "ready";
    this.map.triggerRepaint();
    return true;
  }

  /** 만화 스위치가 켜졌고 rider15 리그일 때만 상세 메시 윤곽선을 붙인다. LOD2 에는 붙이지 않는다. */
  private attachToonOutlines(rig: PreservedRiderHandle): void {
    this.toonOutlines = null;
    this.toonSizes.clear();
    if (!this.toon || this.toonOutlineMax <= 0 || !(rig instanceof Rider15Rig)) return;
    this.toonOutlines = attachRiderToonOutlines(rig.object, rig.object);
  }

  /** 같은 모델의 더 완전한 리그로 바꿔 끼운다. LOD2 정적 모형은 그대로 둔다. */
  private swapRig(generation: number, rig: PreservedRiderHandle): boolean {
    const previous = this.rig;
    if (generation !== this.generation || !this.map || !previous) {
      rig.dispose();
      return false;
    }
    this.riderRoot.remove(previous.object);
    previous.dispose();
    this.rig = rig;
    this.riderRoot.add(rig.object);
    this.attachToonOutlines(rig);
    if (this.specs[0]) rig.setPhase(this.specs[0].phaseRev ?? 0, this.wheelMotion.get(this.specs[0].id));
    this.map.triggerRepaint();
    return true;
  }

  /** LOD0 가 ready 인 뒤에만 호출한다. 실패해도 리그는 그대로 둔다. */
  private async loadLod2(generation: number, fileName: "rider-lod2.glb"): Promise<void> {
    const modelId = resolvePreservedRiderModel();
    this.lod2State = "loading";
    try {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      const gltf = await loader.loadAsync(preservedRiderAssetUrl(fileName));
      if (generation !== this.generation || !this.map) return;
      if (this.toon && modelId === "rider15") applyRiderToonMaterials(gltf.scene);
      const model = PRESERVED_RIDER_MODELS[modelId];
      const staticRider = new PreservedRiderStatic(gltf.scene, getRiderModelProfile(model.profile));
      if (generation !== this.generation || !this.map) {
        staticRider.dispose();
        return;
      }
      this.lod2?.dispose();
      this.lod2 = staticRider;
      staticRider.object.visible = false;
      this.riderRoot.add(staticRider.object);
      this.lod2State = "ready";
      this.map.triggerRepaint();
    } catch (error) {
      if (generation !== this.generation) return;
      this.lod2State = "error";
      if (import.meta.env.DEV) console.warn("[riderPreserved] lod2 load failed", error);
    }
  }
}

const layerByMap = new WeakMap<MapboxMap, PreservedRiderCustomLayer>();
const desiredSpecsByMap = new WeakMap<MapboxMap, readonly RiderGlbModelSpec[]>();
const appliedDesiredByMap = new WeakMap<MapboxMap, readonly RiderGlbModelSpec[]>();
const rankVerifiedByMap = new WeakMap<MapboxMap, boolean>();
const styleWatchBound = new WeakSet<MapboxMap>();
const EMPTY_RIDER_SPECS: readonly RiderGlbModelSpec[] = [];

function bindRiderLayerRankWatch(map: MapboxMap): void {
  if (styleWatchBound.has(map)) return;
  styleWatchBound.add(map);
  const invalidate = () => {
    rankVerifiedByMap.set(map, false);
  };
  map.on("styledata", invalidate);
  map.on("remove", () => {
    rankVerifiedByMap.delete(map);
    styleWatchBound.delete(map);
  });
}

function applyDesiredRiderSpecs(map: MapboxMap, layer: PreservedRiderCustomLayer): void {
  const desired = desiredSpecsByMap.get(map) ?? EMPTY_RIDER_SPECS;
  if (appliedDesiredByMap.get(map) === desired) return;
  appliedDesiredByMap.set(map, desired);
  layer.setSpecs(desired);
}

export function ensureRiderPreservedLayer(map: MapboxMap): boolean {
  bindRiderLayerRankWatch(map);
  const known = layerByMap.get(map);
  if (known && rankVerifiedByMap.get(map) === true) {
    try {
      if (map.getLayer(PRESERVED_RIDER_CUSTOM_LAYER_ID)) {
        applyDesiredRiderSpecs(map, known);
        return true;
      }
    } catch {
      /* 스타일이 빠졌으면 아래 전체 경로 */
    }
    rankVerifiedByMap.set(map, false);
  }
  let styleLayers: ReadonlyArray<{ id: string }> | undefined;
  try {
    styleLayers = map.getStyle()?.layers;
    if (!styleLayers?.length) return false;
  } catch {
    return false;
  }
  try {
    let layer = layerByMap.get(map);
    if (!map.getLayer(PRESERVED_RIDER_CUSTOM_LAYER_ID)) {
      layer?.onRemove();
      layer = new PreservedRiderCustomLayer();
      layerByMap.set(map, layer);
      map.addLayer(layer);
    } else if (!isPreservedRiderAtRankPosition(map, styleLayers)) {
      /*
       * 경로선(route)·내 도로망(conquest)·활동 오버레이(activity world) 등은 2D 라인
       * 레이어라 커스텀 3D 레이어의 depth 를 읽지 않는다 — 앞뒤는 **style 의 레이어 순서
       * (painter's algorithm)** 만으로 정해진다. 저 레이어들은 각자 필요할 때마다
       * 각자 필요할 때마다 순서를 다시 세운다. 종전에는 그것이 **무조건 top 이동**이라
       * 라이더보다 위로 올라가 버렸다 — 그러면 선이 라이더 몸통·헬멧을 관통해 보인다
       * (지시04 §B). 이제 저들은 `lib/map/layerOrder` 의 **자기 랭크 자리**로 가고,
       * 라이더도 같은 레지스트리를 쓴다. 이 함수는 매 프레임 호출되므로 어긋난 다음
       * 프레임에 곧바로 되돌린다.
       */
      moveLayerByRank(map, PRESERVED_RIDER_CUSTOM_LAYER_ID);
    }
    if (layer) applyDesiredRiderSpecs(map, layer);
    rankVerifiedByMap.set(map, true);
    return true;
  } catch (error) {
    if (import.meta.env.DEV) console.warn("[riderPreserved] layer init failed", error);
    return false;
  }
}

export function syncRiderPreservedModels(map: MapboxMap, specs: readonly RiderGlbModelSpec[]): void {
  desiredSpecsByMap.set(map, specs.slice());
  ensureRiderPreservedLayer(map);
}

export function clearRiderPreservedModels(map: MapboxMap | null): void {
  if (!map) return;
  desiredSpecsByMap.set(map, EMPTY_RIDER_SPECS);
  appliedDesiredByMap.delete(map);
  const layer = layerByMap.get(map);
  if (layer) applyDesiredRiderSpecs(map, layer);
}

export function getRiderPreservedDebugState(map: MapboxMap): {
  loadState: string;
  loadError: string | null;
  hasRig: boolean;
  hasSpec: boolean;
  selfRidePosture: RiderGlbModelSpec["ridePosture"] | null;
  lod2State: "none" | "loading" | "ready" | "error";
  renderStats: { detailed: number; static: number; culled: number; outlined: number };
  toon: boolean;
} | null {
  return layerByMap.get(map)?.getDebugState() ?? null;
}
