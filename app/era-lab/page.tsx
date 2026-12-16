import type { Metadata } from "next";
import Link from "next/link";
import { getAvailableYears, getYearData } from "@/lib/data";
import { ERA_BANDS, ERA_LEAGUES, eraLabUrl, eraSummary, pickEra, type EraPick } from "@/lib/eraLab";
import { fmtWrcPlus } from "@/lib/wrc";

export const metadata: Metadata = {
  title: "打撃環境ラボ｜NPBの年度・リーグ比較",
  description: "1955年以降のNPBを、リーグOPS・600打席あたりの得点と本塁打・規定打者のwRC+分布で比較。",
  alternates: { canonical: "/era-lab" },
};

type Summary = ReturnType<typeof eraSummary>;
type Query = Record<string, string | string[] | undefined>;
const colors = { A: "bg-teal-700", B: "bg-indigo-600" } as const;
const field = "min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-2.5 text-sm font-semibold text-zinc-900";

function PickFields({ side, selection, years }: {
  side: "A" | "B"; selection: EraPick; years: number[];
}) {
  const name = side.toLowerCase();
  return (
    <fieldset className="grid min-w-0 grid-cols-2 gap-2.5">
      <legend className="mb-2 text-sm font-bold text-zinc-900">
        <span className={`mr-2 inline-grid size-6 place-items-center rounded text-xs text-white ${colors[side]}`}>{side}</span>
        {side === "A" ? "比べるシーズン" : "比較相手"}
      </legend>
      <label className="grid gap-1 text-xs font-medium text-zinc-600">
        年度
        <select name={name} defaultValue={selection.year} className={field}>
          {years.map((year) => <option key={year} value={year}>{year}年</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-medium text-zinc-600">
        リーグ
        <select name={`${name}l`} defaultValue={selection.league} className={field}>
          {Object.entries(ERA_LEAGUES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
    </fieldset>
  );
}

function SelectionLabel({ pick, side, complete }: { pick: EraPick; side: "A" | "B"; complete: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={`inline-grid size-5 place-items-center rounded text-[11px] font-bold text-white ${colors[side]}`}>{side}</span>
      {pick.year}年 {ERA_LEAGUES[pick.league]}
      {!complete && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">暫定</span>}
    </span>
  );
}

const metrics: { key: "runs600" | "homers600" | "ops" | "median" | "p90"; label: string; digits: number }[] = [
  { key: "runs600", label: "リーグ得点 / 600打席", digits: 1 },
  { key: "homers600", label: "リーグ本塁打 / 600打席", digits: 1 },
  { key: "ops", label: "リーグOPS", digits: 3 },
  { key: "median", label: "規定打者のwRC+中央値", digits: 1 },
  { key: "p90", label: "規定打者のwRC+ 90パーセンタイル", digits: 1 },
];

function Stats({ a, b, left, right }: { a: EraPick; b: EraPick; left: Summary; right: Summary }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
      <table className="w-full table-fixed text-left text-xs sm:text-sm">
        <thead className="bg-zinc-100 text-zinc-700">
          <tr>
            <th scope="col" className="w-2/5 p-3 sm:px-5">指標</th>
            <th scope="col" className="p-3 text-right" aria-label={`A ${a.year}年 ${ERA_LEAGUES[a.league]}`}>A</th>
            <th scope="col" className="p-3 text-right" aria-label={`B ${b.year}年 ${ERA_LEAGUES[b.league]}`}>B</th>
            <th scope="col" className="p-3 text-right sm:pr-5">差 A−B</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 tabular-nums">
          {metrics.map(({ key, label, digits }) => {
            const first = left[key];
            const second = right[key];
            const difference = first === null || second === null ? null : Number((first - second).toFixed(digits));
            return (
              <tr key={key}>
                <th scope="row" className="p-3 leading-snug font-semibold text-zinc-800 sm:px-5">{label}</th>
                <td className="p-3 text-right font-bold">{first?.toFixed(digits) ?? "—"}</td>
                <td className="p-3 text-right font-bold">{second?.toFixed(digits) ?? "—"}</td>
                <td className="p-3 text-right text-zinc-600 sm:pr-5">{difference === null ? "—" : `${difference > 0 ? "+" : ""}${difference.toFixed(digits)}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Distribution({ left, right }: { left: Summary; right: Summary }) {
  const cohorts = [{ side: "A", data: left }, { side: "B", data: right }] as const;
  return (
    <figure className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5">
      <figcaption className="font-bold text-zinc-950">規定打者のwRC+分布</figcaption>
      <p className="mt-1 text-xs leading-5 text-zinc-600">各リーグの規定打者に占める割合。棒の全幅は100%。Aは{left.sorted.length}人、Bは{right.sorted.length}人。</p>
      <ul className="mt-4 space-y-3">
        {ERA_BANDS.map(({ label }, i) => (
          <li key={label} className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-2 sm:gap-4">
            <span className="text-xs font-bold tabular-nums text-zinc-700">{label}</span>
            <div className="space-y-1">
              {cohorts.map(({ side, data }) => {
                const count = data.bins[i];
                const percent = data.sorted.length ? count / data.sorted.length * 100 : null;
                return (
                  <div key={side} className="grid grid-cols-[1rem_minmax(0,1fr)_5.4rem] items-center gap-1.5 text-[11px] tabular-nums sm:gap-3">
                    <span className="font-bold text-zinc-700">{side}</span>
                    <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-zinc-100">
                      <span style={{ width: `${percent ?? 0}%` }} className={`block h-full rounded-full ${colors[side]}`} />
                    </span>
                    <span className="text-right text-zinc-700">{percent === null ? "—" : `${percent.toFixed(1)}% (${count})`}</span>
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function Leaders({ pick, summary, side }: { pick: EraPick; summary: Summary; side: "A" | "B" }) {
  return (
    <section className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-4">
      <h3 className="text-sm font-bold"><SelectionLabel pick={pick} side={side} complete={summary.seasonComplete} /></h3>
      {summary.leaders.length ? (
        <ul className="mt-2 divide-y divide-zinc-100">
          {summary.leaders.map((player) => (
            <li key={player.rank}>
              <Link href={`/year/${pick.year}/${player.rank}`} prefetch={false} className="flex min-h-12 items-center justify-between gap-2 py-2 hover:text-teal-800">
                <span className="min-w-0 text-sm font-bold">{player.name} <span className="text-xs font-normal text-zinc-600">{player.teamName}</span></span>
                <span className="shrink-0 text-sm font-bold tabular-nums">{fmtWrcPlus(player.wrcPlus)} <span className="text-[10px] font-medium text-zinc-600">wRC+</span></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-zinc-600">規定打者データはありません。</p>}
    </section>
  );
}

export default async function EraLabPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [years, query] = await Promise.all([getAvailableYears(), searchParams]);
  const latest = years[0];
  const comparisonYear = years.includes(2004) ? 2004 : (years[1] ?? latest);
  const a = pickEra(query.a, query.al, years, { year: latest, league: "central" });
  const b = pickEra(query.b, query.bl, years, { year: comparisonYear, league: "central" });
  const [dataA, dataB] = await Promise.all([getYearData(a.year), getYearData(b.year)]);
  const left = dataA ? eraSummary(dataA, a.league) : null;
  const right = dataB ? eraSummary(dataB, b.league) : null;
  const pair = eraLabUrl(a, b);
  const sameSelection = a.year === b.year && a.league === b.league;
  const runGap = left?.runs600 != null && right?.runs600 != null
    ? Number((left.runs600 - right.runs600).toFixed(1))
    : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-9">
      <header className="rounded-3xl bg-zinc-950 px-5 py-7 text-white sm:px-9 sm:py-10">
        <p className="text-[11px] font-bold tracking-[0.2em] text-teal-300">NPB BATTING LAB</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">打撃環境ラボ</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-zinc-200">同じOPSでも、打った時代で意味が変わる。年度とリーグを選んで、得点の出やすさと打者の相対成績を見比べよう。</p>
      </header>
      <div className="mt-5 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5">
        <form key={pair} action="/era-lab" method="get" className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <PickFields side="A" selection={a} years={years} />
          <PickFields side="B" selection={b} years={years} />
          <button className="min-h-11 rounded-lg bg-zinc-900 px-4 text-sm font-bold text-white hover:bg-zinc-700">比較する</button>
        </form>
        <nav aria-label="比較の例と操作" className="mt-3 flex flex-wrap gap-x-4">
          <Link prefetch={false} href={eraLabUrl(b, a)} className="inline-flex min-h-10 items-center text-xs font-bold text-teal-800 underline underline-offset-4">AとBを入れ替え</Link>
          <Link prefetch={false} href={eraLabUrl({ year: latest, league: "central" }, { year: latest, league: "pacific" })} className="inline-flex min-h-10 items-center text-xs font-bold text-teal-800 underline underline-offset-4">最新年のセ・パ</Link>
          {years.includes(2011) && <Link prefetch={false} href={eraLabUrl({ year: 2011, league: "central" }, { year: latest, league: "central" })} className="inline-flex min-h-10 items-center text-xs font-bold text-teal-800 underline underline-offset-4">2011年と最新年</Link>}
        </nav>
      </div>
      {left && right ? <>
        <section className="mt-6" aria-labelledby="era-stats-title">
          <h2 id="era-stats-title" className="mb-2 text-xl font-black">打撃環境を見比べる</h2>
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-bold text-zinc-800">
            <SelectionLabel pick={a} side="A" complete={left.seasonComplete} />
            <SelectionLabel pick={b} side="B" complete={right.seasonComplete} />
          </div>
          {sameSelection ? (
            <p className="mb-3 rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-700">AとBには同じ年度・リーグが選ばれています。</p>
          ) : runGap !== null && runGap !== 0 ? (
            <p className="mb-3 rounded-lg bg-teal-50 px-3 py-2 text-sm font-medium text-teal-950">
              600打席あたり、{runGap > 0 ? "A" : "B"}のリーグは{runGap > 0 ? "B" : "A"}より
              <strong className="mx-1 tabular-nums">{Math.abs(runGap).toFixed(1)}得点</strong>多い環境でした。
            </p>
          ) : null}
          <Stats a={a} b={b} left={left} right={right} />
          <p className="mt-2 text-xs leading-5 text-zinc-600">
            リーグ指標は規定打席未満も含むリーグ集計（投手を除く）から算出。600打席は換算値です。wRC+の100はリーグ平均の目安で、規定打者の中央値とは別です。90パーセンタイルは規定打者のおおむね上位1割の境目です。
          </p>
        </section>
        <div className="mt-5"><Distribution left={left} right={right} /></div>
        <section className="mt-6" aria-labelledby="era-leaders-title">
          <h2 id="era-leaders-title" className="mb-3 text-lg font-black">それぞれの上位打者</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Leaders pick={a} summary={left} side="A" />
            <Leaders pick={b} summary={right} side="B" />
          </div>
        </section>
      </> : <p role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">選択した年度のデータを読み込めませんでした。別の年度でお試しください。</p>}
      <p className="mt-5 text-xs leading-5 text-zinc-600">
        比較条件はURLに残ります。指標は当サイトの近似値で、異なる時代の選手の実力を直接比較するものではありません。
        <Link href="/about#wrc-plus" className="ml-1 font-bold text-teal-800 underline underline-offset-4">算出方法</Link>
      </p>
    </div>
  );
}
