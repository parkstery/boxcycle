# 12-03 HANDOFF 완료 내역

- 지도: 펄스 합류 배포, E2E1·quick1866 PASS.
- 3단계(Codex): 공개 Trail 40명·만석 시 같은 코스 직접 선택 구현. 38+6→2 승인, 좌석 재사용, E2E4·Functions307 PASS.
- 운영 배포·대조 완료(Codex): 함수 5개·Hosting·Firestore·양쪽 RTDB Rules, 전환 시 리스 0.
- 다인 비용 2단계 관전 42069fe3 운영 반영. 작업 큐 204 확인, 운영 과금 미계측.
- 라이더(Codex): 밀집 Trail Firestore 전체→16+요약. 단위14·replay25·빌드·실앱1 통과. RTDB 단절 시 개별 원본 유지 확인. `c64b909a` 운영 반영.
- RTDB 데모(Codex·MiniMax): 10·20·50명→타인4명 구독 하향 −59·80·92%. [설계·재현](20261119-firestore-read-audit/10-multi-rider-relay-design.md).
- 비용분석(MiniMax Code): 11월 ₩394 완전 재현(6job→8job·184 count·무료 93 초과분 91). 스케줄 8종 필수성 판정. [문서](../reference/operations/261202-Firebase-비용-분석-Cloud-Scheduler와-스케줄-필수성.md). 코드·배포 없음.
- 배포(Codex): 871eb292·e0e7e36f·d9b2ae1f push, Functions 3개·Hosting 완료. SHA 일치·미인증 401.
- MiniMax: 기계 작업만, Codex 감리.
- 동행 튐: 시계차 1.734초 보정 운영 반영. [실기록 2쌍과 누적 조사](../archive/261005-RTW-동행-위치-동기화와-반복진동-해결-결과보고.md).
- 퍼블릭 이름·닉네임 운영 반영. 입문 확대 6건 timeout 이력.
