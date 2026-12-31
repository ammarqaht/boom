import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PublicTeam, RoomState, TeamState } from '../../lib/types';
import { CARD_LOOK } from '../../lib/cards';
import { CardGlyph } from '../../components/CardGlyph';
import { SparkIcon, UsersIcon } from '../../components/icons';
import { livesFor, playersWord } from '../../components/lives';
import { DEMO, arabic, rankPoints } from '../home/demo';

const START = 30;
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
  const top = rankPoints(0, inRoom > 1 ? inRoom : 6);

  return (
    <div className="lobby">
      <header className="lobby-head">
        <h2>{room?.name || title}</h2>
        {room && <b className="lobby-code">{room.code}</b>}
        <p>{room?.name ? title : ''}</p>
        <span className="lobby-count tnum" aria-label={`في الغرفة ${teams.length}`}>
          <UsersIcon size={18} />
          <b>{arabic(teams.length)}</b>
        </span>
        {others.length > 0 && (
          <div className="lobby-names">
            {others.map((team) => (
              <span key={team.id}>{team.name}</span>
            ))}
          </div>
        )}
      </header>

      <Band title="وقتك ينقص، وإجابتك تنقذه">
        <Figure tone="signal" value={arabic(START)} label="ثانية تبدأ بها" />
        <Figure tone="safe" value={`+${arabic(PLUS)}`} label="للصحيحة" />
        <Figure tone="danger" value={`−${arabic(MINUS)}`} label="للخاطئة" />
      </Band>
      <Band
        title={
          lives > 1 ? `يتوقف نبض ${playersWord(lives)}، فتنتهي الجولة` : 'يتوقف نبض، فتنتهي الجولة'
        }
      >
        <Figure tone="signal" value={`+${arabic(1)}`} label="لكل صحيحة" />
        <Figure tone="signal" value={`+${arabic(top)}`} label="لأطول نبض" />
        <Figure tone="muted" value="صفر" label="لمن توقف نبضه" />
      </Band>
      <Band title="شراراتك تشتري بطاقاتك" foot={<Strip state={state} />}>
        <Figure tone="gold" spark value={arabic(3)} label="لكل جولة" />
        <Figure tone="gold" spark value={arabic(2)} label="لكل ٣ صحيحة متتالية" wide />
      </Band>
    </div>
  );
}

function Band({ title, foot, children }: { title: string; foot?: ReactNode; children: ReactNode }) {
  return (
    <section className="band">
      <svg viewBox="0 0 120 44" className="band-edge" aria-hidden="true">
        <path
          className="is-body"
          d="M120 24H88l-4-3-4 3h-5l-3 3-5-22-5 27-3-8h-6l-4-4-4 4H-2000V44H120Z"
        />
        <path d="M45 24H-2000" />
        <path className="is-beat" d="M120 24H88l-4-3-4 3h-5l-3 3-5-22-5 27-3-8h-6l-4-4-4 4H30" />
      </svg>
      <h3>{title}</h3>
      <dl className="band-figures">{children}</dl>
      {foot}
    </section>
  );
}

function Figure({
  tone,
  value,
  label,
  spark = false,
  wide = false,
}: {
  tone: string;
  value: string;
  label: string;
  spark?: boolean;
  wide?: boolean;
}) {
  return (
    <div
      style={{ '--f': `var(--color-${tone})` } as CSSProperties}
      className={wide ? 'col-span-2' : ''}
    >
      <dt>{label}</dt>
      <dd className="tnum">
        {spark && <SparkIcon size={20} />}
        {value}
      </dd>
    </div>
  );
}

function Strip({ state }: { state: TeamState }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const cards = state.shop.cards;

  const onScroll = () => {
    const el = box.current;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    const moved = Math.abs(el.scrollLeft);
    const ended = moved >= el.scrollWidth - el.clientWidth - 4;
    setAt(ended ? cards.length - 1 : Math.round(moved / (card.offsetWidth + 12)));
  };

  return (
    <div className="band-foot">
      <div ref={box} onScroll={onScroll} className="band-strip no-scrollbar">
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
      <div className="band-dots">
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
