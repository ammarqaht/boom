import type { CSSProperties } from 'react';
import type { CardId } from '../../lib/types';
import { CARD_LOOK } from '../../lib/cards';
import { CardArt, CardTrace } from '../../components/art';
import { SparkIcon } from '../../components/icons';
import { Lane } from '../../components/game';
import { formatTime } from '../../components/ui';
import { CATALOG, arabic } from './demo';
import { tap, useInView, usePageVisible, useReel, wrap } from './hooks';

const SPEED = 2.5;
const JOLT_G = 3000;

type Side = {
  ms: number;
  flat?: boolean;
  frost?: boolean;
  gold?: boolean;
  dark?: boolean;
  mark?: CardId;
  pts?: string;
};
type Hit = {
  side: 'you' | 'rival';
  at: number;
  tone: 'up' | 'down' | 'hold';
  text?: string;
  icon?: CardId;
};
type Scene = { you: Side; rival: Side; hits: Hit[] };

const sec = (n: number) => arabic(n);

const SCENES: Record<CardId, { long: number; still: number; at: (g: number) => Scene }> = {
  time: {
    long: 11000,
    still: 6000,
    at: (g) => ({
      you: { ms: 18000 - g + (g >= 1500 ? 15000 : 0), mark: 'time' },
      rival: { ms: 18000 - g },
      hits: [{ side: 'you', at: 1500, tone: 'up', text: `+${sec(15)}` }],
    }),
  },
  shield: {
    long: 15500,
    still: 7500,
    at: (g) => ({
      you: { ms: 22000 - g - (g >= 12000 ? 3000 : 0), mark: g < 12000 ? 'shield' : undefined },
      rival: { ms: 22000 - g },
      hits: [
        { side: 'you', at: 3000, tone: 'hold', text: sec(0) },
        { side: 'you', at: 6000, tone: 'hold', text: sec(0) },
        { side: 'you', at: 9000, tone: 'hold', text: sec(0) },
        { side: 'you', at: 12000, tone: 'down', text: `−${sec(3)}` },
      ],
    }),
  },
  revive: {
    long: 13000,
    still: 10500,
    at: (g) => ({
      you:
        g < 7000
          ? { ms: 7000 - g, mark: 'revive' }
          : g < 8500
            ? { ms: 0, flat: true, mark: 'revive' }
            : { ms: 20000 - (g - 8500) },
      rival: { ms: 22000 - g },
      hits: [{ side: 'you', at: 8500, tone: 'up', text: `+${sec(20)}` }],
    }),
  },
  double: {
    long: 15000,
    still: 13000,
    at: (g) => ({
      you: {
        ms: 22000 - g,
        gold: true,
        pts: g >= 11000 ? `${sec(4)} × ${sec(2)} = ${sec(8)}` : undefined,
      },
      rival: { ms: 20000 - g, pts: g >= 11000 ? sec(3) : undefined },
      hits: [],
    }),
  },
  freeze: {
    long: 13000,
    still: 5000,
    at: (g) => ({
      you: { ms: 20000 - g },
      rival: { ms: 21000 - g, frost: g >= 2500 && g < 10500 },
      hits: [{ side: 'rival', at: 2500, tone: 'down', icon: 'freeze' }],
    }),
  },
  steal: {
    long: 11000,
    still: 6000,
    at: (g) => ({
      you: { ms: 18000 - g + (g >= 4000 ? 8000 : 0) },
      rival: { ms: 24000 - g - (g >= 4000 ? 8000 : 0) },
      hits: [
        { side: 'you', at: 4000, tone: 'up', text: `+${sec(8)}` },
        { side: 'rival', at: 4000, tone: 'down', text: `−${sec(8)}` },
      ],
    }),
  },
  duel: {
    long: 15000,
    still: 13000,
    at: (g) => {
      const mine = Math.min(3, Math.floor(g / 2800));
      const theirs = Math.min(2, Math.floor(g / 4200));
      return {
        you: {
          ms: 22000 - g,
          mark: 'duel',
          pts: g >= 11000 ? `+${sec(5)}` : `${sec(mine)}:${sec(theirs)}`,
        },
        rival: {
          ms: 22000 - g,
          mark: 'duel',
          pts: g >= 11000 ? sec(0) : `${sec(theirs)}:${sec(mine)}`,
        },
        hits: [],
      };
    },
  },
  mirror: {
    long: 14000,
    still: 6000,
    at: (g) => ({
      you: { ms: 20000 - g, mark: g < 4000 ? 'mirror' : undefined },
      rival: { ms: 21000 - g, frost: g >= 4000 && g < 12000 },
      hits: [
        { side: 'you', at: 4000, tone: 'hold', icon: 'freeze' },
        { side: 'rival', at: 4000, tone: 'down', icon: 'freeze' },
      ],
    }),
  },
};

