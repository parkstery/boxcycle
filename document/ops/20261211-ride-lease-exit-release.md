# 12-11 창 닫기·새로고침 때 주행 잠금 해제

수행: Claude Code(Opus 5.5) 직접. Chief 지시 「창을 닫거나 새로고침할 때 서버에 잠금해제 한 번 보내자」.

## 문제

주행 중 「주행 종료」 없이 창을 닫거나 새로고침하면 서버 잠금(`activeRides/{uid}`, 90초)이 남아 새 창이 「다른 기기에서 주행 중입니다」로 막힌다. 새 창은 다른 rideId 라서 최대 90초를 기다려야 했다.

## 변경

| 파일 | 내용 |
|---|---|
| `C:\20.HDev\boxcycle\apps\web\src\hooks\useActiveRide.ts` | `pagehide`(뒤로 가기 캐시 보관 `persisted` 제외)에서 해제 한 번. 토큰은 마지막 acquire·renew 에 쓴 것을 기억해 쓴다 |
| `C:\20.HDev\boxcycle\apps\web\src\lib\ride\repo\activeRide.ts` | `releaseActiveRideOnExit` — `navigator.sendBeacon` text/plain(사전 확인 없음), 없으면 `fetch keepalive` |
| `C:\20.HDev\boxcycle\functions\src\activeRide.ts` | text/plain 본문의 토큰으로 **release 만** 받는다(`parseReleaseBeacon`). acquire·renew 는 종전처럼 Authorization 헤더만 |
| `C:\20.HDev\boxcycle\apps\web\e2e\active-ride.spec.ts` | 비콘 API 1건, 실앱 새로고침 후 즉시 재시작 1건 추가 |

전달되지 않으면(브라우저·폰 강제 종료 등) 종전처럼 90초 뒤 풀린다.

## 검증

- PASS: `npm.cmd --prefix "C:\20.HDev\boxcycle\apps\web" run test:e2e:active-ride` — 5 passed(2.4분). 비콘: 토큰 없음 401, acquire 400, release 200 후 즉시 acquire 200. 실앱: 주행 중 새로고침 → 헤더 없는 release 비콘 전송 → 바로 주행 시작(80초 이내, 「다른 기기」 메시지 없음).
- PASS: `npm.cmd --prefix "C:\20.HDev\boxcycle\functions" test` 319/0, `node "C:\20.HDev\boxcycle\apps\web\scripts\test-quick.mjs"` 1871/0, 웹 `tsc -b`·eslint, functions tsc.
- 미확인: 실제 창 닫기(탭 X)·폰 앱 전환 후 종료. Playwright 는 새로고침으로 확인했다.
- 미커밋·미배포. 배포 시 **Functions(activeRide) → Hosting** 순서가 필요하다(화면이 먼저 가면 비콘이 옛 서버에 400으로 거절되고 종전처럼 90초 대기).
