import type { CSSProperties, ReactNode } from 'react';
import type { TeamState } from '../../lib/types';
import { Lane, RollingNumber } from '../../components/game';
import { CrownIcon, DuelIcon, OfflineIcon, SparkIcon } from '../../components/icons';
import { useCountdown } from '../../lib/clock';

const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

export function Figures({ state, money = true }: { state: TeamState; money?: boolean }) {
  const ended = state.status === 'ended';
  const gained = ended ? (state.roundPoints ?? 0) : 0;
  const sparks = ended ? (state.roundSparks ?? 0) : 0;
  return (
    <div className={`figures ${money ? '' : 'is-pair'}`}>
      <div className={`figure ${state.rank === 1 && state.score > 0 ? 'is-first' : ''}`}>
        <b className="tnum">
          {state.rank}
          {state.rank === 1 && state.score > 0 && <CrownIcon size={20} />}
        </b>
        <span className="tnum">المركز من {state.teamsCount}</span>
      </div>
      <div data-tour="score" className="figure is-score">
        <b className="tnum">
          <RollingNumber value={state.score} />
        </b>
        <span>
          نقاطك
          {gained !== 0 && (
            <i dir="ltr" className={`tnum ${gained < 0 ? 'text-danger' : 'text-safe'}`}>
              {signed(gained)}
            </i>
          )}
        </span>
      </div>
      {money && (
        <div data-tour="sparks" className="figure is-sparks">
          <b className="tnum">
            <SparkIcon size={20} />
            {state.sparks}
          </b>
          <span>
            شراراتك
            {sparks > 0 && (
              <i dir="ltr" className="tnum text-gold">
                {signed(sparks)}
              </i>
            )}
          </span>
        </div>
      )}
    </div>
  );
}

export function RoundHead({
  state,
  menu,
  live = true,
  restarting,
  note,
  duels = [],
}: {
  state: TeamState;
  menu?: ReactNode;
  live?: boolean;
  restarting?: boolean;
  note?: string;
  duels?: { text: string; mine: number; theirs: number }[];
}) {
  const ended = state.status === 'ended';
  const dead = ended && state.flatlined;

  return (
    <section
      data-tour="card"
      className="round-head"
      style={{ '--tone': dead ? 'var(--color-danger)' : 'var(--color-safe)' } as CSSProperties}
    >
      {menu && (
        <div className="round-top">
          <h2>{state.name}</h2>
          {live ? (
            <span className="round-fate">{dead ? 'توقف نبضك' : 'نبضك مستمر'}</span>
          ) : (
            <span className="round-fate is-off">
              <OfflineIcon size={14} />
              {restarting ? 'السيرفر يتجدّد' : 'انقطع الاتصال'}
            </span>
          )}
          {menu}
        </div>
      )}

      {menu && (
        <Lane
          timeMs={state.timeMs}
          flatlined={dead}
          level={dead ? 'danger' : 'safe'}
          size="md"
          className="monitor-lane round-lane"
        />
      )}

      <Figures state={state} />

      {(note || duels.length > 0) && (
        <div className="round-notes">
          {note && <p className="tnum text-gold">{note}</p>}
          {duels.map((duel, i) => (
            <p key={i}>
              <DuelIcon size={14} className="shrink-0 text-danger" />
              <span className="min-w-0 flex-1 truncate">{duel.text}</span>
              <span className="tnum shrink-0 text-muted">
                {duel.mine}:{duel.theirs}
              </span>
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

const BREAK_MS = 90000;
const FULL_LANE_MS = 30000;

export function BuyTime({ ms }: { ms: number }) {
  const left = useCountdown(ms);
  const secs = Math.ceil(left / 1000);
  const level = secs <= 5 ? 'danger' : secs <= 10 ? 'warn' : 'safe';
  if (left <= 0) return <p className="buy-time is-over">انتهى وقت الشراء</p>;
  return (
    <div
      className="buy-time"
      style={{ '--state': level === 'safe' ? 'var(--color-signal)' : undefined } as CSSProperties}
    >
      <span>وقت الشراء</span>
      <Lane
        timeMs={(left / BREAK_MS) * FULL_LANE_MS}
        level={level}
        size="sm"
        className="lane-bare h-8 min-w-0 flex-1"
        style={
          level === 'safe' ? ({ '--state': 'var(--color-signal)' } as CSSProperties) : undefined
        }
      />
      <b className={`tnum is-${level}`}>{secs}</b>
    </div>
  );
}
