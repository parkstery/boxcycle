/**
 * 시드 커밋 진단 — 어떤 문서 쓰기가 에뮬레이터 REST 를 거부하는지 찾는다.
 * 격리 에뮬레이터 전용(운영 접속 없음).
 *
 * 실행:
 *   firebase emulators:exec --only firestore --project boxcycle-dc2df ^
 *   --config "C:\20.HDev\boxcycle\firebase.json" ^
 *   "node scripts/entry-read-audit/probe-seed.mjs"
 */

const FIRESTORE_HOST = "127.0.0.1:8080";
const PROJECT = "boxcycle-dc2df";
const DATABASE = "(default)";

function docName(path) {
  return `projects/${PROJECT}/databases/${DATABASE}/documents/${path}`;
}

async function commit(writes) {
  const body = {
    writes: writes.map((w) => ({ update: { name: docName(w.path), fields: w.fields } })),
  };
  const res = await fetch(
    `http://${FIRESTORE_HOST}/v1/projects/${PROJECT}/databases/${DATABASE}/documents:commit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
      body: JSON.stringify(body),
    },
  );
  const text = await res.text();
  return { ok: res.ok, status: res.status, text: text.slice(0, 300) };
}

const cases = [
  {
    label: "string",
    path: "probe/a",
    fields: { userId: { stringValue: "u1" } },
  },
  {
    label: "integer",
    path: "probe/b",
    fields: { n: { integerValue: "7" } },
  },
  {
    label: "double",
    path: "probe/c",
    fields: { n: { doubleValue: 1.5 } },
  },
  {
    label: "timestamp",
    path: "probe/d",
    fields: { t: { timestampValue: "2026-11-30T00:00:00.000Z" } },
  },
  {
    label: "null",
    path: "probe/e",
    fields: { t: { nullValue: null } },
  },
  {
    label: "array-empty-values",
    path: "probe/f",
    fields: { a: { arrayValue: { values: [] } } },
  },
  {
    label: "array-empty-bare",
    path: "probe/g",
    fields: { a: { arrayValue: {} } },
  },
  {
    label: "array-values",
    path: "probe/h",
    fields: { a: { arrayValue: { values: [{ doubleValue: 1 }, { doubleValue: 2 }] } } },
  },
  {
    label: "map",
    path: "probe/i",
    fields: { m: { mapValue: { fields: { k: { stringValue: "v" } } } } },
  },
  {
    label: "map-nested-null",
    path: "probe/j",
    fields: {
      m: { mapValue: { fields: { k: { stringValue: "v" }, z: { nullValue: null } } } },
    },
  },
];

let failed = 0;
for (const c of cases) {
  const res = await commit([{ path: c.path, fields: c.fields }]);
  console.log(`${res.ok ? "OK  " : "FAIL"} ${c.label} (${res.status}) ${res.ok ? "" : res.text}`);
  if (!res.ok) failed += 1;
}
console.log(`\nfailed=${failed}/${cases.length}`);
