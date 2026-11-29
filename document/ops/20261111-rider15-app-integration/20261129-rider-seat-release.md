# 11-29 자리 배정 릴리스

수행 agent: Codex. Chief 현장 확인 「툭툭이 보이지 않는다」 및 「커밋 푸시 배포해」 승인으로 진행한다. 대상은 로컬 77f21592(음수 신선도)와 UID 자리 배정·긴 프레임 횡가속도 보완이다. 서버/Rules/DB는 변경하지 않으며 Hosting만 배포한다.

실행 폴더: "C:\20.HDev\boxcycle". 임시 passlog 기록 함수·저장 버튼·전역 플래그·기록 전용 seatBlocked 필드를 제거했다. 기존 FPS 측정/비교 스위치/공통 시계 표시는 유지한다. 고정 실기록 fixture, 회귀시험, 오프라인 분석/사보타주 도구는 보존하고 dev-tools.json에 정식 등록했다. 변경 파일 중 기존 two-view 지표는 원문 보존하며 이번 커밋에서 제외한다.

제거 뒤 TypeScript·변경 eslint·프로덕션 빌드 통과. 빌드와 함께 실행한 quick은 1770 통과·실패0·시간초과취소2(기존 DOM 시험 conquest-loading-dom / guest-auth-notice-viewport)로 종료1이었다. 빌드 종료 후 두 시험을 따로 실행해 2/2 통과했다. 전체 quick 재검은 pre-push 훅으로 실행한다. 등록부 누락2개는 정식 도구 등록으로 보완했으며 check-dev-tools PASS(기존 temporary 만료 경고12개 유지).

앞선 최종 코드 검사는 전용35/35, quick1772/0, 사보타주7종, tsc/lint/tidy/dep 및 peer5종 통과. 프로덕션 빌드에는 기존 큰 청크 경고만 있다. 훅 우회나 기준 완화는 하지 않는다.

배포 완료. 코드 커밋 `0e56f947`, 재생 증거 `6e2615ad`와 기존 `77f21592`를 main2로 푸시했다. pre-commit eslint PASS. pre-push 전체 게이트는 시스템 시각이 02시대에서 09시대로 넘어간 첫 실행에서 DOM5개가 시간초과 취소되어 차단됐고, 훅 그대로 재실행해 quick1772/0(72.5초) 및 나머지 해당 게이트 모두 PASS로 푸시 완료했다. `--no-verify`는 사용하지 않았다.

루트 `npm run deploy:hosting`에서 tsc/Vite 빌드와 Firebase Hosting 배포가 종료0으로 완료됐다(275파일 중 새9파일 업로드). Rules·Functions·DB 배포는 하지 않았다.

운영 HTML 및 참조 JS/CSS7개+FPS 동적 JS1개를 HTTP200으로 읽어 로컬과 SHA-256/바이트 일치를 확인했다. index-BQrCuPOS.js·app-DllFy8q-.js·FpsPanel-D_iUopjZ.js가 반영됐다. 임시 `__spinPassLog`와 「추월기록 저장」 문자열이 로컬 JS에서 제거되었고 동일 FPS JS가 운영에 올라간 것을 확인했다. [운영 검증 JSON](20261129-seat-evidence/hosting-verification.json). 기존5000 개발 서버 HTTP200 유지. 기존 two-view 지표 변경은 포함하지 않고 보존했다.

수행 결과: 승인 범위의 커밋·푸시·Hosting 배포·운영 반영 확인 완료. 다음은 운영 앱 새로고침 후 일반 사용이며 별도 현장 재측정 요청은 없다.

재실행 명령:

```powershell
npm --prefix "C:\20.HDev\boxcycle\apps\web" run test:quick
Set-Location "C:\20.HDev\boxcycle"; npm run deploy:hosting
```

완료 확인 주소: https://boxcycle-dc2df.web.app — 새로고침 후 같은 Trail에서 추월/복귀를 확인한다. 현장 재시험용 passlog 버튼은 승인에 따라 제거되어 보이지 않는다.
