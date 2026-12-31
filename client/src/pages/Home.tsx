import { useEffect, useRef, useState } from 'react';
import { Credit, useTheme } from '../components/ui';
import { ScreenIcon, SlidersIcon } from '../components/icons';
import { PulseLine, PulseLink, useGo, type PulseHandle } from '../components/pulse';
import { Stages } from './home/Stages';
import { CardLab } from './home/CardLab';
import { Practice } from './home/Practice';
import { tap } from './home/hooks';

const CODE_LENGTH = 4;
const GO_DELAY_MS = 260;

function CodeCells({ onBeat }: { onBeat?: (power: number) => void }) {
  const go = useGo();
  const [code, setCode] = useState('');
  const ready = code.length === CODE_LENGTH;

  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(() => go(`/play?code=${code}`), GO_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [ready, code, go]);

  const type = (raw: string) => {
    const next = raw
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, CODE_LENGTH);
    if (next.length > code.length) {
      onBeat?.(next.length === CODE_LENGTH ? 1.45 : 1.15);
      tap();
    }
    setCode(next);
  };

  return (
    <span className="join-cells" dir="ltr">
      {Array.from({ length: CODE_LENGTH }, (_, i) => (
        <span
          key={i}
          className={`join-cell tnum ${code[i] ? 'is-on' : ''} ${i === code.length ? 'is-next' : ''}`}
          aria-hidden="true"
        >
          {code[i] ?? ''}
        </span>
      ))}
      <input
        value={code}
        onChange={(event) => type(event.target.value)}
        aria-label="رمز الغرفة"
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="join-input"
      />
    </span>
  );
}

function Doors({ onBeat }: { onBeat?: (power: number) => void }) {
  return (
    <div className="doors">
      <label className="door">
        <span className="door-label">معي رمز الغرفة</span>
        <CodeCells onBeat={onBeat} />
      </label>
      <span className="door-or">
        <span>أو</span>
      </span>
      <div className="door">
        <span className="door-label">أنظّم مسابقة</span>
        <PulseLink to="/admin" className="tap door-make" onClick={tap}>
          <SlidersIcon size={22} />
          أنشئ غرفة
        </PulseLink>
      </div>
    </div>
  );
}

export default function Home() {
  useTheme('dark');
  const line = useRef<PulseHandle>(null);
  const name = useRef<HTMLHeadingElement>(null);

  return (
    <main className="home">
      <section className="hero">
        <div className="hero-monitor" onPointerDown={() => line.current?.kick(1.3)}>
          <PulseLine
            ref={line}
            marker={name}
            every={1.7}
            base={0.68}
            amp={0.74}
            pen={4}
            className="hero-line"
          />
          <h1 ref={name} className="hero-name">
            <span className="word-txt">نبضة</span>
          </h1>
        </div>
        <p className="hero-title">
          ثلاثون ثانية… <span className="whitespace-nowrap">والنبض بين يديك</span>
        </p>
        <Doors onBeat={(power) => line.current?.kick(power)} />
      </section>

      <section id="stages" className="home-part">
        <h2>مراحل اللعبة</h2>
        <Stages />
      </section>

      <section id="cards" className="home-part">
        <h2>البطاقات</h2>
        <CardLab />
      </section>

      <section id="try" className="home-part">
        <h2>جرّب جولة</h2>
        <Practice startKey={0} />
      </section>

      <section className="home-part is-last">
        <Doors />
        <div className="home-foot">
          <PulseLink to="/display" className="tap home-screen">
            <ScreenIcon size={18} />
            شاشة العرض
          </PulseLink>
          <Credit className="justify-center" />
        </div>
      </section>
    </main>
  );
}
