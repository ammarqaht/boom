import type { CSSProperties, ReactNode } from 'react';
import type { TeamState } from '../../lib/types';
import { sparksWord } from '../../lib/cards';
import { useCountdown } from '../../lib/clock';
import { Lane, RollingNumber } from '../../components/game';
import { CrownIcon, DuelIcon, HourglassIcon, OfflineIcon, SparkIcon } from '../../components/icons';

const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

const MEDAL: Record<number, string> = {
  1: 'var(--color-gold)',
  2: 'var(--color-silver)',
  3: 'var(--color-bronze)',
};

function RankPulse({ rank, of }: { rank: number; of: number }) {
  const climbed = (of - rank) / (of - 1);
  return (
    <div
      className={`rank-pulse ${rank === 1 ? 'is-first' : ''}`}
      style={{ '--r': MEDAL[rank] ?? 'var(--color-signal)' } as CSSProperties}
      aria-label={`المركز ${rank} من ${of}`}
    >
      <span className="rank-place">
        <span>المركز</span>
        <b className="tnum">{rank}</b>
        <span className="tnum">من {of}</span>
      </span>
      <span className="rank-line" aria-hidden="true">
        <i className="is-run" style={{ flexGrow: climbed }} />
        <svg viewBox="0 0 48 32" width="48" height="32">
          <path d="M48 16H38l-3-5-4 9-6-19-6 30-4-15H0" />
        </svg>
        <i style={{ flexGrow: 1 - climbed }} />
      </span>
      <CrownIcon size={24} className="rank-crown" />
    </div>
  );
}

export function PlayerCard({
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
  const final = state.status === 'finished';
  const dead = ended && state.flatlined;
  const gained = ended ? (state.roundPoints ?? 0) : 0;
  const sparks = ended ? (state.roundSparks ?? 0) : 0;
  const tone = dead ? 'var(--color-danger)' : ended ? 'var(--color-safe)' : 'var(--color-signal)';

  return (
    <section
      className={`hero-card ${final ? 'mb-6' : ''}`}
      style={{ '--tone': tone } as CSSProperties}
    >
      <span className="hero-lane" aria-hidden="true">
        <Lane
          timeMs={state.timeMs}
          flatlined={dead}
          level={dead ? 'danger' : 'safe'}
          size="md"
          className="lane-bare h-16"
        />
      </span>

      {menu && (
        <div className="hero-top">
          <div className="min-w-0">
            <h2 className="truncate text-[22px] leading-tight font-black">{state.name}</h2>
            {live ? (
              <span className="hero-fate">
                <i aria-hidden="true" />
                {dead ? 'توقف نبضك' : 'صمدت'}
              </span>
            ) : (
              <span className="hero-fate is-off">
                <OfflineIcon size={13} />
                {restarting ? 'السيرفر يتجدّد، ثوانٍ ونعود' : 'انقطع الاتصال، يُعاد الوصل'}
              </span>
            )}
          </div>
          {menu}
        </div>
      )}

      <div className="hero-main">
        <div data-tour="score" className="hero-score">
          <RollingNumber value={state.score} className="tnum hero-points" />
          <span className="hero-unit">
            {gained !== 0 && (
              <b dir="ltr" className={`tnum ${gained < 0 ? 'text-danger' : 'text-safe'}`}>
                {signed(gained)}
              </b>
            )}
            نقاطك
          </span>
        </div>
        {!final && (
          <div data-tour="sparks" className="hero-sparks">
            <span>
              <SparkIcon size={24} />
              <b className="tnum">{state.sparks}</b>
            </span>
            <span className="hero-unit">
              {sparksWord(state.sparks)}
              {sparks > 0 && (
                <b dir="ltr" className="tnum text-gold">
                  {signed(sparks)}
                </b>
              )}
            </span>
          </div>
        )}
      </div>

      {(note || duels.length > 0) && (
        <div className="hero-notes">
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

      {state.teamsCount > 1 && <RankPulse rank={state.rank} of={state.teamsCount} />}
    </section>
  );
}

const BREAK_MS = 90000;

export function BreakTimer({ ms }: { ms: number }) {
  const left = useCountdown(ms);
  const secs = Math.ceil(left / 1000);
  const color =
    left === 0
      ? 'var(--color-muted)'
      : secs <= 5
        ? 'var(--color-danger)'
        : secs <= 10
          ? 'var(--color-warn)'
          : 'var(--color-signal)';

  return (
    <div
      className="relative mt-3 shrink-0 overflow-hidden rounded-[18px] bg-surface px-4 py-3 shadow-[inset_0_0_0_1px_var(--color-line)]"
      style={{ '--c': color } as CSSProperties}
    >
      <div className="flex items-center gap-3">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-[12px]"
          style={{ color: 'var(--c)', background: 'color-mix(in srgb, var(--c) 15%, transparent)' }}
        >
          <HourglassIcon size={18} />
        </span>
        <span className="min-w-0 flex-1 text-[14px] font-bold text-ink-2">
          {left > 0 ? 'وقت الشراء' : 'انتهى وقت الشراء، الجولة تبدأ قريباً'}
        </span>
        {left > 0 && (
          <b className="tnum text-[26px] leading-none font-black" style={{ color: 'var(--c)' }}>
            {secs}
            <span className="mr-0.5 text-[13px] font-bold text-muted">ث</span>
          </b>
        )}
      </div>
      <span className="absolute inset-x-0 bottom-0 h-[3px] bg-line" aria-hidden="true">
        <span
          className="absolute inset-y-0 right-0 transition-[width] duration-200 ease-linear"
          style={{ width: `${Math.min(1, left / BREAK_MS) * 100}%`, background: 'var(--c)' }}
        />
      </span>
    </div>
  );
}
