'use client';

import { Flame, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { FeaturedArtistRow } from '@/db/schema';

interface HotName {
  name: string;
  reason: 'featured' | 'top';
  cities: number;
}

interface HotListResponse {
  featured: FeaturedArtistRow[];
  hot: HotName[];
}

async function fetchHotList(): Promise<HotListResponse | null> {
  const res = await fetch('/api/admin/featured-artists');
  if (!res.ok) return null;
  return (await res.json()) as HotListResponse;
}

/**
 * Featured artists (edited here) and the full HOT list they produce, with the
 * artists headlining the biggest tours added automatically.
 */
export function HotArtistsPanel() {
  const [featured, setFeatured] = useState<FeaturedArtistRow[]>([]);
  const [hot, setHot] = useState<HotName[]>([]);
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = useCallback((data: HotListResponse | null) => {
    if (!data) return;
    setFeatured(data.featured ?? []);
    setHot(data.hot ?? []);
  }, []);

  const load = useCallback(async () => apply(await fetchHotList()), [apply]);

  useEffect(() => {
    let active = true;
    void fetchHotList().then((data) => active && apply(data));
    return () => {
      active = false;
    };
  }, [apply]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const res = await fetch('/api/admin/featured-artists', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    setBusy(false);
    if (res.ok) {
      setName('');
      await load();
    } else {
      setMessage(res.status === 409 ? 'ALREADY FEATURED' : 'COULD NOT ADD THIS NAME');
    }
  }

  async function remove(id: string) {
    const res = await fetch('/api/admin/featured-artists', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (res.ok) await load();
  }

  const top = hot.filter((h) => h.reason === 'top');

  return (
    <div className="space-y-4 font-mono text-xs">
      <p className="max-w-3xl leading-relaxed text-[#999999]">
        SHOWS WITH A FEATURED ARTIST ON THE BILL GET THE HOT TAG. A NAME MATCHES BY ITS CHINESE OR LATIN PART, SO
        “GAI” ALSO TAGS “GAI周延”. THE {top.length} ARTISTS HEADLINING THE BIGGEST TOURS ARE ADDED AUTOMATICALLY.
        CHANGES SHOW ON THE SITE WITHIN FIVE MINUTES.
      </p>

      <form onSubmit={add} className="flex flex-wrap items-end gap-3 border border-[#EFEFEF]/20 bg-[#1C1C1C] p-4">
        <div className="min-w-[220px] flex-1">
          <label htmlFor="featured-name" className="mb-1 block text-[10px] text-[#999999] uppercase">
            ARTIST NAME
          </label>
          <input
            id="featured-name"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="E.G. 法老"
            className="h-9 w-full rounded-none border-b border-[#EFEFEF]/35 bg-transparent text-[#EFEFEF] focus:border-[#EFEFEF] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-9 cursor-pointer items-center gap-1 border border-[#EFEFEF] bg-[#EFEFEF] px-4 font-bold text-[#161616] uppercase disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>FEATURE ARTIST</span>
        </button>
        {message && <span className="text-[#E51919] uppercase">{message}</span>}
      </form>

      <section className="border border-[#EFEFEF]/20 bg-[#1C1C1C] p-4">
        <h3 className="mb-3 text-[10px] text-[#999999] uppercase">FEATURED ({featured.length})</h3>
        <ul className="flex flex-wrap gap-2">
          {featured.map((f) => (
            <li key={f.id} className="inline-flex h-8 items-center gap-2 border border-[#EFEFEF]/35 pl-3 text-[#EFEFEF]">
              <span>{f.name}</span>
              <button
                type="button"
                onClick={() => remove(f.id)}
                aria-label={`REMOVE ${f.name}`}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center text-[#999999] hover:text-[#E51919]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="border border-[#EFEFEF]/20 bg-[#1C1C1C] p-4">
        <h3 className="mb-3 text-[10px] text-[#999999] uppercase">TOP TOURS, ADDED AUTOMATICALLY ({top.length})</h3>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {top.map((h) => (
            <li key={h.name} className="flex items-center gap-2 text-[#EFEFEF]">
              <Flame className="h-3.5 w-3.5 text-[#E51919]" aria-hidden="true" />
              <span>{h.name}</span>
              <span className="text-[#999999]">· {h.cities} CITIES</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
