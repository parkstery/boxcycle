import { useCallback, useMemo, useState } from "react";
import type { GlanceTab } from "../components/leaderboard/LeaderboardGlance";
import { TrailGlanceList } from "../components/trail/TrailGlanceList";
import { listOpenTrailsForDisplay } from "../components/trail/trailGlance";
import type { TrailInstance } from "../lib/trail/repo/firestoreTrailInstance";
import { ListRegionChip } from "../components/ui/ListRegionChip";
import { useListRegion } from "./useListRegion";
import { filterByRegion, regionLabel, WORLD_REGION } from "../lib/geo/listRegionFilter";

type Opts = {
  openTrails: { rows: TrailInstance[]; ready: boolean; loading: boolean; error: string | null };
  tab: GlanceTab;
  setTab: (tab: GlanceTab) => void;
  activeTrailId: string;
  currentTrail: TrailInstance | null;
  rideSessionActive: boolean;
  paused: boolean;
  onJoinTrail: (trailId: string, listingPublicationId?: string | null) => void;
  setMenuOpen: (open: boolean) => void;
  setPanelOpen: (open: boolean) => void;
  /** 내 국가 — 지역 칩 메뉴의 「내 국가」 */
  homeCountry?: string | null;
};

/**
 * 오른쪽 목록 자리를 순위·Trail 이 탭으로 나눠 쓴다(Chief 11-02).
 * 메뉴 패널의 「지금 달리는 Trail N개 ›」는 메뉴를 닫고 이 목록의 Trail 탭을 연다.
 */
export function useTrailGlanceTab({ openTrails, tab, setTab, activeTrailId, currentTrail, rideSessionActive, paused, onJoinTrail, setMenuOpen, setPanelOpen, homeCountry = null }: Opts) {
  const trails = useMemo(
    () => listOpenTrailsForDisplay(openTrails.rows, activeTrailId, rideSessionActive),
    [openTrails.rows, activeTrailId, rideSessionActive],
  );
  /*
   * 지역 칩(Chief 11-06 A안): 실시간 목록(최대 40개)에서 이미 받은 행을 클라이언트에서 거를 뿐, 새 읽기는 없다.
   * 탭의 개수와 메뉴의 「지금 달리는 Trail N개」는 지역과 무관한 전체 수를 그대로 쓴다.
   */
  const { region, recents, pick } = useListRegion("trail");
  const shownTrails = useMemo(
    () => filterByRegion(trails, region, (t) => t),
    [trails, region],
  );
  const pinnedTrail = rideSessionActive
    ? trails.find((trail) => trail.id === activeTrailId) ?? (currentTrail?.id === activeTrailId ? currentTrail : null)
    : null;
  const [pulse, setPulse] = useState(0);
  const showTrailList = useCallback(() => {
    setPulse((n) => n + 1);
    setMenuOpen(false);
    setTab("trail");
    setPanelOpen(true);
  }, [setMenuOpen, setPanelOpen, setTab]);
  const glance = useMemo(
    () => ({
      tab,
      onTab: setTab,
      trail: {
        count: openTrails.ready ? trails.length : null,
        pulse,
        headTool: (
          <ListRegionChip region={region} recents={recents} geos={trails} homeCountry={homeCountry}
            onPick={pick} variant="glance" showCounts={openTrails.ready} />
        ),
        list: (
          <TrailGlanceList trails={shownTrails} pinnedTrail={pinnedTrail} rideSessionActive={rideSessionActive}
            paused={paused} ready={openTrails.ready} loading={openTrails.loading} error={openTrails.error} onJoinTrail={onJoinTrail}
            emptyRegionLabel={region !== WORLD_REGION ? regionLabel(region) : null}
            onWiden={() => pick(WORLD_REGION)} />
        ),
      },
    }),
    [tab, setTab, pulse, trails, shownTrails, pinnedTrail, region, recents, pick, homeCountry, rideSessionActive, paused, openTrails.ready, openTrails.loading, openTrails.error, onJoinTrail],
  );
  return { glance, showTrailList };
}
