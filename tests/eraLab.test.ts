import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cohortStanding, eraLabUrl, eraSummary, getCohort, pickEra, quantile } from "../lib/eraLab";
import type { BatterRanking, YearData } from "../lib/types";

const row = (wrcPlus: number, overrides: Partial<BatterRanking> = {}) => (
  { rank: wrcPlus, wrcPlus, qualified: true, pa: 500, league: "central", ...overrides } as BatterRanking
);

test("strict query parsing, fallback, and shareable URL", () => {
  const fallback = { year: 2026, league: "central" } as const;
  assert.deepEqual(pickEra("1955", "pacific", [2026, 1955], fallback), { year: 1955, league: "pacific" });
  assert.deepEqual(pickEra("2e3", ["pacific"], [2026, 2000], fallback), fallback);
  assert.deepEqual(pickEra("1250", "../pacific", [2026], fallback), fallback);
  assert.equal(eraLabUrl(fallback, { year: 1955, league: "pacific" }), "/era-lab?a=2026&al=central&b=1955&bl=pacific");
});

test("cohort excludes unqualified, missing and cross-league rows, and uses displayed rounded scores", () => {
  const entries = [row(99.4), row(99.5), row(119.5), row(149.5), row(179.5),
    row(210, { qualified: false }), row(200, { league: "pacific" }), row(991, { pa: 0 }), row(NaN)];
  const cohort = getCohort(entries, "central");
  assert.deepEqual(cohort.sorted, [99, 100, 120, 150, 180]);
  assert.deepEqual(cohort.bins, [1, 1, 1, 1, 1]);
  assert.equal(cohort.median, 120);
  assert.equal(cohort.p90, 168);
  assert.equal(cohort.leaders[0].wrcPlus, 179.5);
});

test("tied positions never get ranked ahead of one another", () => {
  assert.deepEqual(cohortStanding([79, 123, 123, 140], row(123.3)), { rank: 2, tied: 2, count: 4 });
  assert.equal(cohortStanding([123], row(123, { qualified: false })), null);
  assert.equal(cohortStanding([], row(123)), null);
  assert.equal(quantile([], 0.5), null);
  assert.equal(quantile([98], 0.9), 98);
});

test("all published seasons and both leagues have coherent derived summaries", () => {
  const years = JSON.parse(readFileSync("data/years.json", "utf8")) as number[];
  assert.ok(years.length >= 72);
  for (const year of years) {
    const data = JSON.parse(readFileSync(`data/${year}.json`, "utf8")) as YearData;
    for (const league of ["central", "pacific"] as const) {
      const result = eraSummary(data, league);
      assert.equal(result.bins.reduce((sum, count) => sum + count, 0), result.sorted.length, String(year));
      assert.ok(result.ops !== null && result.ops > 0 && result.ops < 2, `${year} ${league}`);
      assert.ok(result.runs600 !== null && result.runs600 > 0, `${year} ${league}`);
      assert.ok(result.homers600 !== null && result.homers600 > 0, `${year} ${league}`);
      if (result.leaders.length) {
        const first = cohortStanding(result.sorted, result.leaders[0]);
        assert.equal(first?.rank, 1);
      }
    }
  }
});
