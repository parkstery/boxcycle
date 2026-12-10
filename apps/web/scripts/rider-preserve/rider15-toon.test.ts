import assert from "node:assert/strict";
import test from "node:test";
import { DataTexture, Mesh, MeshToonMaterial, SkinnedMesh } from "three";
import { PreservedRiderStatic } from "../../src/lib/riderPrototype/preservedRiderStatic.ts";
import { Rider15Rig } from "../../src/lib/riderPrototype/rider15Rig.ts";
import { getRiderModelProfile } from "../../src/lib/riderPrototype/riderModelProfile.ts";
import { RiderPaletteKit } from "../../src/lib/riderPrototype/riderPaletteKit.ts";
import {
  RIDER_TOON_OUTLINE_MAX_DEFAULT,
  RIDER_TOON_OUTLINE_NAME,
  RIDER_TOON_STORAGE_KEY,
  applyRiderToonMaterials,
  attachRiderToonOutlines,
  effectiveRiderToonOutlineMax,
  isRiderToonEnabled,
  pickRiderToonOutlineIds,
  readRiderToonOutlineMax,
  readRiderToonSearch,
  readRiderToonSearchChoice,
  resetRiderToonStateForTests,
  riderToonOutlineMaterial,
  riderToonPeerOutlinesAllowed,
  setRiderToonEnabled,
  setRiderToonPeerOutlines,
  subscribeRiderToon,
} from "../../src/lib/riderPrototype/riderToon.ts";
import { attachRider15PaletteStubMaps, loadPreservedTestGlb } from "./rider-glb-test-loader.ts";

const CANDIDATE = "20261130-144134-e497c9cf";

function meshesOf(root: import("three").Object3D): Mesh[] {
  const out: Mesh[] = [];
  root.traverse((item) => { if (item instanceof Mesh) out.push(item); });
  return out;
}

test("스위치는 ridertoon=1 일 때만 켜지고 윤곽선 인원은 toonlines 로만 바뀐다", () => {
  assert.equal(readRiderToonSearch(""), false);
  assert.equal(readRiderToonSearch("?ridertoon=0"), false);
  assert.equal(readRiderToonSearch("?fps=1&ridertoon=1"), true);
  assert.equal(readRiderToonOutlineMax(""), RIDER_TOON_OUTLINE_MAX_DEFAULT);
  assert.equal(readRiderToonOutlineMax("?toonlines=0"), 0);
  assert.equal(readRiderToonOutlineMax("?toonlines=8"), 8);
  assert.equal(readRiderToonOutlineMax("?toonlines=-1"), RIDER_TOON_OUTLINE_MAX_DEFAULT);
  assert.equal(readRiderToonOutlineMax("?toonlines=x"), RIDER_TOON_OUTLINE_MAX_DEFAULT);
});

test("비교 스위치: 기본 켜짐(12-11), 선택은 저장·알림되고 주소 값이 저장값보다 앞선다", () => {
  const store = new Map<string, string>();
  const previous = Reflect.get(globalThis, "localStorage");
  Reflect.set(globalThis, "localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
  });
  try {
    resetRiderToonStateForTests();
    assert.equal(isRiderToonEnabled(), true, "기본 켜짐");
    store.set("rtw.riderToon", "0");
    resetRiderToonStateForTests();
    assert.equal(isRiderToonEnabled(), true, "옛 키의 「끔」은 무시");
    const seen: boolean[] = [];
    const off = subscribeRiderToon((value) => seen.push(value));
    setRiderToonEnabled(false);
    setRiderToonEnabled(false);
    assert.deepEqual(seen, [false], "같은 값은 다시 알리지 않는다");
    assert.equal(store.get(RIDER_TOON_STORAGE_KEY), "0");
    off();
    resetRiderToonStateForTests();
    assert.equal(isRiderToonEnabled(), false, "다음 화면도 저장된 선택");
    assert.equal(readRiderToonSearchChoice("?ridertoon=0"), false);
    assert.equal(readRiderToonSearchChoice("?ridertoon=1"), true);
    assert.equal(readRiderToonSearchChoice("?x=1"), null);
  } finally {
    resetRiderToonStateForTests();
    Reflect.set(globalThis, "localStorage", previous);
  }
});

test("자동 품질이 동행 윤곽선을 끄면 본인 1명만 남는다", () => {
  resetRiderToonStateForTests();
  assert.equal(riderToonPeerOutlinesAllowed(), true);
  assert.equal(effectiveRiderToonOutlineMax(4, true), 4);
  assert.equal(effectiveRiderToonOutlineMax(4, false), 1);
  assert.equal(effectiveRiderToonOutlineMax(0, false), 0);
  setRiderToonPeerOutlines(false);
  const sizes = new Map([["live-self", Infinity], ["b", 120]]);
  assert.deepEqual([...pickRiderToonOutlineIds(sizes, effectiveRiderToonOutlineMax(4, riderToonPeerOutlinesAllowed()))], ["live-self"]);
  resetRiderToonStateForTests();
});

test("윤곽선 대상은 본인 먼저, 그다음 화면 크기가 큰 순서로 최대 인원까지", () => {
  const sizes = new Map([["a", 40], ["live-self", Infinity], ["b", 120], ["c", 80]]);
  assert.deepEqual([...pickRiderToonOutlineIds(sizes, 3)], ["live-self", "b", "c"]);
  assert.deepEqual([...pickRiderToonOutlineIds(sizes, 0)], []);
  assert.deepEqual([...pickRiderToonOutlineIds(new Map([["a", 1], ["b", 2]]), 1)], ["b"]);
});

