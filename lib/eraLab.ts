import type { BatterRanking, LeagueKey, YearData } from "./types";

export const ERA_LEAGUES = { central: "セ・リーグ", pacific: "パ・リーグ" } as const;
export const ERA_BANDS = [
  { label: "100未満", max: 100 },
  { label: "100–119", max: 120 },
  { label: "120–149", max: 150 },
  { label: "150–179", max: 180 },
  { label: "180以上", max: Infinity },
] as const;

export type EraPick = { year: number; league: LeagueKey };
type QueryValue = string | string[] | undefined;

export function pickEra(
  year: QueryValue,
  league: QueryValue,
  years: readonly number[],
  fallback: EraPick
): EraPick {
  const candidate = typeof year === "string" && /^\d{4}$/.test(year) ? Number(year) : NaN;
  return {
    year: years.includes(candidate) ? candidate : fallback.year,
    league: league === "central" || league === "pacific" ? league : fallback.league,
  };
}

export function eraLabUrl(a: EraPick, b: EraPick): string {
  const params = new URLSearchParams({
    a: String(a.year), al: a.league,
    b: String(b.year), bl: b.league,
  });
  return `/era-lab?${params}`;
}

/** Linear interpolation between two neighboring observations. Input must be sorted. */
export function quantile(values: readonly number[], fraction: number): number | null {
  if (!values.length) return null;
  const offset = (values.length - 1) * Math.min(1, Math.max(0, fraction));
  const lower = Math.floor(offset);
  return values[lower] + (values[Math.ceil(offset)] - values[lower]) * (offset - lower);
}

export function getCohort(rows: readonly BatterRanking[], league: LeagueKey) {
  const hitters = rows.filter((b) => b.league === league && b.qualified && b.pa > 0 && Number.isFinite(b.wrcPlus));
  const sorted = hitters.map((b) => Math.round(b.wrcPlus)).sort((a, b) => a - b);
  const bins = ERA_BANDS.map((band, index) => {
    const min = index ? ERA_BANDS[index - 1].max : -Infinity;
    return sorted.filter((value) => value >= min && value < band.max).length;
  });
  return {
    hitters, sorted, bins,
    median: quantile(sorted, 0.5),
    p90: quantile(sorted, 0.9),
    leaders: [...hitters].sort((a, b) => b.wrcPlus - a.wrcPlus || a.rank - b.rank).slice(0, 3),
  };
}

export function eraSummary(data: YearData, league: LeagueKey) {
  const cohort = getCohort(data.batters, league);
  const { lgRunsPerPa, totals } = data.leagueContext[league];
  const obpDenom = totals.ab + totals.bb + totals.hbp + totals.sf;
  const ratio = (n: number, d: number) => d > 0 && Number.isFinite(n) ? n / d : null;
  const obp = ratio(totals.hits + totals.bb + totals.hbp, obpDenom);
  const slg = ratio(totals.totalBases, totals.ab);
  return {
    ...cohort,
    runs600: totals.pa > 0 && Number.isFinite(lgRunsPerPa) ? lgRunsPerPa * 600 : null,
    homers600: ratio(totals.hr * 600, totals.pa),
    ops: obp !== null && slg !== null ? obp + slg : null,
    seasonComplete: data.seasonComplete,
  };
}

/** Rank and ties use the displayed rounded score, and never rank unqualified players. */
export function cohortStanding(sorted: readonly number[], batter: Pick<BatterRanking, "qualified" | "wrcPlus" | "pa">) {
  if (!batter.qualified || batter.pa <= 0 || !Number.isFinite(batter.wrcPlus) || !sorted.length) return null;
  const score = Math.round(batter.wrcPlus);
  const tied = sorted.filter((value) => value === score).length;
  if (!tied) return null;
  const rank = sorted.filter((value) => value > score).length + 1;
  return { rank, tied, count: sorted.length };
}
