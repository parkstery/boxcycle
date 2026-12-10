/**
 * 라이더 만화 음영·윤곽선(12-10 Chief 결정). 확정 전 비교용: FPS 패널 스위치 또는 `?ridertoon=1|0`(12-11).
 *
 * GLB·뼈·모프·클립은 그대로 두고 그리는 단계만 바꾼다.
 * - 재질: 원래 재질의 이름·map·color·정점색을 그대로 옮긴 `MeshToonMaterial`(3단 음영).
 *   이름이 같아야 색 키트(팔레트·정점색)가 그대로 칠한다. 색 키트보다 **먼저** 바꾼다.
 * - 윤곽선: 원본과 같은 geometry·skeleton·bindMatrix·`morphTargetInfluences` 배열을
 *   참조하는 뒷면 메시를 법선 방향으로 0.5 cm 밀어 그린다. 모프 값은 복사하지 않는다.
 */
import {
  BackSide,
  Color,
  DataTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  SkinnedMesh,
  type Material,
  type Object3D,
  type Texture,
} from "three";

/** 윤곽선 두께(m) — Chief 12-10: 0.5 cm. */
const RIDER_TOON_OUTLINE_WIDTH_M = 0.005;
const RIDER_TOON_OUTLINE_COLOR = 0x151515;
/** 윤곽선을 그리는 최대 인원(본인 포함). Chief 12-11 확정 4명. `?toonlines=N` 은 측정용. */
export const RIDER_TOON_OUTLINE_MAX_DEFAULT = 4;
/** 3단 음영 밝기(시안 뷰어와 같은 70~255). */
const RIDER_TOON_GRADIENT_STEPS = [70, 163, 255] as const;
export const RIDER_TOON_OUTLINE_NAME = "rider-toon-outlines";

function search(): string {
  return typeof window === "undefined" ? "" : window.location.search;
}

export function readRiderToonSearch(value: string): boolean {
  return readRiderToonSearchChoice(value) === true;
}

export function readRiderToonOutlineMax(value: string): number {
  try {
    const raw = new URLSearchParams(value).get("toonlines");
    if (raw == null || raw === "") return RIDER_TOON_OUTLINE_MAX_DEFAULT;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 && parsed <= 64 ? parsed : RIDER_TOON_OUTLINE_MAX_DEFAULT;
  } catch {
    return RIDER_TOON_OUTLINE_MAX_DEFAULT;
  }
}

/** 비교용 선택 저장 키(12-11 Chief: 확정 전까지 켬·끔을 골라 비교). */
/** 12-11 Chief 「윤곽선 기본」: 키를 바꿔 기본 꺼짐 시절의 「끔」 선택을 버린다. */
export const RIDER_TOON_STORAGE_KEY = "rtw.riderToon.v2";

/** 주소 `ridertoon=1|0` 이 있으면 그 값, 없으면 null. */
export function readRiderToonSearchChoice(value: string): boolean | null {
  try {
    const raw = new URLSearchParams(value).get("ridertoon");
    return raw === "1" ? true : raw === "0" ? false : null;
  } catch {
    return null;
  }
}

