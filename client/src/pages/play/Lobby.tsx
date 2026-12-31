import { useState, type CSSProperties, type ReactNode } from 'react';
import type { PublicTeam, RoomState, TeamState } from '../../lib/types';
import { CARD_LOOK, sparksWord } from '../../lib/cards';
import { Lane } from '../../components/game';
import { CardGlyph } from '../../components/CardGlyph';
import { CrownIcon, FlatlineIcon, SparkIcon, UsersIcon } from '../../components/icons';
import { livesFor, playersWord } from '../../components/lives';
import { dangerLevel, formatTime, levelVar } from '../../components/ui';
import { DEMO, arabic, rankPoints } from '../home/demo';
import { useInView, usePageVisible, useReel, wrap, type Frame } from '../home/hooks';
import { TRACE } from '../home/Stages';

const PLUS = DEMO.bonusMs / 1000;
const MINUS = DEMO.penaltyMs / 1000;

export function Lobby({
  state,
  teams,
  room,
  title,
}: {
  state: TeamState;
  teams: PublicTeam[];
  room: RoomState | null;
  title: string;
}) {
  const inRoom = teams.filter((team) => !team.waiting).length;
  const others = teams.filter((team) => team.id !== state.id).reverse();
  const lives = livesFor(inRoom);

  return (
    <div className="lobby">
      <header className="lobby-head">
        <h2>{room?.name || title}</h2>
        {room && <b className="lobby-code">{room.code}</b>}
        <p>{room?.name ? title : ''}</p>
        <span className="lobby-count tnum" aria-label={`في الغرفة ${teams.length}`}>
          <UsersIcon size={18} />
          <b key={teams.length} className="thump">
            {arabic(teams.length)}
          </b>
        </span>
        {others.length > 0 && (
          <div className="lobby-names">
            {others.map((team) => (
              <span key={team.id} className="rise-in">
                {team.name}
              </span>
            ))}
          </div>
        )}
      </header>

      <Band title="وقتك ينقص، وإجابتك تنقذه" trace={TRACE.alive} frames={TIME_FRAMES}>
        {(t) => <TimeBand t={t} />}
      </Band>
      <Band
        title={
          lives > 1 ? `يتوقف نبض ${playersWord(lives)}، فتنتهي الجولة` : 'يتوقف نبض، فتنتهي الجولة'
        }
        trace={TRACE.stop}
        frames={STOP_FRAMES}
      >
        {(t) => <StopBand t={t} top={rankPoints(0, inRoom > 1 ? inRoom : 6)} />}
      </Band>
      <Band title="شراراتك تشتري بطاقاتك" trace={TRACE.spark} frames={cardFrames(state)}>
        {(t, at) => <CardBand state={state} t={t} at={at} />}
      </Band>
    </div>
  );
}

function Band({
  title,
  trace,
  frames,
  children,
}: {
  title: string;
  trace: string;
  frames: Frame[];
  children: (t: number, at: number) => ReactNode;
}) {
  const [box, inView] = useInView<HTMLElement>();
  const visible = usePageVisible();
  const [reel] = useState(frames);
  const { at, t } = useReel(inView && visible, reel);
  const { long } = reel[wrap(at, reel.length)];
  return (
    <section ref={box} className="band">
      <svg viewBox="0 0 240 44" preserveAspectRatio="none" className="band-edge" aria-hidden="true">
        <path className="is-body" d={`${trace}V44H240Z`} />
        <path d={trace} />
        <path
          d={trace}
          className="is-drawn"
          style={{ clipPath: `inset(-20% 0 -20% ${100 - (t / long) * 100}%)` }}
        />
      </svg>
      <h3>{title}</h3>
      {children(t, at)}
    </section>
  );
}

function Figures({ children }: { children: ReactNode }) {
  return <dl className="band-figures">{children}</dl>;
}

function Figure({
  tone,
  on = false,
  value,
  label,
}: {
  tone: string;
  on?: boolean;
  value: ReactNode;
  label: string;
}) {
  return (
    <div style={{ '--f': `var(--color-${tone})` } as CSSProperties} className={on ? 'is-on' : ''}>
      <dt>{label}</dt>
      <dd className="tnum">{value}</dd>
    </div>
  );
}