function Row({ name, side, hits, g }: { name: string; side: Side; hits: Hit[]; g: number }) {
  const Mark = side.mark ? CARD_LOOK[side.mark].Icon : null;
  const shown = hits.filter((h) => g >= h.at && g - h.at < JOLT_G);

  return (
    <div className={`lab-row ${side.frost ? 'frosted' : ''} ${side.gold ? 'gilded' : ''}`}>
      <span className="lab-name">{name}</span>
      <div className="relative min-w-0 flex-1">
        {side.dark ? (
          <div className="lab-dark h-14" />
        ) : (
          <Lane timeMs={side.ms} flatlined={side.flat} size="md" className="h-14 w-full" />
        )}
        {shown.map((h) => {
          const Icon = h.icon ? CARD_LOOK[h.icon].Icon : null;
          return (
            <span key={`${h.at}${h.side}`} className={`demo-jolt tnum is-${h.tone}`}>
              {Icon ? <Icon size={22} /> : h.text}
            </span>
          );
        })}
      </div>
      <span className="lab-side">
        {Mark && (
          <span className={`lab-mark ${CARD_LOOK[side.mark!].ink}`}>
            <Mark size={16} />
          </span>
        )}
        <span className="lab-time tnum">
          {side.pts ?? (side.dark ? '؟' : side.flat ? sec(0) : formatTime(side.ms))}
        </span>
      </span>
    </div>
  );
}

const FRAMES = CATALOG.map(({ id }) => ({
  long: SCENES[id].long / SPEED,
  still: SCENES[id].still / SPEED,
}));
const HALF = CATALOG.length / 2;

export function CardLab() {
  const [box, inView] = useInView<HTMLDivElement>();
  const visible = usePageVisible();
  const { at, t, pick } = useReel(inView && visible, FRAMES);
  const card = CATALOG[wrap(at, CATALOG.length)];
  const g = t * SPEED;
  const now = SCENES[card.id].at(g);

  return (
    <div ref={box} className="lab">
      <div className="lab-ring" role="group" aria-label="البطاقات">
        {CATALOG.map((c, i) => {
          const away = wrap(i - at + HALF, CATALOG.length) - HALF;
          const lap = Math.floor((i - at + HALF) / CATALOG.length);
          const far = Math.abs(away);
          return (
            <button
              key={`${c.id}${lap}`}
              type="button"
              aria-pressed={away === 0}
              aria-label={c.name}
              tabIndex={far > 2 ? -1 : 0}
              data-card={c.id}
              className={`lab-card card-face ${away === 0 ? 'is-lit' : ''} ${far > 2 ? 'is-away' : ''}`}
              style={{ '--c': CARD_LOOK[c.id].color, '--d': away, '--far': far } as CSSProperties}
              onClick={() => {
                tap();
                pick(at + away);
              }}
            >
              <CardArt id={c.id} live={away === 0 && inView} className="lab-art" />
              <CardTrace id={c.id} live={away === 0 && inView} />
              <span className="lab-card-name">{c.name}</span>
              <span className="lab-card-price tnum">
                <SparkIcon size={14} />
                {arabic(c.price)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="lab-stage">
        <p key={card.id} className="lab-effect rise-in">
          {CARD_LOOK[card.id].effect}
        </p>
        <Row name="أنت" side={now.you} hits={now.hits.filter((h) => h.side === 'you')} g={g} />
        <Row
          name="الخصم"
          side={now.rival}
          hits={now.hits.filter((h) => h.side === 'rival')}
          g={g}
        />
      </div>
    </div>
  );
}
