'use client';

import {
  ArrowLeft,
  Check,
  GitMerge,
  LogOut,
  Plus,
  RefreshCw,
  Rss,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { EventSubmissionRow, FeedSourceRow, SyncRunRow } from '@/db/schema';
import { formatCstShortDate } from '../map/formatters';
import { HotArtistsPanel } from './HotArtistsPanel';
import { MapboxUsagePanel } from './MapboxUsagePanel';

type AdminTab = 'submissions' | 'feeds' | 'runs' | 'mapbox' | 'hot';

export function AdminDashboard() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [username, setUsername] = useState('');
  const [usernameRequired, setUsernameRequired] = useState(true);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('submissions');

  const [submissions, setSubmissions] = useState<EventSubmissionRow[]>([]);
  const [feeds, setFeeds] = useState<FeedSourceRow[]>([]);
  const [runs, setRuns] = useState<SyncRunRow[]>([]);
  const [xhsConfigured, setXhsConfigured] = useState(false);
  const [syncTarget, setSyncTarget] = useState<'showstart' | 'xiaohongshu' | 'dedupe' | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const [newFeedName, setNewFeedName] = useState('');
  const [newFeedRoute, setNewFeedRoute] = useState('/showstart/search/event/');
  const [newFeedTrusted, setNewFeedTrusted] = useState(false);

  const loadAdminData = useCallback(async () => {
    const [subRes, feedRes, runRes] = await Promise.all([
      fetch('/api/admin/submissions'),
      fetch('/api/admin/feeds'),
      fetch('/api/admin/sync'),
    ]);
    if (subRes.ok) {
      const data = (await subRes.json()) as { submissions: EventSubmissionRow[] };
      setSubmissions(data.submissions ?? []);
    }
    if (feedRes.ok) {
      const data = (await feedRes.json()) as { feeds: FeedSourceRow[] };
      setFeeds(data.feeds ?? []);
    }
    if (runRes.ok) {
      const data = (await runRes.json()) as {
        runs: SyncRunRow[];
        xiaohongshuConfigured?: boolean;
      };
      setRuns(data.runs ?? []);
      setXhsConfigured(Boolean(data.xiaohongshuConfigured));
    }
  }, []);

  useEffect(() => {
    fetch('/api/admin/login')
      .then((res) => res.json())
      .then((data: { authenticated: boolean; usernameRequired?: boolean }) => {
        setAuthenticated(data.authenticated);
        setUsernameRequired(data.usernameRequired !== false);
        if (data.authenticated) {
          void loadAdminData();
        }
      })
      .catch(() => setAuthenticated(false));
  }, [loadAdminData]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setAuthError(
        err.error === 'INVALID_CREDENTIALS' ? 'Wrong username or password / 用户名或密码错误' : (err.error ?? 'Login failed'),
      );
      return;
    }
    setPassword('');
    setAuthenticated(true);
    await loadAdminData();
  }

  async function handleLogout() {
    await fetch('/api/admin/login', { method: 'DELETE' });
    setAuthenticated(false);
  }

  async function handleRunTarget(target: 'showstart' | 'xiaohongshu' | 'dedupe') {
    setSyncTarget(target);
    setSyncMessage(null);
    try {
      const res = await fetch('/api/admin/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      const data = (await res.json()) as {
        error?: string;
        summary?: {
          skipped?: boolean;
          skipReason?: string;
          status: string;
          eventsFound?: number;
          notesFound?: number;
          eventsInserted: number;
          eventsUpdated: number;
          duplicatesRemoved?: number;
        };
        dedupeSummary?: {
          scanned: number;
          groupsFound: number;
          duplicatesRemoved: number;
        };
      };
      if (!res.ok) {
        setSyncMessage(data.error ?? 'Action failed');
      } else if (data.dedupeSummary) {
        setSyncMessage(
          `DEDUPE: Scanned ${data.dedupeSummary.scanned} active shows · ${data.dedupeSummary.groupsFound} duplicate groups · Removed ${data.dedupeSummary.duplicatesRemoved}`,
        );
      } else if (data.summary?.skipped) {
        setSyncMessage(`SKIPPED (${target.toUpperCase()}): ${data.summary.skipReason ?? 'skipped'}`);
      } else if (data.summary) {
        setSyncMessage(
          `${target.toUpperCase()}: ${data.summary.status} · Inserted ${data.summary.eventsInserted}, Updated ${data.summary.eventsUpdated}, Deduped ${data.summary.duplicatesRemoved ?? 0}`,
        );
      }
      await loadAdminData();
    } finally {
      setSyncTarget(null);
    }
  }

  async function handleSubmissionAction(id: string, action: 'approve' | 'reject') {
    const res = await fetch('/api/admin/submissions', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, action }),
    });
    if (res.ok) {
      await loadAdminData();
    }
  }

  async function handleToggleFeed(feed: FeedSourceRow) {
    const res = await fetch('/api/admin/feeds', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: feed.id, enabled: !feed.enabled }),
    });
    if (res.ok) {
      await loadAdminData();
    }
  }

  async function handleAddFeed(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/admin/feeds', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: newFeedName,
        routePath: newFeedRoute,
        trustedHipHop: newFeedTrusted,
      }),
    });
    if (res.ok) {
      setNewFeedName('');
      setNewFeedRoute('/showstart/search/event/');
      await loadAdminData();
    }
  }

  if (authenticated === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#161616] font-mono text-xs text-[#999999] uppercase">
        CHECKING SESSION...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#161616] p-4 text-[#EFEFEF]">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm space-y-5 rounded-none border border-[#EFEFEF]/30 bg-[#161616] p-6"
        >
          <div className="flex items-center justify-between border-b border-[#EFEFEF]/18 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#E51919]" aria-hidden="true" />
              <h1 className="text-base font-bold tracking-tight uppercase">LUMIO ADMIN</h1>
            </div>
            <Link href="/" className="font-mono text-xs text-[#999999] uppercase hover:text-[#EFEFEF]">
              ⏎ MAP
            </Link>
          </div>
          {authError && (
            <div className="border border-[#E51919] bg-[#E51919]/10 px-3 py-2 font-mono text-xs text-[#E51919] uppercase">
              {authError}
            </div>
          )}
          {usernameRequired && (
            <div>
              <label
                htmlFor="admin-username"
                className="mb-1.5 block font-mono text-[10px] font-semibold tracking-[0.12em] text-[#999999] uppercase"
              >
                USERNAME / 用户名
              </label>
              <input
                id="admin-username"
                type="text"
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="h-10 w-full rounded-none border-b border-[#EFEFEF]/35 bg-transparent font-mono text-sm text-[#EFEFEF] focus:border-[#EFEFEF] focus:outline-none"
              />
            </div>
          )}
          <div>
            <label
              htmlFor="admin-password"
              className="mb-1.5 block font-mono text-[10px] font-semibold tracking-[0.12em] text-[#999999] uppercase"
            >
              ADMIN PASSWORD / 管理员密码
            </label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 w-full rounded-none border-b border-[#EFEFEF]/35 bg-transparent font-mono text-sm text-[#EFEFEF] focus:border-[#EFEFEF] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-10 w-full cursor-pointer rounded-none border border-[#EFEFEF] bg-[#EFEFEF] font-mono text-xs font-bold text-[#161616] uppercase hover:opacity-85"
          >
            SIGN IN / 登录
          </button>
        </form>
      </div>
    );
  }

  const pendingCount = submissions.filter((s) => s.status === 'pending').length;

  return (
    <div data-surface="ink" className="min-h-screen bg-[#161616] text-[#EFEFEF]">
      <header className="border-b border-[#EFEFEF]/20 bg-[#161616] px-4 py-3 md:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-none border border-[#EFEFEF]/30 px-3 py-1.5 font-mono text-xs text-[#EFEFEF] uppercase hover:bg-[#EFEFEF] hover:text-[#161616]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>MAP / 返回地图</span>
            </Link>
            <h1 className="text-sm font-bold tracking-tight uppercase md:text-base">
              / LUMIO ADMIN /
            </h1>
            <span
              className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${
                xhsConfigured
                  ? 'border-[#38BDF8]/60 text-[#38BDF8]'
                  : 'border-[#E51919]/60 text-[#E51919]'
              }`}
            >
              {xhsConfigured ? 'XHS API: CONFIGURED' : 'XHS API: MISSING KEY'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleRunTarget('showstart')}
              disabled={syncTarget !== null}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[#EFEFEF] bg-[#EFEFEF] px-3 font-mono text-[11px] font-bold text-[#161616] uppercase hover:opacity-85 disabled:opacity-45"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncTarget === 'showstart' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{syncTarget === 'showstart' ? 'SYNCING...' : 'SYNC SHOWSTART'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleRunTarget('xiaohongshu')}
              disabled={syncTarget !== null}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[#EFEFEF]/50 bg-transparent px-3 font-mono text-[11px] font-bold text-[#EFEFEF] uppercase hover:border-[#EFEFEF] hover:bg-[#EFEFEF]/10 disabled:opacity-45"
            >
              <Sparkles
                className={`h-3.5 w-3.5 text-[#E51919] ${syncTarget === 'xiaohongshu' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{syncTarget === 'xiaohongshu' ? 'SYNCING...' : 'SYNC XIAOHONGSHU'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleRunTarget('dedupe')}
              disabled={syncTarget !== null}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[#EFEFEF]/50 bg-transparent px-3 font-mono text-[11px] font-bold text-[#EFEFEF] uppercase hover:border-[#EFEFEF] hover:bg-[#EFEFEF]/10 disabled:opacity-45"
            >
              <GitMerge
                className={`h-3.5 w-3.5 ${syncTarget === 'dedupe' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{syncTarget === 'dedupe' ? 'DEDUPING...' : 'RUN DUPLICATE CHECK'}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-none border border-[#EFEFEF]/25 px-3 font-mono text-[11px] text-[#999999] uppercase hover:border-[#EFEFEF] hover:text-[#EFEFEF]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>SIGN OUT</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
        {syncMessage && (
          <div className="border border-[#EFEFEF]/40 bg-[#1F1F1F] px-4 py-2.5 font-mono text-xs text-[#EFEFEF] uppercase">
            {syncMessage}
          </div>
        )}

        {/* Circled Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#EFEFEF]/20 pb-3">
          <button
            type="button"
            onClick={() => setTab('submissions')}
            className={`cursor-pointer rounded-none border px-3.5 py-2 font-mono text-xs font-semibold uppercase ${
              tab === 'submissions'
                ? 'border-[#EFEFEF] bg-[#EFEFEF] text-[#161616]'
                : 'border-[#EFEFEF]/25 text-[#999999] hover:border-[#EFEFEF] hover:text-[#EFEFEF]'
            }`}
          >
            ① SUBMISSIONS ({pendingCount} PENDING)
          </button>
          <button
            type="button"
            onClick={() => setTab('feeds')}
            className={`cursor-pointer rounded-none border px-3.5 py-2 font-mono text-xs font-semibold uppercase ${
              tab === 'feeds'
                ? 'border-[#EFEFEF] bg-[#EFEFEF] text-[#161616]'
                : 'border-[#EFEFEF]/25 text-[#999999] hover:border-[#EFEFEF] hover:text-[#EFEFEF]'
            }`}
          >
            ② RSSHUB FEEDS ({feeds.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('runs')}
            className={`cursor-pointer rounded-none border px-3.5 py-2 font-mono text-xs font-semibold uppercase ${
              tab === 'runs'
                ? 'border-[#EFEFEF] bg-[#EFEFEF] text-[#161616]'
                : 'border-[#EFEFEF]/25 text-[#999999] hover:border-[#EFEFEF] hover:text-[#EFEFEF]'
            }`}
          >
            ③ SYNC RUNS ({runs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('mapbox')}
            className={`cursor-pointer rounded-none border px-3.5 py-2 font-mono text-xs font-semibold uppercase ${
              tab === 'mapbox'
                ? 'border-[#EFEFEF] bg-[#EFEFEF] text-[#161616]'
                : 'border-[#EFEFEF]/25 text-[#999999] hover:border-[#EFEFEF] hover:text-[#EFEFEF]'
            }`}
          >
            ④ MAPBOX USAGE
          </button>
          <button
            type="button"
            onClick={() => setTab('hot')}
            className={`cursor-pointer rounded-none border px-3.5 py-2 font-mono text-xs font-semibold uppercase ${
              tab === 'hot'
                ? 'border-[#EFEFEF] bg-[#EFEFEF] text-[#161616]'
                : 'border-[#EFEFEF]/25 text-[#999999] hover:border-[#EFEFEF] hover:text-[#EFEFEF]'
            }`}
          >
            ⑤ HOT ARTISTS
          </button>
        </div>

        {/* Submissions Tab */}
        {tab === 'submissions' && (
          <div className="space-y-3">
            {submissions.length === 0 ? (
              <div className="border border-[#EFEFEF]/20 bg-[#1C1C1C] p-6 font-mono text-xs text-[#999999] uppercase">
                NO COMMUNITY SUBMISSIONS YET.
              </div>
            ) : (
              submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="flex flex-col justify-between gap-3 border border-[#EFEFEF]/20 bg-[#1C1C1C] p-4 md:flex-row md:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono">
                      <span
                        className={`border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          sub.status === 'pending'
                            ? 'border-amber-400/50 text-amber-300'
                            : sub.status === 'approved'
                              ? 'border-[#38BDF8]/50 text-[#38BDF8]'
                              : 'border-[#E51919]/60 text-[#E51919]'
                        }`}
                      >
                        {sub.status}
                      </span>
                      <span className="border border-[#EFEFEF]/20 px-2 py-0.5 text-[10px] text-[#EFEFEF] uppercase">
                        {sub.sourcePlatform} · {sub.eventType}
                      </span>
                      <span className="text-xs text-[#999999]">
                        {formatCstShortDate(String(sub.startTime), 'zh')}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#EFEFEF] uppercase">{sub.title}</div>
                    <div className="font-mono text-xs text-[#999999]">
                      {sub.cityZh} · {sub.venueName}
                      {sub.address ? ` (${sub.address})` : ''}
                    </div>
                    <a
                      href={sub.ticketUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block font-mono text-xs text-[#EFEFEF] underline"
                    >
                      {sub.ticketUrl}
                    </a>
                  </div>

                  {sub.status === 'pending' && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSubmissionAction(sub.id, 'approve')}
                        className="inline-flex h-9 cursor-pointer items-center gap-1 border border-[#EFEFEF] bg-[#EFEFEF] px-3.5 font-mono text-xs font-bold text-[#161616] uppercase hover:opacity-85"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>APPROVE & DEDUPE</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSubmissionAction(sub.id, 'reject')}
                        className="inline-flex h-9 cursor-pointer items-center gap-1 border border-[#EFEFEF]/30 px-3 font-mono text-xs text-[#EFEFEF] uppercase hover:border-[#E51919] hover:text-[#E51919]"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>REJECT</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Feeds Tab */}
        {tab === 'feeds' && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddFeed}
              className="flex flex-wrap items-end gap-3 border border-[#EFEFEF]/20 bg-[#1C1C1C] p-4 font-mono text-xs"
            >
              <div className="min-w-[180px] flex-1">
                <label className="mb-1 block text-[10px] text-[#999999] uppercase">FEED NAME</label>
                <input
                  required
                  value={newFeedName}
                  onChange={(e) => setNewFeedName(e.target.value)}
                  placeholder="E.G. 秀动搜艺人 - 法老"
                  className="h-9 w-full rounded-none border-b border-[#EFEFEF]/35 bg-transparent text-[#EFEFEF] focus:border-[#EFEFEF] focus:outline-none"
                />
              </div>
              <div className="min-w-[240px] flex-1">
                <label className="mb-1 block text-[10px] text-[#999999] uppercase">
                  RSSHUB ROUTE PATH
                </label>
                <input
                  required
                  value={newFeedRoute}
                  onChange={(e) => setNewFeedRoute(e.target.value)}
                  className="h-9 w-full rounded-none border-b border-[#EFEFEF]/35 bg-transparent text-[#EFEFEF] focus:border-[#EFEFEF] focus:outline-none"
                />
              </div>
              <label className="flex h-9 items-center gap-2 px-2 text-[#EFEFEF] uppercase">
                <input
                  type="checkbox"
                  checked={newFeedTrusted}
                  onChange={(e) => setNewFeedTrusted(e.target.checked)}
                />
                <span>TRUSTED HIPHOP</span>
              </label>
              <button
                type="submit"
                className="inline-flex h-9 cursor-pointer items-center gap-1 border border-[#EFEFEF] bg-[#EFEFEF] px-4 font-bold text-[#161616] uppercase"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>ADD FEED</span>
              </button>
            </form>

            <div className="overflow-x-auto border border-[#EFEFEF]/20 bg-[#1C1C1C]">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-[#EFEFEF]/20 text-[#999999] uppercase">
                  <tr>
                    <th className="px-4 py-3">FEED</th>
                    <th className="px-4 py-3">ROUTE</th>
                    <th className="px-4 py-3">STATUS</th>
                    <th className="px-4 py-3">ITEMS</th>
                    <th className="px-4 py-3">TOGGLE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEF]/10">
                  {feeds.map((feed) => (
                    <tr key={feed.id}>
                      <td className="px-4 py-2.5 font-medium text-[#EFEFEF]">
                        <div className="flex items-center gap-2">
                          <Rss className="h-3.5 w-3.5 text-[#E51919]" />
                          <span>{feed.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-[11px] text-[#999999]">{feed.routePath}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            feed.lastStatus === 'ok'
                              ? 'border-[#38BDF8]/50 text-[#38BDF8]'
                              : feed.lastStatus === 'error'
                                ? 'border-[#E51919]/60 text-[#E51919]'
                                : 'border-[#EFEFEF]/20 text-[#999999]'
                          }`}
                        >
                          {feed.lastStatus ?? 'PENDING'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[#EFEFEF]">{feed.itemCount}</td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleFeed(feed)}
                          className="cursor-pointer border border-[#EFEFEF]/25 px-2.5 py-1 text-[11px] font-semibold uppercase hover:border-[#EFEFEF]"
                        >
                          {feed.enabled ? 'ENABLED' : 'DISABLED'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Sync Runs Tab */}
        {tab === 'runs' && (
          <div className="overflow-x-auto border border-[#EFEFEF]/20 bg-[#1C1C1C]">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-[#EFEFEF]/20 text-[#999999] uppercase">
                <tr>
                  <th className="px-4 py-3">STARTED</th>
                  <th className="px-4 py-3">TRIGGER</th>
                  <th className="px-4 py-3">STATUS</th>
                  <th className="px-4 py-3">SOURCES</th>
                  <th className="px-4 py-3">EVENTS (FOUND / +INS / ~UPD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEF]/10">
                {runs.map((run) => (
                  <tr key={run.id}>
                    <td className="px-4 py-2.5 text-[#EFEFEF]">
                      {formatCstShortDate(String(run.startedAt), 'zh')}
                    </td>
                    <td className="px-4 py-2.5 text-[#999999] uppercase">{run.triggerType}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          run.status === 'success'
                            ? 'border-[#38BDF8]/50 text-[#38BDF8]'
                            : run.status === 'partial'
                              ? 'border-amber-400/50 text-amber-300'
                              : 'border-[#E51919]/60 text-[#E51919]'
                        }`}
                      >
                        {run.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[#EFEFEF]">
                      {run.feedsSucceeded}/{run.feedsAttempted}
                    </td>
                    <td className="px-4 py-2.5 text-[#EFEFEF]">
                      {run.eventsFound} / +{run.eventsInserted} / ~{run.eventsUpdated}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'mapbox' && <MapboxUsagePanel />}
        {tab === 'hot' && <HotArtistsPanel />}
      </main>
    </div>
  );
}
