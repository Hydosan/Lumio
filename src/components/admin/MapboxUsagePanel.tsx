'use client';

import { AlertTriangle, CheckCircle2, ExternalLink, RefreshCw, XOctagon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { MapboxUsageSummary } from '@/lib/mapbox/usage';

interface UsageResponse {
  usage: MapboxUsageSummary;
  tokenConfigured: boolean;
  databaseConfigured: boolean;
}

const nf = new Intl.NumberFormat('en-US');

function statusFor(pct: number) {
  if (pct >= 100)
    return { label: 'OVER FREE TIER · BILLING', color: '#E51919', Icon: XOctagon } as const;
  if (pct >= 80) return { label: 'NEAR LIMIT', color: '#F59E0B', Icon: AlertTriangle } as const;
  return { label: 'WITHIN FREE TIER', color: '#22C55E', Icon: CheckCircle2 } as const;
}

type FetchResult = { ok: true; data: UsageResponse } | { ok: false; error: string };

async function fetchUsage(): Promise<FetchResult> {
  try {
    const res = await fetch('/api/admin/mapbox-usage', { cache: 'no-store' });
    const body = (await res.json().catch(() => ({}))) as Partial<UsageResponse> & {
      error?: string;
    };
    if (!res.ok || !body.usage) return { ok: false, error: body.error ?? `HTTP ${res.status}` };
    return { ok: true, data: body as UsageResponse };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Request failed' };
  }
}

export function MapboxUsagePanel() {
  const [data, setData] = useState<UsageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hover, setHover] = useState<number | null>(null);

  const apply = useCallback((result: FetchResult) => {
    if (result.ok) {
      setData(result.data);
      setError(null);
    } else {
      setError(result.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchUsage().then((r) => active && apply(r));
    return () => {
      active = false;
    };
  }, [apply]);

  const load = () => {
    setLoading(true);
    void fetchUsage().then(apply);
  };

  if (!data) {
    return (
      <div className="border border-[#EFEFEF]/20 bg-[#1C1C1C] p-6 font-mono text-xs text-[#999999] uppercase">
        {error ? `COULD NOT LOAD USAGE: ${error}` : 'LOADING MAPBOX USAGE…'}
      </div>
    );
  }

  const u = data.usage;
  const pct = u.percentOfFreeTier;
  const projectedPct = (u.projectedMonthEnd / u.freeTier) * 100;
  const status = statusFor(pct);
  const projectedStatus = statusFor(projectedPct);
  const peakDay = Math.max(0, ...u.days.map((d) => d.mapLoads));
  const maxDay = Math.max(1, peakDay);
  const hovered = hover !== null ? u.days[hover] : null;

  return (
    <div className="space-y-4">
      {(!data.databaseConfigured || !data.tokenConfigured) && (
        <div className="border border-amber-400/50 bg-amber-400/10 px-4 py-3 font-mono text-xs text-amber-300 uppercase">
          {!data.databaseConfigured && 'DATABASE_URL NOT SET — MAP LOADS ARE NOT BEING RECORDED. '}
          {!data.tokenConfigured && 'MAPBOX TOKEN NOT SET — THE MAP CANNOT LOAD.'}
        </div>
      )}

      <section className="border border-[#EFEFEF]/20 bg-[#1C1C1C] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[#999999] uppercase">
              MAP LOADS · {u.month} (UTC) / 本月地图加载
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-5xl font-semibold tracking-tight tabular-nums">
                {nf.format(u.monthToDate)}
              </span>
              <span className="font-mono text-sm text-[#999999]">
                / {nf.format(u.freeTier)} FREE
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] font-bold uppercase"
              style={{ borderColor: status.color, color: status.color }}
            >
              <status.Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {status.label}
            </span>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              aria-label="Refresh usage"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border border-[#EFEFEF]/30 text-[#EFEFEF] hover:bg-[#EFEFEF] hover:text-[#161616] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Free-tier meter: filled = used so far, tick = projected month end */}
        <div className="mt-4">
          <div
            className="relative h-2.5 w-full bg-[#EFEFEF]/12"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={u.freeTier}
            aria-valuenow={u.monthToDate}
            aria-label="Map loads used of the monthly free tier"
          >
            <div
              className="absolute inset-y-0 left-0 rounded-r-[4px]"
              style={{ width: `${Math.min(pct, 100)}%`, background: status.color }}
            />
            <div
              className="absolute -top-1 -bottom-1 w-[2px] bg-[#EFEFEF]"
              style={{ left: `calc(${Math.min(projectedPct, 100)}% - 1px)` }}
              title={`Projected month end: ${nf.format(u.projectedMonthEnd)}`}
            />
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-2 font-mono text-[11px] text-[#999999] uppercase">
            <span>{pct.toFixed(1)}% OF FREE TIER USED</span>
            <span>
              PROJECTED MONTH END ▏{' '}
              <span className="text-[#EFEFEF]">{nf.format(u.projectedMonthEnd)}</span>{' '}
              ({projectedPct.toFixed(0)}%{projectedPct >= 100 ? ' — ' + projectedStatus.label : ''})
            </span>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-px border border-[#EFEFEF]/15 bg-[#EFEFEF]/15 md:grid-cols-4">
          {[
            ['TODAY', nf.format(u.todayLoads)],
            ['DAILY AVG', nf.format(Math.round(u.monthToDate / Math.max(u.days.length, 1)))],
            ['REMAINING FREE', nf.format(Math.max(u.freeTier - u.monthToDate, 0))],
            ['LAST MONTH', nf.format(u.previousMonthTotal)],
          ].map(([k, v]) => (
            <div key={k} className="bg-[#1C1C1C] px-3 py-2.5">
              <dt className="font-mono text-[10px] text-[#999999] uppercase">{k}</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="border border-[#EFEFEF]/20 bg-[#1C1C1C] p-5">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[#999999] uppercase">
            DAILY MAP LOADS / 每日加载
          </h2>
          <div className="h-4 font-mono text-[11px] text-[#EFEFEF] tabular-nums" aria-live="polite">
            {hovered ? `${hovered.day} · ${nf.format(hovered.mapLoads)} loads` : ''}
          </div>
        </div>
        <div className="relative">
          {u.monthToDate === 0 && (
            <div className="pointer-events-none absolute inset-x-0 top-14 text-center font-mono text-[11px] text-[#999999] uppercase">
              NO MAP LOADS RECORDED THIS MONTH YET
            </div>
          )}
          <div className="flex h-40 items-end gap-[2px] border-b border-[#EFEFEF]/25">
            {u.days.map((d, i) => {
              const h = d.mapLoads === 0 ? 0 : Math.max((d.mapLoads / maxDay) * 100, 2);
              return (
                <div
                  key={d.day}
                  className="flex h-full flex-1 cursor-default items-end"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  title={`${d.day}: ${nf.format(d.mapLoads)} map loads`}
                >
                  <div
                    className="w-full rounded-t-[4px] transition-opacity"
                    style={{
                      height: `${h}%`,
                      background: '#EFEFEF',
                      opacity: hover === null || hover === i ? 0.9 : 0.35,
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[#999999]">
            <span>{u.days[0]?.day.slice(5)}</span>
            <span>MAX {nf.format(peakDay)}</span>
            <span>{u.days[u.days.length - 1]?.day.slice(5)}</span>
          </div>
        </div>

        <details className="mt-4 font-mono text-xs">
          <summary className="cursor-pointer text-[#999999] uppercase hover:text-[#EFEFEF]">
            TABLE VIEW
          </summary>
          <table className="mt-2 w-full text-left">
            <thead className="text-[10px] text-[#999999] uppercase">
              <tr>
                <th className="py-1 font-semibold">DAY (UTC)</th>
                <th className="py-1 text-right font-semibold">MAP LOADS</th>
              </tr>
            </thead>
            <tbody>
              {[...u.days].reverse().map((d) => (
                <tr key={d.day} className="border-t border-[#EFEFEF]/10">
                  <td className="py-1">{d.day}</td>
                  <td className="py-1 text-right tabular-nums">{nf.format(d.mapLoads)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <p className="font-mono text-[11px] leading-relaxed text-[#999999]">
        Counted by this site each time a visitor&apos;s browser creates a Mapbox map (the unit Mapbox
        bills web maps by). Mapbox&apos;s own statistics page is the billing source of truth.{' '}
        <a
          href="https://account.mapbox.com/statistics/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[#EFEFEF] underline underline-offset-2"
        >
          Mapbox statistics <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </p>
    </div>
  );
}
