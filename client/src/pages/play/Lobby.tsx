import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PublicTeam, RoomState, TeamState } from '../../lib/types';
import { CARD_LOOK } from '../../lib/cards';
import { CardGlyph } from '../../components/CardGlyph';
import { BeatTitle } from '../../components/game';
import { SparkIcon } from '../../components/icons';
import { LivesBar, livesFor, playersWord } from '../../components/lives';
import { arabic, rankPoints } from '../home/demo';

const HEAD = {
  points: (
    <>
      <path className="g-rest" d="M27 36H0" />
      <path className="g-fill" d="M35 6h42v22c0 14-9 23-21 23S35 42 35 28z" />
      <path d="M300 36h-12M85 36c8-6 11-14 10-22H77M35 14H17c-1 8 2 16 10 22" />
      <path d="M300 36H68l-5-14-8 25-5-11h-7M56 51v9M43 67h26M47 67c1-5 4-7 9-7s8 2 9 7" />
    </>
  ),
  sparks: (
    <>
      <path className="g-rest" d="M35 36H0" />
      <path className="g-fill" d="M64 3 32 41h20l-5 28 33-39H59z" />
      <path className="g-half" d="M64 3 32 41h20l3-11z" />
      <path d="M300 36H76" />
    </>
  ),
  cards: (
    <>
      <path className="g-rest" d="M22 36H0" />
      <rect
        className="g-fill"
        x="28"
        y="13"
        width="32"
        height="46"
        rx="6"
        transform="rotate(-13 44 36)"
      />
      <rect
        className="g-fill"
        x="50"
        y="11"
        width="34"
        height="49"
        rx="6"
        transform="rotate(7 67 36)"
      />
      <path d="M300 36H76l-4-11-7 21-4-10h-3" />
    </>
  ),
  end: (
    <>
      <path
        className="g-fill"
        d="M56 67C30 50 25 36 29 24 35 11 51 12 56 24c5-12 21-13 27 0 4 12-1 26-27 43z"
      />
      <path d="M300 36H79l-4-13-7 25-4-12h-6" />
      <path className="g-rest" d="M58 36H0" />
    </>
  ),
};

const RULE = {
  right: <path d="M27 5 13 18 6 11" />,
  longest: <path d="M16 19C7 13 5 9 6 6c2-5 8-4 10 0 2-4 8-5 10 0 1 3-1 7-10 13z" />,
  stopped: <path d="M31 11h-6l-2-7-4 13-2-6H1" />,
  round: <path d="M31 11H21l-2-8-5 16-3-8H1" />,
  streak: <path d="M31 6l-6 10-4-4M21 6l-6 10-4-4M11 6 5 16l-4-4" />,
};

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
  const lives = livesFor(inRoom);
  const top = rankPoints(0, inRoom > 1 ? inRoom : 6);

  return (
    <div className="lobby">
      <header className="lobby-head">
        <h2>{room?.name || title}</h2>
        {room?.name && <p>{title}</p>}
      </header>

      <BeatTitle className="text-[0.9375rem]">توجيهات اللعبة</BeatTitle>

      <Guide tone="signal" glyph="points" title="نقاط الفوز">
        <Rule icon="right" text="كل إجابة صحيحة">
          +{arabic(1)}
        </Rule>
        <Rule icon="longest" text="اصمد أطول من غيرك">
          حتى +{arabic(top)}
        </Rule>
        <Rule icon="stopped" text="إن توقف نبضك" dim>
          صفر
        </Rule>
      </Guide>

      <Guide tone="gold" glyph="sparks" title="الشرارات">
        <Rule icon="round" text="كل جولة تلعبها">
          <SparkIcon size={16} />
          {arabic(3)}
        </Rule>
        <Rule icon="streak" text="٣ إجابات صحيحة متتالية">
          <SparkIcon size={16} />
          {arabic(2)}
        </Rule>
      </Guide>

      <Guide tone="silver" glyph="cards" title="البطاقات">
        <Strip state={state} />
      </Guide>

      <Guide tone="signal" glyph="end" title="متى تنتهي الجولة؟">
        <div className="guide-rule is-end">
          <span>{lives > 1 ? `إذا توقف نبض ${playersWord(lives)}` : 'إذا توقف نبض أول لاعب'}</span>
          <LivesBar lives={lives} fallen={[]} size="md" />
        </div>
      </Guide>
    </div>
  );
}

function Guide({
  tone,
  glyph,
  title,
  children,
}: {
  tone: 'signal' | 'gold' | 'silver';
  glyph: keyof typeof HEAD;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="card-face guide" style={{ '--c': `var(--color-${tone})` } as CSSProperties}>
      <div className="guide-head">
        <svg viewBox="0 0 112 72" className="glyph" aria-hidden="true">
          {HEAD[glyph]}
        </svg>
        <h3>{title}</h3>
        <i aria-hidden="true" />
      </div>
      {children}
    </section>
  );
}

function Rule({
  icon,
  text,
  dim = false,
  children,
}: {
  icon: keyof typeof RULE;
  text: string;
  dim?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`guide-rule ${dim ? 'is-dim' : ''}`}>
      <svg viewBox="0 0 32 22" aria-hidden="true">
        {RULE[icon]}
      </svg>
      <span>{text}</span>
      <b className="tnum">{children}</b>
    </div>
  );
}

function Strip({ state }: { state: TeamState }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const cards = [...state.shop.cards].sort((a, b) => b.price - a.price);

  const onScroll = () => {
    const el = box.current;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    const moved = Math.abs(el.scrollLeft);
    const ended = moved >= el.scrollWidth - el.clientWidth - 4;
    setAt(ended ? cards.length - 1 : Math.round(moved / (card.offsetWidth + 12)));
  };

  return (
    <div className="lobby-cards">
      <div ref={box} onScroll={onScroll} className="lobby-strip no-scrollbar">
        {cards.map((card) => (
          <article
            key={card.id}
            data-card={card.id}
            className="card-face"
            style={{ '--c': CARD_LOOK[card.id].color } as CSSProperties}
          >
            <CardGlyph id={card.id} />
            <h4>
              {card.name}
              <span className="lab-card-price tnum">
                <SparkIcon size={14} />
                {arabic(card.price)}
              </span>
            </h4>
            <p>{CARD_LOOK[card.id].effect}</p>
          </article>
        ))}
      </div>
      <div className="lobby-dots">
        {cards.map((card, i) => (
          <button
            key={card.id}
            type="button"
            aria-label={card.name}
            aria-current={i === at}
            onClick={() => {
              box.current?.children[i]?.scrollIntoView({
                behavior: 'smooth',
                inline: 'start',
                block: 'nearest',
              });
              setAt(i);
            }}
          >
            <i />
          </button>
        ))}
      </div>
    </div>
  );
}
