import { useState, type CSSProperties, type ReactNode } from 'react';
import { CARD_LOOK } from '../../lib/cards';
import type { CardId } from '../../lib/types';
import { CardArt, CardTrace } from '../../components/art';
import { Lane } from '../../components/game';
import { CheckIcon, CrownIcon, FlatlineIcon, SparkIcon } from '../../components/icons';
import { playersWord } from '../../components/lives';
import { dangerLevel, formatTime, levelVar } from '../../components/ui';
import { DEMO, QUESTIONS, arabic } from './demo';
import { useInView, usePageVisible, useReel } from './hooks';

const CREW = ['الظلّ', 'البرق', 'النسر', 'الموج'];
const PLUS = `+${arabic(DEMO.bonusMs / 1000)}`;
const MINUS = `−${arabic(DEMO.penaltyMs / 1000)}`;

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
            className={`opt opt-mid demo-opt ${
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
  { name: CREW[2], from: 16500, plus: 900, place: 2, points: 2 },
  { name: CREW[3], from: 9600, plus: 0, place: 3, points: 0 },
  { name: CREW[0], from: 26000, plus: 1700, place: 0, points: 4 },
  { name: CREW[1], from: 19000, plus: 2900, place: 1, points: 3 },
];
const RACE_SPEED = 2.6;
const STOP_AT = 9600 / RACE_SPEED;
const RANK_AT = STOP_AT + 1100;

function StopStage({ t }: { t: number }) {
  const played = Math.min(t, STOP_AT);
  const over = t >= STOP_AT;
  const ranked = t >= RANK_AT;
  return (
    <div className={`act-race ${over ? 'is-over' : ''} ${ranked ? 'is-ranked' : ''}`}>
      {RACE.map((one, i) => {
        const up = one.plus > 0 && t >= one.plus;
        const ms = Math.max(0, one.from - played * RACE_SPEED + (up ? DEMO.bonusMs : 0));
        const flat = over && one.points === 0;
        return (
          <div
            key={one.name}
            className={`act-lane ${flat ? 'is-flat' : ''} ${ranked && one.place === 0 ? 'is-first' : ''}`}
            style={{ '--move': ranked ? one.place - i : 0 } as CSSProperties}
          >
            <span className="act-who">{one.name}</span>
            <div className="act-trace">
              <Lane timeMs={ms} flatlined={flat} size="md" className="h-12 w-full lg:h-14" />
              {up && t < one.plus + DEMO.joltMs && (
                <span className="demo-jolt is-up tnum">{PLUS}</span>
              )}
            </div>
            <span className="act-time tnum">
              {ranked ? (
                <b className="act-points">
                  {one.place === 0 && <CrownIcon size={22} />}
                  {arabic(one.points)}
                </b>
              ) : flat ? (
                <FlatlineIcon size={26} className="thump" />
              ) : (
                formatTime(ms)
              )}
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
const RIGHT_AT = [500, 1200, 1900];
const PAID_AT = 2500;
const BUY_AT = 3700;
const HIT_AT = 4700;

function SparksStage({ t }: { t: number }) {
  const paid = t >= PAID_AT;
  const bought = t >= BUY_AT;
  const hit = t >= HIT_AT;
  const wallet = bought ? 3 : paid ? 8 : 6;
  return (
    <div className="act-shop">
      <div className="act-earn">
        <span className="act-streak">
          {RIGHT_AT.map((at) => (
            <span key={at} className={t >= at ? 'is-on' : ''}>
              <CheckIcon size={20} strokeWidth={3.2} />
            </span>
          ))}
        </span>
        <span className="act-wallet tnum">
          <SparkIcon size={24} />
          <b key={wallet} className="thump">
            {arabic(wallet)}
          </b>
        </span>
        {paid && !bought && (
          <span className="act-fly tnum">
            <SparkIcon size={18} />+{arabic(2)}
          </span>
        )}
      </div>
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
            <CardTrace id={id} />
            <span className="lab-card-price tnum">
              <SparkIcon size={13} />
              {arabic(price)}
            </span>
          </span>
        ))}
      </div>
      <div className={`act-lane ${hit ? 'frosted' : ''}`}>
        <span className="act-who">{CREW[1]}</span>
        <div className="act-trace">
          <Lane timeMs={24000 - t} size="md" className="h-12 w-full lg:h-14" />
        </div>
        <span className="act-time tnum">{formatTime(24000 - t)}</span>
      </div>
    </div>
  );
}

const TRACE = {
  alive:
    'M240 24H196l-4-3-4 3h-5l-3 3-5-22-5 27-3-8h-6l-4-4-4 4H92l-4-3-4 3h-5l-3 3-5-22-5 27-3-8h-6l-4-4-4 4H0',
  stop: 'M240 24H210l-4-3-4 3h-5l-3 3-5-22-5 27-3-8h-6l-4-4-4 4h-14l-3-2-3 2h-3l-2 2-3-9-3 11-2-4H0',
  spark: 'M240 24H206l-3-9-4 13-2-4H182l-3-9-4 13-2-4H158l-3-9-4 13-2-4H118l-5-22-6 38-4-16H0',
};

const STEPS: {
  title: string;
  trace: string;
  rules: { value: string; label: string; tone?: 'up' | 'down' | 'spark' }[];
  long: number;
  still: number;
  act: (t: number) => ReactNode;
}[] = [
  {
    title: 'وقتك ينقص، وإجابتك تنقذه',
    trace: TRACE.alive,
    rules: [
      { value: PLUS, label: 'ثوانٍ للصحيحة', tone: 'up' },
      { value: MINUS, label: 'ثوانٍ للخاطئة', tone: 'down' },
    ],
    long: 6400,
    still: 1800,
    act: (t) => <AnswerStage t={t} />,
  },
  {
    title: 'يتوقف نبضٌ، فتظهر النتائج',
    trace: TRACE.stop,
    rules: [
      { value: `+${arabic(1)}`, label: 'نقطة لكل صحيحة' },
      { value: `+${arabic(5)}`, label: 'نقاط لأطول نبض' },
    ],
    long: 8600,
    still: 7000,
    act: (t) => <StopStage t={t} />,
  },
  {
    title: 'شراراتك تشتري بطاقاتك',
    trace: TRACE.spark,
    rules: [
      { value: `+${arabic(3)}`, label: 'شرارات كل جولة', tone: 'spark' },
      { value: `+${arabic(2)}`, label: 'لكل ٣ صحيحة متتالية', tone: 'spark' },
    ],
    long: 7600,
    still: 3000,
    act: (t) => <SparksStage t={t} />,
  },
];

function Step({
  step,
  n,
  title,
  ruled,
}: {
  step: (typeof STEPS)[number];
  n: number;
  title: string;
  ruled: boolean;
}) {
  const [box, inView] = useInView<HTMLLIElement>();
  const visible = usePageVisible();
  const [frames] = useState(() => [{ long: step.long, still: step.still }]);
  const { at, t } = useReel(inView && visible, frames);
  return (
    <li ref={box} className="step">
      <div className="step-head">
        <b className="step-n tnum">{arabic(n)}</b>
        <h3>{title}</h3>
        <svg
          viewBox="0 0 240 44"
          preserveAspectRatio="none"
          className="step-trace"
          aria-hidden="true"
        >
          <path d={step.trace} />
          <path
            d={step.trace}
            className="is-drawn"
            style={{ clipPath: `inset(-20% 0 -20% ${100 - (t / step.long) * 100}%)` }}
          />
        </svg>
      </div>
      <div key={at} className="step-screen" aria-hidden="true">
        {step.act(t)}
      </div>
      {ruled && (
        <dl className="step-rules">
          {step.rules.map((rule) => (
            <div key={rule.label}>
              <dt>{rule.label}</dt>
              <dd className={`tnum is-${rule.tone ?? 'point'}`}>
                {rule.tone === 'spark' && <SparkIcon size={18} />}
                {rule.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

export function Stages({ strip = false, lives = 1 }: { strip?: boolean; lives?: number }) {
  return (
    <ol className={`steps ${strip ? 'is-strip no-scrollbar' : ''}`}>
      {STEPS.map((step, i) => (
        <Step
          key={step.title}
          step={step}
          n={i + 1}
          title={
            i === 1 && lives > 1 ? `يتوقف نبض ${playersWord(lives)}، فتظهر النتائج` : step.title
          }
          ruled={strip}
        />
      ))}
    </ol>
  );
}
