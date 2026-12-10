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

## 12-10 HANDOFF에서 이동

11-30 접속 read: MiniMax 실측+중복제거 구현PASS, 접속봉우리 효과작음(에뮬레이터 빈 컬렉션). [09감리](20261119-firestore-read-audit/09-entry-read-review.md).
TTL백필(접속당 최대500) 제거 완료(Claude직접, quick1826/0·build·실앱E2E PASS). 공개목록 스냅샷 1문서(Functions·Rules·앱) 구현·검증 완료(fn307/0·emu8/8·quick1826/0·E2E). 배포 완료(29058922, 스냅샷 48행 생성). 다음: Chief 실기기 퍼블릭 목록·이름 확인, 콘솔 봉우리 비교. 밀집표시 091a7e19 배포. 게스트84→19요청(최근10·주행중 스냅샷), 완주 앱약20·하이라이트32→2(27c365ee 배포, 에뮬레이터 실측). 도로망 사용자별 묶음은 장래 검토(09 기록). 기존결함 ride-entry 5종 FAIL(오늘 이전부터) 별도 조사.
