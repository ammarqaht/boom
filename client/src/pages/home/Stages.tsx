import type { CSSProperties, ReactNode } from 'react';
import { CARD_LOOK } from '../../lib/cards';
import type { CardId } from '../../lib/types';
import { CardArt } from '../../components/art';
import { Lane } from '../../components/game';
import { CrownIcon, FlatlineIcon, SparkIcon, UsersIcon } from '../../components/icons';
import { dangerLevel, formatTime, levelVar } from '../../components/ui';
import { DEMO, QUESTIONS, arabic } from './demo';
import { tap, useInView, usePageVisible, useReel, wrap } from './hooks';

const CODE = 'A7K2';
const CREW = ['الظلّ', 'البرق', 'النسر', 'الموج', 'القنّاص', 'الصاعقة', 'الشهاب'];
const PLUS = `+${arabic(DEMO.bonusMs / 1000)}`;
const MINUS = `−${arabic(DEMO.penaltyMs / 1000)}`;

function JoinStage({ t }: { t: number }) {
  const crew = CREW.filter((_, i) => t >= 1200 + i * 330);
  return (
    <div className="act-join">
      <span className="act-code tnum" dir="ltr">
        {[...CODE].map((letter, i) => (
          <span key={letter} className={t >= 200 + i * 200 ? 'is-on' : ''}>
            {letter}
          </span>
        ))}
      </span>
      <span className="act-count tnum">
        <UsersIcon size={22} />
        <b key={crew.length} className="thump">
          {arabic(crew.length)}
        </b>
      </span>
      <span className="act-crew">
        {crew.map((name) => (
          <span key={name} className="act-name">
            {name}
          </span>
        ))}
      </span>
    </div>
  );
}

const ASKED = [
  { ...QUESTIONS[0], order: [2, 0, 3, 1], pick: 0, at: 1500 },
  { ...QUESTIONS[1], order: [1, 3, 0, 2], pick: 1, at: 4400 },
];
const NEXT_AT = 2900;

function AnswerStage({ t }: { t: number }) {
  const turn = t < NEXT_AT ? 0 : 1;
  const { q, options, order, pick, at } = ASKED[turn];
  const done = t >= at;
  const right = pick === 0;
  const ms =
    19000 - t + (t >= ASKED[0].at ? DEMO.bonusMs : 0) - (t >= ASKED[1].at ? DEMO.penaltyMs : 0);

  return (
    <div className="act-answer">
      <div className="relative">
        <Lane timeMs={ms} running={false} size="md" className="h-14 w-full" />
        {done && (
          <span key={turn} className={`demo-jolt tnum ${right ? 'is-up' : 'is-down'}`}>
            {right ? PLUS : MINUS}
          </span>
        )}
      </div>
      <div
        className="act-clock ink-state tnum"
        style={{ '--state': levelVar[dangerLevel(ms)] } as CSSProperties}
      >
        {formatTime(ms)}
      </div>
      <div key={turn} className="act-ask">
        <b className="act-q">{q}</b>
        {order.map((o, i) => (
          <span
            key={o}
            style={{ '--opt': `var(--color-opt-${i + 1})` } as CSSProperties}
            className={`opt demo-opt ${
              !done ? '' : o === 0 ? 'opt-right' : o === pick ? 'opt-wrong' : 'opt-mute'
            }`}
          >
            {options[o]}
            {o === pick && t >= at - 450 && t < at + 500 && <i className="act-touch" />}
          </span>
        ))}
      </div>
    </div>
  );
}

const RACE = [
  { name: CREW[0], from: 26000, plus: 1700 },
  { name: CREW[1], from: 19000, plus: 3100 },
  { name: CREW[2], from: 16500, plus: 900 },
  { name: CREW[3], from: 9600, plus: 0 },
];
const RACE_SPEED = 2.6;

