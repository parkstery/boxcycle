# 밀집 표시 렌더 연결 감리

2026-11-29 Codex Supervisor. MiniMax 구현을 감리하며 확인한 연결 결함. 07/09/10의 보존 계약을 유지한다.

1. **경로 커널 불일치**: 현행 정본 `lib/rider/riderTurn.ts`의 `RIDER_CURVE_HALF_SPAN_M=13.5`. MapView의rawself/peer/출발선이모두이를쓴다. 새passing코드의`DENSE_ROUTE_HALF_SPAN_M=4`는다른곡선이다. longitudinal0→비0에서13.5m곡선→4m곡선으로전환되어위치/접선이끊길수있다. **기존상수를import하여사용**, 시험도실제13.5m기준/동일rawspec으로구성. 기존커브정책13.5를바꾸지말것. 도로망/지형/카메라선택/UI불변.
2. **카메라1프레임전체위치지연**: `denseSelfDisplayRef`에이전프레임의최종lngLat만넣고다음프레임cameraTarget에직접쓰면밀집여부와관계없이self전체가1프레임뒤처진다. 5m/s·250ms에서는1.25m오차를새로만든다. 원래는동일프레임raw위치였다. 원칙적으로모델보정완료후동일프레임최종self위치에camera tick을호출하고,모델이없으면동일프레임raw로fallback. 또는이전프레임의보정량만현재raw시각에적용(전체이전위치사용금지). 비밀집에서도불필요지연추가금지. start/end/newride/route변경에stalepose재사용금지. 카메라tick중복실행금지.
3. **곡선시험fixture정합**: 앞뒤anchor정렬을쓴다면기대위치를기존`raw_i+row고정shift`로두면다른표시정책을검사한다. UID별최종거리기준의독립간격·곡선거리/접선을확인. 테스트가최종스펙의lngLat만복사하고bearing은원래90도를남겨두면bodyheading검사가허위실패한다. 매프레임새raw스펙과실제최종방향을검사하라. 반지름200을60이라고적는주석도맞춘다. 위치허용오차확대로통과시키지말것.

현재6인밀집진입진단은기존라이더최대옆step1.99875→0.011667m·앞뒤4.5→0.04m,해제0.84→0.04m로개선된것을Supervisor가확인했다. 기존6인현장튐원인확정은아니다.
