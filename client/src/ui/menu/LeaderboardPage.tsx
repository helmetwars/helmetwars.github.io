import { censored } from '@helmet-wars/shared';
import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { careerOf, type Career } from '../../game/core/career';
import { type MenuProps } from './common';

/** Where the leaderboard table lives. Both are public by design; the row-level security allows reading only. */
const SUPABASE_URL = ((import.meta.env?.VITE_SUPABASE_URL as string | undefined) ?? '').trim().replace(/\/$/, '');
const SUPABASE_KEY = ((import.meta.env?.VITE_SUPABASE_KEY as string | undefined) ?? '').trim();

type Row = Career;

type State = { status: 'off' } | { status: 'loading' } | { status: 'error' } | { status: 'ready'; rows: Row[] };

/** The best players from online matches, with every name that has played one. */
export function LeaderboardPage(_props: MenuProps) {
  const [state, setState] = useState<State>(SUPABASE_URL && SUPABASE_KEY ? { status: 'loading' } : { status: 'off' });
  const [reload, setReload] = useState(0);
  /** The player whose career is open below the table. */
  const [picked, setPicked] = useState<Row | null>(null);

  useEffect(() => {
    if (!SUPABASE_URL || !SUPABASE_KEY) return;
    let live = true;
    setState({ status: 'loading' });
    // Most kills first, from bot and online matches alike.
    const query = 'select=name,matches,wins,kills,deaths,seconds&order=kills.desc,deaths.asc&limit=100';
    fetch(`${SUPABASE_URL}/rest/v1/leaderboard?${query}`, {
      headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${SUPABASE_KEY}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })
      .then((r) => (r.ok ? (r.json() as Promise<Row[]>) : Promise.reject(new Error(String(r.status)))))
      .then((rows) => live && setState({ status: 'ready', rows }))
      .catch(() => live && setState({ status: 'error' }));
    return () => {
      live = false;
    };
  }, [reload]);

  return (
    <div className="room-page leaderboard">
      <header>
        <h1 className="display">Leaderboard</h1>
        <p className="board-note">Bot, offline and online matches all count. Tap a name to see their career.</p>
      </header>
      <section className="lb-section">
        <div className="lb-title">
          <h2 className="display"><Icon name="people" /> Best players</h2>
          <button className="view display" onClick={() => setReload((n) => n + 1)}>Refresh</button>
        </div>
        {state.status === 'off' && <p className="status">The leaderboard is not connected yet.</p>}
        {state.status === 'loading' && (
          <ol className="lb-list lb-skeleton" role="status" aria-label="Loading the leaderboard">
            {Array.from({ length: 8 }, (_, i) => (
              <li key={i} />
            ))}
          </ol>
        )}
        {state.status === 'error' && (
          <div className="lb-error" role="alert">
            <p className="status bad">The leaderboard did not load. Check your connection.</p>
            <button className="view display" onClick={() => setReload((n) => n + 1)}>
              Try again
            </button>
          </div>
        )}
        {state.status === 'ready' && !state.rows.length && <p className="status">No online matches recorded yet.</p>}
        {state.status === 'ready' && state.rows.length > 0 && (
          <ol className="lb-list">
            <li className="lb-head" aria-hidden="true">
              <span>#</span>
              <span>Player</span>
              <span>Kills</span>
              <span>Deaths</span>
              <span>Wins</span>
            </li>
            {state.rows.map((row, i) => (
              <li key={row.name}>
                <button className={`lb-row${picked?.name === row.name ? ' open' : ''}`} onClick={() => setPicked(row)} aria-label={`Career of ${censored(row.name)}`}>
                  <span className="lb-rank">{i === 0 ? <Icon name="crown" /> : i + 1}</span>
                  <span className="lb-name">{censored(row.name)}</span>
                  <span>{row.kills}</span>
                  <span>{row.deaths}</span>
                  <span>{row.wins}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
      {picked && (
        <div className="closer career-closer" onClick={() => setPicked(null)}>
          <div className="panel career-card" role="dialog" aria-label={`Career of ${censored(picked.name)}`} onClick={(e) => e.stopPropagation()}>
            <button className="shut" aria-label="Close" onClick={() => setPicked(null)}>
              ✕
            </button>
            <h2 className="display career-name">{censored(picked.name)}</h2>
            <CareerTiles row={picked} />
          </div>
        </div>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <b className="stat-value display">{value}</b>
    </div>
  );
}

/** Everything in one player's career: totals and the figures worked out from them. */
/** Seconds as hours, minutes and seconds, e.g. "2h 05m 09s". */
function clock(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(t / 3600)}h ${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}m ${String(t % 60).padStart(2, '0')}s`;
}

function CareerTiles({ row }: { row: Row }) {
  const c = careerOf(row);
  return (
    <div className="stat-grid career">
      <Tile label="Time played" value={clock(row.seconds)} />
      <Tile label="Matches" value={row.matches} />
      <Tile label="Wins" value={`${row.wins} · ${c.winRate}%`} />
      <Tile label="Kills" value={row.kills} />
      <Tile label="Deaths" value={row.deaths} />
      <Tile label="Kills per death" value={c.ratio.toFixed(2)} />
      <Tile label="Minutes per match" value={c.minutesPerMatch.toFixed(1)} />
      <Tile label="Kills per minute" value={c.killsPerMinute.toFixed(2)} />
    </div>
  );
}