function SurviveStage({ t }: { t: number }) {
  return (
    <div className="act-race">
      {RACE.map((one) => {
        const up = one.plus > 0 && t >= one.plus;
        const ms = Math.max(0, one.from - t * RACE_SPEED + (up ? DEMO.bonusMs : 0));
        const flat = ms === 0;
        return (
          <div key={one.name} className={`act-lane ${flat ? 'is-flat' : ''}`}>
            <span className="act-who">{one.name}</span>
            <div className="relative min-w-0 flex-1">
              <Lane timeMs={ms} flatlined={flat} size="md" className="h-14 w-full" />
              {up && t < one.plus + DEMO.joltMs && (
                <span className="demo-jolt is-up tnum">{PLUS}</span>
              )}
            </div>
            <span className="act-time tnum">
              {flat ? <FlatlineIcon size={26} className="thump" /> : formatTime(ms)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const HAND: { id: CardId; price: number }[] = [
  { id: 'time', price: 4 },
  { id: 'freeze', price: 5 },
  { id: 'double', price: 7 },
];
const BUY_AT = 1500;
const HIT_AT = 2700;

function CardsStage({ t }: { t: number }) {
  const bought = t >= BUY_AT;
  const hit = t >= HIT_AT;
  const wallet = bought ? 4 : 9;
  return (
    <div className="act-shop">
      <span className="act-wallet tnum">
        <SparkIcon size={22} />
        <b key={wallet} className="thump">
          {arabic(wallet)}
        </b>
      </span>
      <div className="act-hand">
        {HAND.map(({ id, price }, i) => (
          <span
            key={id}
            data-card={id}
            style={{ '--c': CARD_LOOK[id].color, '--i': i - 1 } as CSSProperties}
            className={`act-card card-face ${
              id !== 'freeze'
                ? bought
                  ? 'is-out'
                  : ''
                : hit
                  ? 'is-thrown'
                  : bought
                    ? 'is-lit'
                    : ''
            }`}
          >
            <CardArt id={id} live={id === 'freeze' && bought} />
            <span className="lab-card-price tnum">
              <SparkIcon size={13} />
              {arabic(price)}
            </span>
          </span>
        ))}
      </div>
      <div className={`act-lane ${hit ? 'frosted' : ''}`}>
        <span className="act-who">{CREW[1]}</span>
        <Lane timeMs={21000 - t} size="md" className="h-14 min-w-0 flex-1" />
        <span className="act-time tnum">{formatTime(21000 - t)}</span>
      </div>
    </div>
  );
}

const PODIUM = [
  { place: 2, name: CREW[1], real: 'سالم', points: 18, at: 900 },
  { place: 1, name: CREW[0], real: 'محمد', points: 24, at: 1600 },
  { place: 3, name: CREW[2], real: 'خالد', points: 15, at: 300 },
];
const REVEAL_AT = 3200;

function CrownStage({ t }: { t: number }) {
  const shown = t >= REVEAL_AT;
  return (
    <div className="act-podium">
      {PODIUM.map((one) => (
        <div key={one.place} className={`act-step is-${one.place} ${t >= one.at ? 'is-up' : ''}`}>
          {one.place === 1 && <CrownIcon size={34} className="act-crown" />}
          <b key={shown ? one.real : one.name} className={shown ? 'act-real' : ''}>
            {shown ? one.real : one.name}
          </b>
          <span className="act-block tnum">{arabic(one.points)}</span>
        </div>
      ))}
    </div>
  );
}

const STAGES: {
  verb: string;
  title: string;
  long: number;
  still: number;
  act: (t: number) => ReactNode;
}[] = [
  {
    verb: 'ادخل',
    title: 'رمزٌ واحد يجمع القاعة',
    long: 5000,
    still: 4500,
    act: (t) => <JoinStage t={t} />,
  },
  {
    verb: 'جاوب',
    title: 'الإجابة الصحيحة تزيد نبضك',
    long: 6400,
    still: 1800,
    act: (t) => <AnswerStage t={t} />,
  },
  {
    verb: 'اصمد',
    title: 'لا تدع نبضك يتوقف',
    long: 6000,
    still: 4600,
    act: (t) => <SurviveStage t={t} />,
  },
  {
    verb: 'باغِت',
    title: 'بطاقةٌ تقلب الجولة',
    long: 5600,
    still: 2000,
    act: (t) => <CardsStage t={t} />,
  },
  {
    verb: 'تصدّر',
    title: 'المنصّة، ثم تُكشف الأسماء',
    long: 6200,
    still: 5000,
    act: (t) => <CrownStage t={t} />,
  },
];

export function Stages() {
  const [box, inView] = useInView<HTMLDivElement>();
  const visible = usePageVisible();
  const { at, t, pick } = useReel(inView && visible, STAGES);
  const now = wrap(at, STAGES.length);
  const stage = STAGES[now];

  return (
    <div ref={box} className="stages">
      <div className="stages-list" role="group" aria-label="مراحل اللعبة">
        {STAGES.map((one, i) => (
          <button
            key={one.verb}
            type="button"
            aria-pressed={i === now}
            className="tap stages-item"
            onClick={() => {
              tap();
              pick(i);
            }}
          >
            <b>{one.verb}</b>
            <span className="stages-beat" aria-hidden="true">
              <svg viewBox="0 0 120 24" preserveAspectRatio="none">
                <path d={BEAT} />
              </svg>
              {i === now && (
                <svg
                  viewBox="0 0 120 24"
                  preserveAspectRatio="none"
                  className="is-drawn"
                  style={{ clipPath: `inset(-20% 0 -20% ${100 - (t / one.long) * 100}%)` }}
                >
                  <path d={BEAT} />
                </svg>
              )}
            </span>
          </button>
        ))}
      </div>
      <div className="stages-screen">
        <h3 key={at} className="stages-title rise-in">
          {stage.title}
        </h3>
        <div key={`act${at}`} className="stages-act" aria-hidden="true">
          {stage.act(t)}
        </div>
      </div>
    </div>
  );
}

const BEAT = 'M120 18H78c-2 0-3-3-5-3s-3 3-5 3h-3l-2 2-4-18-4 21-2-5h-3c-3 0-4-4-6-4s-3 4-6 4H0';
