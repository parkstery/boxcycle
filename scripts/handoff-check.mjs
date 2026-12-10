#!/usr/bin/env node
// 수퍼바이저 인수 점검 (읽기 전용). 파일·git 을 바꾸지 않는다.
//   node scripts/handoff-check.mjs            요약 출력
//   node scripts/handoff-check.mjs --check    HANDOFF 크기 초과·낡음이면 exit 1
//   node scripts/handoff-check.mjs --verbose  변경 파일과 최신 문서도 표시
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const handoffPath = path.join(root, 'document/ops/HANDOFF.md');
const MAX_BYTES = 8 * 1024;
const STALE_MIN = 30; // 마지막 변경이 HANDOFF 보다 이만큼 새로우면 낡은 것으로 본다
const check = process.argv.includes('--check');
const verbose = process.argv.includes('--verbose');

const git = (...args) => {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 90000, maxBuffer: 16 * 1024 * 1024 }).trimEnd();
  } catch (e) {
    return `(git ${args[0]} 실패: ${String(e.message).split('\n')[0]})`;
  }
};
const kst = (ms) => new Date(ms + 9 * 3600e3).toISOString().replace('T', ' ').slice(0, 16) + ' KST';
const warns = [];

// 1. HANDOFF 자체
const stat = fs.statSync(handoffPath);
const text = fs.readFileSync(handoffPath, 'utf8');
const owner = text.split('\n').find((l) => /^\|\s*담당\s*\|/.test(l));
if (stat.size > MAX_BYTES) warns.push(`HANDOFF ${stat.size}바이트 — 8KiB 초과. 완료 내역은 보존 기록으로 옮긴다.`);
if (!owner) warns.push('「담당」 표 줄이 없다. 인수하면 먼저 자기 이름과 시각을 적는다.');

// 2. git 상태
const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
const [head, lastCommitSeconds] = git('log', '-1', '--format=%h%n%ct').split('\n');
const status = git('status', '--porcelain=v1', '-z', '--untracked-files=normal');
if (status.startsWith('(git ')) warns.push(status);
const entries = status.split('\0');
const files = [];
for (let i = 0; i < entries.length; i++) {
  const entry = entries[i];
  if (entry[2] !== ' ') continue;
  const state = entry.slice(0, 2);
  files.push(entry.slice(3));
  if (/[RC]/.test(state)) i++;
}

// 3. 가장 최근에 바뀐 파일 vs HANDOFF
const timed = files
  .map((p) => { try { return { p, t: fs.statSync(path.join(root, p)).mtimeMs }; } catch { return null; } })
  .filter((f) => f && !f.p.endsWith('HANDOFF.md') && !f.p.startsWith('.out/'))
  .sort((a, b) => b.t - a.t);
const lastCommit = Number(lastCommitSeconds) * 1000;
const newest = Math.max(timed[0]?.t ?? 0, Number.isFinite(lastCommit) ? lastCommit : 0);
if (newest - stat.mtimeMs > STALE_MIN * 60e3) {
  warns.push(`HANDOFF(${kst(stat.mtimeMs)})가 마지막 변경(${kst(newest)})보다 ${Math.round((newest - stat.mtimeMs) / 60e3)}분 오래됐다. ` +
    '묶음 README·최신 결과 파일과 git diff 를 대조한다.');
}

const next = text.split(/^## 다음 한 걸음[^\n]*\n/m)[1]?.split(/^## /m)[0];
const nextLink = next?.match(/\[[^\]\n]+\]\(([^)\n]+)\)/)?.[1];
console.log(`브랜치 ${branch} · HEAD ${head} · 변경 ${files.length}개 · HANDOFF ${stat.size}/${MAX_BYTES}바이트`);
console.log(`다음 작업: ${nextLink ? path.posix.join('document/ops', nextLink) : 'document/ops/HANDOFF.md#다음-한-걸음'}`);
if (warns.length === 0) console.log('OK — HANDOFF 크기·최신성 이상 없음');
else warns.forEach((w) => console.log(`WARN ${w}`));

if (verbose) {
  const ab = git('rev-list', '--left-right', '--count', 'HEAD...@{upstream}');
  if (/^\d+\s+\d+$/.test(ab)) {
    const [ahead, behind] = ab.split(/\s+/);
    console.log(`원격 대비 앞 ${ahead} / 뒤 ${behind}`);
  }
  console.log('\n== 최근 변경 파일 5개 ==');
  timed.slice(0, 5).forEach((f) => console.log(`${kst(f.t)}  ${f.p}`));

  const opsDir = path.join(root, 'document/ops');
  const results = [];
  for (const d of fs.readdirSync(opsDir, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    for (const f of fs.readdirSync(path.join(opsDir, d.name))) {
      if (!f.endsWith('.md')) continue;
      try { results.push({ p: `document/ops/${d.name}/${f}`, t: fs.statSync(path.join(opsDir, d.name, f)).mtimeMs }); } catch { /* skip */ }
    }
  }
  results.sort((a, b) => b.t - a.t);
  console.log('\n== 최신 결과·지시 파일 5개 ==');
  results.slice(0, 5).forEach((f) => console.log(`${kst(f.t)}  ${f.p}`));
}
if (check && warns.length) process.exit(1);
