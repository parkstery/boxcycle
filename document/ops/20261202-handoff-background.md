# HANDOFF 보존 기록 — 2026-12-02

`document/ops/HANDOFF.md` 가 8KB 제한에 닿아 11-29 항목 원문을 여기로 옮긴다. **내용은 삭제하지 않았다.**
직전 보존 기록: [11-29 보존 기록](20261129-handoff-background.md) · [11-27 보존 기록](20261127-handoff-background.md)

---

**11-29 자원정책 첫 구현(Codex)**: Chief 측정선행금지·제안순실행지시. 표시30공통(60쿼리무시)·비주행예약취소/시작준비보존→UI좌표200ms→presence중복조회차단. [기록](20261111-rider15-app-integration/20261129-device-resource-strategy.md#실행-결과--11-29-codex). quick1799/0·build·의존방향·실앱E2E1 PASS. 전체화면60초실측/실폰미실행. UI/센서/저장/동기화보존·미커밋/미배포.

**11-29 LAN 주행 종료 복구·공용지침(Codex)**: 종료눌러도계속주행 제보·pause FPS0확인. LAN HTTP에서 crypto.randomUUID미제공 확인→종료기록예외→idle미도달 수정(rideRecordId신규·종료/인터벌2훅·App재시도가드). UI유지. [기록](20261111-rider15-app-integration/20261129-end-record-and-shared-guidance.md). 전용3·실앱E2E1(3·2·1/카메라/pause/resume/종료/결과)·quick1793/0·build PASS. LAN하나·임의UI변경금지·전체주행흐름검증 공용지침 반영. 종료재시도→실폰확인 남음. 커밋/푸시/배포없음.

11-29 시작/카메라복구는 [기록](20261111-rider15-app-integration/20261129-start-staging-regression.md): staging내부paused오판수정·E2E1·quick1790/0. 기존「pause완료」판정의시작검증누락/초기E2E실패보존. App은이후종료가드수정됨.
동행 툭툭 원인 미확정. 6인 저FPS, 재생25/0·공백2 FAIL.

**11-29 LAN 인증(Codex)**: 192.168.219.107 승인·재조회·설정API200 PASS. 기존5000으로 로그인 재시도. [기록](20261111-rider15-app-integration/20261129-thermal-display.md#lan-인증-후속).

11-29 발열1·2·3 기본 구현/검증은 [기록](20261111-rider15-app-integration/20261129-thermal-display.md). 모바일30fps·비가시중지·재그리기억제·화면LOD, quick1786/0·peer25·WebGL검증. 후속은 위시작/종료회귀기록우선. 운영미배포·기존two-view변경보존.

11-29 자리배정 릴리스 [기록](20261111-rider15-app-integration/20261129-rider-seat-release.md).
