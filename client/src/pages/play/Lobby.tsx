import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PublicTeam, TeamState } from '../../lib/types';
import { CARD_GROUPS, CARD_LOOK } from '../../lib/cards';
import { arabic } from '../home/demo';
import { BeatTitle } from '../../components/game';
import {
  CardsIcon,
  CheckIcon,
  FlatlineIcon,
  HeartIcon,
  SparkIcon,
  TrophyIcon,
  UsersIcon,
} from '../../components/icons';
import { LivesBar, livesFor, playersWord } from '../../components/lives';
import { PulseMark } from '../../components/ui';

const ORDER = CARD_GROUPS.flatMap((group) => group.cards);

export function Lobby({
  state,
  teams,
  title,
}: {
  state: TeamState;
  teams: PublicTeam[];
  title: string;
}) {
  const cards = [...state.shop.cards].sort(
    (a, b) => b.price - a.price || ORDER.indexOf(a.id) - ORDER.indexOf(b.id),
  );
  const others = teams.filter((team) => team.id !== state.id).reverse();

  return (
    <div className="lobby">
      <header className="lobby-head">
        <i className="blink size-2 rounded-full bg-signal" aria-hidden="true" />
        <h2>{title}</h2>
        <span className="lobby-count tnum" aria-label={`في القاعة ${teams.length}`}>
          <UsersIcon size={18} />
          <b key={teams.length} className="thump">
            {arabic(teams.length)}
          </b>
        </span>
      </header>

      <BeatTitle className="text-[13px]">توجيهات اللعبة</BeatTitle>

      <Guide tone="signal" icon={<TrophyIcon size={20} />} title="نقاط الفوز">
        <Rule icon={<CheckIcon size={15} strokeWidth={3} />} text="كل إجابة صحيحة">
          +١
        </Rule>
        <Rule icon={<HeartIcon size={15} />} text="اصمد أطول من غيرك">
          حتى +٥
        </Rule>
        <Rule icon={<FlatlineIcon size={15} />} text="إن توقف نبضك" dim>
          صفر
        </Rule>
      </Guide>

      <Guide tone="gold" icon={<SparkIcon size={20} />} title="الشرارات">
        <Rule icon={<PulseMark size={15} />} text="كل جولة تلعبها">
          <SparkIcon size={13} />٣
        </Rule>
        <Rule
          icon={
            <span className="flex gap-0.5" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <i key={i} className="size-1.5 rounded-full bg-[var(--g)]" />
              ))}
            </span>
          }
          text="٣ إجابات صحيحة متتالية"
        >
          <SparkIcon size={13} />٢
        </Rule>
      </Guide>

      <Guide tone="safe" icon={<CardsIcon size={20} />} title="البطاقات">
        <Strip count={cards.length}>
          {cards.map((card) => {
            const { Icon, color, effect } = CARD_LOOK[card.id];
            return (
              <div
                key={card.id}
                data-strip-card
                data-card={card.id}
                className="card-face guide-face"
                style={{ '--c': color } as CSSProperties}
              >
                <Icon size={44} strokeWidth={1.8} className="card-icon" />
                <span className="lab-card-price tnum">
                  <SparkIcon size={14} />
                  {arabic(card.price)}
                </span>
                <b>{card.name}</b>
                <p>{effect}</p>
              </div>
            );
          })}
        </Strip>
      </Guide>

      <RoundEnds players={teams.filter((team) => !team.waiting).length} />

      {others.length > 0 && (
        <section className="lobby-names">
          <h3>في القاعة</h3>
          {others.map((team) => (
            <span key={team.id} className="rise-in">
              {team.name}
            </span>
          ))}
        </section>
      )}
    </div>
  );
}

function Guide({
  tone,
  icon,
  title,
  children,
}: {
  tone: 'signal' | 'gold' | 'safe';
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="guide-card" style={{ '--g': `var(--color-${tone})` } as CSSProperties}>
      <div className="guide-head">
        <span>{icon}</span>
        <b>{title}</b>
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
  icon: ReactNode;
  text: string;
  dim?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="guide-rule">
      <span className="guide-mark">{icon}</span>
      <span className="flex-1">{text}</span>
      <b className={`tnum ${dim ? 'is-dim' : ''}`}>{children}</b>
    </div>
  );
}

function RoundEnds({ players }: { players: number }) {
  const lives = livesFor(players);
  return (
    <section
      className="guide-card guide-ends"
      style={{ '--g': 'var(--color-signal)' } as CSSProperties}
    >
      <div className="min-w-0 flex-1">
        <b>متى تنتهي الجولة؟</b>
        <span className="tnum">
          {lives === 1 ? 'إذا توقف نبض أول لاعب' : `إذا توقف نبض ${playersWord(lives)}`}
        </span>
      </div>
      <LivesBar lives={lives} fallen={[]} size="sm" className="shrink-0" />
    </section>
  );
}

function Strip({ count, children }: { count: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const cardsIn = () => box.current?.querySelectorAll<HTMLElement>('[data-strip-card]');

  const onScroll = () => {
    const el = box.current;
    const card = cardsIn()?.[0];
    if (!el || !card) return;
    const moved = Math.abs(el.scrollLeft);
    const ended = moved >= el.scrollWidth - el.clientWidth - 4;
    setAt(ended ? count - 1 : Math.min(count - 1, Math.round(moved / (card.offsetWidth + 10))));
  };

  const go = (i: number) => {
    cardsIn()?.[i]?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    setAt(i);
  };

  return (
    <>
      <div ref={box} onScroll={onScroll} className="guide-strip no-scrollbar">
        {children}
      </div>
      <div className="guide-dots">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => go(i)}
            aria-label={`البطاقة ${arabic(i + 1)}`}
            aria-current={i === at}
          >
            <i />
          </button>
        ))}
      </div>
    </>
  );
}