/** 12-11 Chief: 기본 켜짐. 이 기기에서 「끔」을 고른 경우만 끈다. */
function readStoredChoice(): boolean {
  try {
    return typeof localStorage === "undefined" || localStorage.getItem(RIDER_TOON_STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

let enabledState: boolean | undefined;
const listeners = new Set<(enabled: boolean) => void>();

/** 만화 음영·윤곽선 사용 여부. 주소 값이 저장된 선택보다 앞선다. 기본은 꺼짐. */
export function isRiderToonEnabled(): boolean {
  if (enabledState === undefined) enabledState = readRiderToonSearchChoice(search()) ?? readStoredChoice();
  return enabledState;
}

/** 비교 스위치(FPS 패널)에서 켜고 끈다. 선택은 이 기기에 남고, 라이더 레이어가 모델을 다시 연다. */
export function setRiderToonEnabled(enabled: boolean): void {
  if (isRiderToonEnabled() === enabled) return;
  enabledState = enabled;
  try {
    localStorage.setItem(RIDER_TOON_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    /* 저장이 막혀도 이번 화면에는 적용한다 */
  }
  for (const listener of [...listeners]) listener(enabled);
}

export function subscribeRiderToon(listener: (enabled: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 시험용 — 상태를 처음으로 돌린다. */
export function resetRiderToonStateForTests(): void {
  enabledState = undefined;
  peerOutlinesAllowed = true;
  listeners.clear();
}

/**
 * 자동 품질 마지막 단계에서 동행 윤곽선을 끈다(12-11 Chief: 본인 윤곽선은 유지).
 * 만화가 꺼져 있으면 영향이 없다.
 */
let peerOutlinesAllowed = true;
export function setRiderToonPeerOutlines(allowed: boolean): void {
  peerOutlinesAllowed = allowed;
}
export function riderToonPeerOutlinesAllowed(): boolean {
  return peerOutlinesAllowed;
}

export function riderToonOutlineMax(): number {
  return readRiderToonOutlineMax(search());
}

/** 동행 윤곽선이 막혔으면 본인 1명만. */
export function effectiveRiderToonOutlineMax(max: number, peersAllowed: boolean): number {
  return peersAllowed ? max : Math.min(1, max);
}

let gradient: DataTexture | null = null;
function toonGradient(): DataTexture {
  if (gradient) return gradient;
  const texture = new DataTexture(Uint8Array.from(RIDER_TOON_GRADIENT_STEPS), RIDER_TOON_GRADIENT_STEPS.length, 1, RedFormat);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  gradient = texture;
  return texture;
}

type SourceSurface = Material & {
  color?: Color;
  map?: Texture | null;
  vertexColors?: boolean;
};

function toToon(source: SourceSurface): MeshToonMaterial {
  const toon = new MeshToonMaterial({
    color: source.color instanceof Color ? source.color.clone() : new Color(0xffffff),
    map: source.map ?? null,
    vertexColors: source.vertexColors === true,
    gradientMap: toonGradient(),
    transparent: source.transparent,
    opacity: source.opacity,
    alphaTest: source.alphaTest,
    side: source.side,
  });
  toon.name = source.name;
  Object.assign(toon.userData, source.userData);
  return toon;
}

/**
 * 모델의 재질을 만화 음영으로 바꾼다. 법선이 없는 메시는 로드 후 계산한다(파일엔 넣지 않는다).
 * 같은 재질을 쓰던 메시는 같은 만화 재질을 함께 쓴다. 원래 재질만 해제하고 텍스처는 그대로 옮긴다.
 * 바꾼 재질 수를 돌려준다.
 */
export function applyRiderToonMaterials(root: Object3D): number {
  const swapped = new Map<Material, MeshToonMaterial>();
  const swap = (material: Material): Material => {
    if (material instanceof MeshToonMaterial) return material;
    let toon = swapped.get(material);
    if (!toon) {
      toon = toToon(material as SourceSurface);
      swapped.set(material, toon);
    }
    return toon;
  };
  root.traverse((item) => {
    if (!(item instanceof Mesh)) return;
    if (!item.geometry.getAttribute("normal")) item.geometry.computeVertexNormals();
    item.material = Array.isArray(item.material) ? item.material.map(swap) : swap(item.material);
  });
  for (const material of swapped.keys()) material.dispose();
  return swapped.size;
}

let outlineMaterial: MeshBasicMaterial | null = null;
/** 모든 라이더가 함께 쓰는 윤곽선 재질 — 레이어 해제 때 개별로 버리지 않도록 리그와 따로 둔다. */
export function riderToonOutlineMaterial(): MeshBasicMaterial {
  if (outlineMaterial) return outlineMaterial;
  const material = new MeshBasicMaterial({ color: RIDER_TOON_OUTLINE_COLOR, side: BackSide });
  material.name = "rider-toon-outline";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRiderOutlineWidth = { value: RIDER_TOON_OUTLINE_WIDTH_M };
    // 스키닝·모프가 끝난 위치를 보기 공간에서 법선 방향으로 민다.
    // 보기 공간 = 라이더 m 단위 공간이라(지도 행렬은 projection 쪽) 두께가 m 그대로다.
    shader.vertexShader = `uniform float uRiderOutlineWidth;\n${shader.vertexShader}`.replace(
      "#include <project_vertex>",
      `vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
#ifdef USE_SKINNING
vec3 riderOutlineNormal = normalMatrix * objectNormal;
#else
vec3 riderOutlineNormal = normalMatrix * normal;
#endif
mvPosition.xyz += normalize( riderOutlineNormal ) * uRiderOutlineWidth;
gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  material.customProgramCacheKey = () => "rider-toon-outline-v1";
  outlineMaterial = material;
  return material;
}

/** 윤곽선 메시 하나. 원본과 geometry·skeleton·bindMatrix·모프 배열을 공유한다. */
function createRiderToonOutlineMesh(source: Mesh): Mesh {
  const material = riderToonOutlineMaterial();
  let outline: Mesh;
  if (source instanceof SkinnedMesh) {
    const skinned = new SkinnedMesh(source.geometry, material);
    skinned.bindMode = source.bindMode;
    skinned.bind(source.skeleton, source.bindMatrix);
    outline = skinned;
  } else {
    outline = new Mesh(source.geometry, material);
  }
  // 같은 배열 참조 — 페달링·자세·손 보정 모프를 그대로 따라간다.
  if (source.morphTargetInfluences) outline.morphTargetInfluences = source.morphTargetInfluences;
  if (source.morphTargetDictionary) outline.morphTargetDictionary = source.morphTargetDictionary;
  outline.name = `${source.name}-toon-outline`;
  outline.userData.riderToonOutlineOf = source.name;
  outline.frustumCulled = false;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.matrixAutoUpdate = false;
  outline.matrixWorldAutoUpdate = false;
  // 원본이 놓인 자리(바퀴 노드 회전 포함)를 그릴 때마다 그대로 쓴다.
  outline.onBeforeRender = () => {
    outline.matrixWorld.copy(source.matrixWorld);
    if (outline instanceof SkinnedMesh && source instanceof SkinnedMesh) {
      outline.bindMatrixInverse.copy(source.bindMatrixInverse);
    }
  };
  return outline;
}

/**
 * 리그의 상세 메시마다 윤곽선을 만들어 `host` 아래 한 묶음으로 둔다.
 * 묶음을 모델 루트 밖에 두므로 상체 동작용 복제(`installThumbClips`)·뼈 이름 탐색에 끼지 않는다.
 * 원본 메시 목록은 붙이기 전에 모은다.
 */
export function attachRiderToonOutlines(host: Object3D, modelRoot: Object3D): Group {
  const sources: Mesh[] = [];
  modelRoot.traverse((item) => {
    if (item instanceof Mesh && item.userData.riderToonOutlineOf === undefined) sources.push(item);
  });
  const group = new Group();
  group.name = RIDER_TOON_OUTLINE_NAME;
  for (const source of sources) group.add(createRiderToonOutlineMesh(source));
  host.add(group);
  return group;
}

/**
 * 윤곽선을 그릴 라이더를 고른다. 본인은 항상, 나머지는 직전 프레임 화면 크기가 큰 순서로.
 * LOD2 로 그리는 라이더는 후보가 아니다(호출자가 크기 목록에서 뺀다).
 */
export function pickRiderToonOutlineIds(
  sizes: ReadonlyMap<string, number>,
  max: number,
  selfId = "live-self",
): Set<string> {
  const picked = new Set<string>();
  if (max <= 0) return picked;
  if (sizes.has(selfId)) picked.add(selfId);
  const others = [...sizes].filter(([id]) => id !== selfId).sort((a, b) => b[1] - a[1]);
  for (const [id] of others) {
    if (picked.size >= max) break;
    picked.add(id);
  }
  return picked;
}