const TIME_FRAMES = [{ long: 6400, still: 1800 }];
const UP_AT = 1500;
const DOWN_AT = 4300;

function TimeBand({ t }: { t: number }) {
  const up = t >= UP_AT;
  const down = t >= DOWN_AT;
  const ms = 19000 - t + (up ? DEMO.bonusMs : 0) - (down ? DEMO.penaltyMs : 0);
  return (
    <>
      <div className="band-row" aria-hidden="true">
        <Lane timeMs={ms} size="md" className="h-14 min-w-0 flex-1" />
        <b
          className="band-clock ink-state tnum"
          style={{ '--state': levelVar[dangerLevel(ms)] } as CSSProperties}
        >
          {formatTime(ms)}
        </b>
      </div>
      <Figures>
        <Figure
          tone="safe"
          on={up && t < UP_AT + 1400}
          value={`+${arabic(PLUS)}`}
          label="للصحيحة"
        />
        <Figure
          tone="danger"
          on={down && t < DOWN_AT + 1400}
          value={`−${arabic(MINUS)}`}
          label="للخاطئة"
        />
      </Figures>
    </>
  );
}

const STOP_FRAMES = [{ long: 7600, still: 6000 }];
const FLAT_AT = 3000;
const CROWN_AT = 4200;

function StopBand({ t, top }: { t: number; top: number }) {
  const flat = t >= FLAT_AT;
  const crowned = t >= CROWN_AT;
  const played = Math.min(t, FLAT_AT);
  return (
    <>
      <div className="grid gap-1.5" aria-hidden="true">
        <div className="band-row">
          <Lane
            timeMs={21000 - played * 1.6}
            size="md"
            className={`h-10 min-w-0 flex-1 band-fade ${crowned ? 'is-dim' : ''}`}
          />
          <b className="band-clock is-small tnum">
            {crowned ? (
              <span key="crown" className="thump flex items-center gap-1 text-gold">
                <CrownIcon size={24} />+{arabic(top)}
              </span>
            ) : (
              formatTime(21000 - played * 1.6)
            )}
          </b>
        </div>
        <div className="band-row">
          <Lane
            timeMs={Math.max(0, 6000 - played * 2)}
            flatlined={flat}
            size="md"
            className="h-10 min-w-0 flex-1"
          />
          <b className={`band-clock is-small tnum ${flat ? 'text-danger' : ''}`}>
            {flat ? (
              <FlatlineIcon size={28} className="thump" />
            ) : (
              formatTime(Math.max(0, 6000 - played * 2))
            )}
          </b>
        </div>
      </div>
      <Figures>
        <Figure tone="signal" value={`+${arabic(1)}`} label="نقطة لكل صحيحة" />
        <Figure
          tone="gold"
          on={crowned && t < CROWN_AT + 1600}
          value={`+${arabic(top)}`}
          label="لأطول نبض"
        />
      </Figures>
    </>
  );
}

const cardFrames = (state: TeamState) => state.shop.cards.map(() => ({ long: 4600, still: 2000 }));

function CardBand({ state, at }: { state: TeamState; t: number; at: number }) {
  const cards = state.shop.cards;
  const card = cards[wrap(at, cards.length)];
  const { color, effect } = CARD_LOOK[card.id];
  return (
    <>
      <div key={card.id} className="band-card" aria-hidden="true">
        <span data-card={card.id} className="card-face" style={{ '--c': color } as CSSProperties}>
          <CardGlyph id={card.id} live />
          <span className="lab-card-price tnum">
            <SparkIcon size={14} />
            {arabic(card.price)}
          </span>
        </span>
        <div className="rise-in">
          <b>{card.name}</b>
          <p>{effect}</p>
        </div>
      </div>
      <Figures>
        <Figure
          tone="gold"
          value={
            <>
              <SparkIcon size={18} />
              {arabic(3)}
            </>
          }
          label={`${sparksWord(3)} لكل جولة`}
        />
        <Figure
          tone="gold"
          value={
            <>
              <SparkIcon size={18} />
              {arabic(2)}
            </>
          }
          label="لكل ٣ صحيحة متتالية"
        />
      </Figures>
    </>
  );
}