test("만화 재질은 이름·map·법선을 지키고 팔레트 키트가 그 재질을 칠한다", async () => {
  const gltf = await loadPreservedTestGlb(CANDIDATE, "rider-gestures.glb");
  attachRider15PaletteStubMaps(gltf.scene);
  const before = meshesOf(gltf.scene).map((mesh) => {
    const material = mesh.material as import("three").MeshBasicMaterial;
    return { material, name: material.name, map: material.map, normal: mesh.geometry.getAttribute("normal") != null };
  });
  assert.ok(before.every((item) => !item.normal), "rider15 GLB 는 법선이 없다(12-10 확인)");
  const swapped = applyRiderToonMaterials(gltf.scene);
  assert.equal(swapped, new Set(before.map((item) => item.material)).size);
  meshesOf(gltf.scene).forEach((mesh, index) => {
    const material = mesh.material as MeshToonMaterial;
    assert.ok(material instanceof MeshToonMaterial);
    assert.equal(material.name, before[index]!.name);
    assert.equal(material.map, before[index]!.map);
    assert.ok(material.gradientMap);
    assert.ok(mesh.geometry.getAttribute("normal"));
  });
  const rig = new Rider15Rig(gltf, getRiderModelProfile("rider15"));
  try {
    const material = meshesOf(rig.object)[0]!.material as MeshToonMaterial;
    const kit = RiderPaletteKit.ofMaterialForTests(material);
    assert.ok(kit, "팔레트 키트가 만화 재질을 잡는다");
    const selfMap = material.map;
    const peerTexture = new DataTexture(new Uint8Array(4), 1, 1);
    kit.injectKitTextureForTests("peer", peerTexture);
    rig.setVisualKind("peer");
    assert.equal(material.map, peerTexture, "동행 색 텍스처로 바뀐다");
    rig.setVisualKind("self");
    assert.equal(material.map, selfMap);
  } finally { rig.dispose(); }
});

test("윤곽선은 원본의 geometry·skeleton·bindMatrix·모프 배열을 그대로 참조하고 동작을 따라간다", async () => {
  const gltf = await loadPreservedTestGlb(CANDIDATE, "rider-gestures.glb");
  attachRider15PaletteStubMaps(gltf.scene);
  applyRiderToonMaterials(gltf.scene);
  const rig = new Rider15Rig(gltf, getRiderModelProfile("rider15"));
  const sources = meshesOf(rig.object);
  const group = attachRiderToonOutlines(rig.object, rig.object);
  rig.installThumbClips(gltf.animations);
  try {
    assert.equal(group.name, RIDER_TOON_OUTLINE_NAME);
    assert.equal(group.parent, rig.object);
    assert.equal(group.children.length, sources.length);
    group.children.forEach((child, index) => {
      const outline = child as SkinnedMesh;
      const source = sources[index] as SkinnedMesh;
      assert.equal(outline.material, riderToonOutlineMaterial());
      assert.equal(outline.geometry, source.geometry);
      assert.ok(source instanceof SkinnedMesh && outline instanceof SkinnedMesh);
      assert.equal(outline.skeleton, source.skeleton);
      assert.ok(outline.bindMatrix.equals(source.bindMatrix));
      assert.equal(outline.morphTargetInfluences, source.morphTargetInfluences, "같은 배열 참조");
    });
    // 동작 클립 복제·이름 탐색에 윤곽선이 끼지 않는다.
    const morph = sources.find((mesh) => mesh.name === "P176_Rider_Morph")!;
    assert.equal(rig.object.getObjectByName("P176_Rider_Morph"), morph);
    const outlineMorph = group.children.find((child) => child.userData.riderToonOutlineOf === "P176_Rider_Morph") as Mesh;
    rig.setThumbGesture("fighting", 1.2);
    rig.setPhase(0.4, 0.4);
    const index = morph.morphTargetDictionary!["Correct_Fighting_R_21"]!;
    assert.ok(morph.morphTargetInfluences![index]! > 0.9);
    assert.equal(outlineMorph.morphTargetInfluences![index], morph.morphTargetInfluences![index]);
    // 그릴 때 원본 자리를 그대로 쓴다.
    rig.object.position.set(1, 2, 3);
    rig.object.updateMatrixWorld(true);
    outlineMorph.onBeforeRender(null as never, null as never, null as never, null as never, null as never, null as never);
    assert.ok(outlineMorph.matrixWorld.equals(morph.matrixWorld));
    assert.ok((outlineMorph as SkinnedMesh).bindMatrixInverse.equals((morph as SkinnedMesh).bindMatrixInverse));
  } finally { rig.dispose(); }
});

test("LOD2 는 정점색을 지닌 만화 재질이 되고 정점색 키트가 그대로 동작한다", async () => {
  const gltf = await loadPreservedTestGlb(CANDIDATE, "rider-lod2.glb");
  applyRiderToonMaterials(gltf.scene);
  const staticRider = new PreservedRiderStatic(gltf.scene, getRiderModelProfile("rider15"));
  try {
    const mesh = meshesOf(staticRider.object)[0]!;
    const material = mesh.material as MeshToonMaterial;
    assert.ok(material instanceof MeshToonMaterial);
    assert.equal(material.vertexColors, true);
    assert.ok(mesh.geometry.getAttribute("normal"));
    const selfColor = mesh.geometry.getAttribute("color");
    staticRider.setVisualKind("peer");
    assert.notEqual(mesh.geometry.getAttribute("color"), selfColor);
    staticRider.setVisualKind("self");
    assert.equal(mesh.geometry.getAttribute("color"), selfColor);
  } finally { staticRider.dispose(); }
});
