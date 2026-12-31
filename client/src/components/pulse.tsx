import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowIcon } from './icons';
import { barPercent, beatSeconds, dangerLevel, prefersReducedMotion } from './ui';

export interface PulseHandle {
  kick: (power?: number) => void;
}

type Beat = { x: number; power: number; told: boolean };

const gauss = (u: number, s: number) => Math.exp(-(u * u) / (2 * s * s));
const spike = (u: number, w: number) => Math.max(0, 1 - Math.abs(u) / w);
const wave = (u: number) =>
  0.17 * gauss(u - 27, 4.6) -
  0.12 * spike(u - 5.5, 3.4) +
  spike(u, 4) -
  0.26 * spike(u + 6, 3.6) +
  0.24 * gauss(u + 27, 6.2);

export function PulseLine({
  ref,
  timeMs,
  stopped,
  every = 1.7,
  speed = 210,
  amp = 0.8,
  pen = 3,
  base = 0.62,
  marker,
  className = '',
}: {
  ref?: Ref<PulseHandle>;
  timeMs?: number;
  stopped?: boolean;
  every?: number;
  speed?: number;
  amp?: number;
  pen?: number;
  base?: number;
  marker?: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const beats = useRef<Beat[]>([]);
  const width = useRef(0);
  const live = useRef({ timeMs, stopped, every });
  const paint = useRef<() => void>(() => {});

  useEffect(() => {
    live.current = { timeMs, stopped, every };
    paint.current();
  }, [timeMs, stopped, every]);

  useImperativeHandle(ref, () => ({
    kick: (power = 1.25) => {
      const box = canvas.current?.getBoundingClientRect();
      const target = marker?.current?.getBoundingClientRect();
      const x = box && target ? target.right - box.left + 30 : width.current * 0.96;
      beats.current.push({ x, power, told: false });
    },
  }));

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const read = () => {
      const css = getComputedStyle(document.documentElement);
      const tone = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
      return {
        signal: tone('signal'),
        safe: tone('safe'),
        warn: tone('warn'),
        danger: tone('danger'),
        dead: tone('danger'),
        rest: tone('line-2'),
      };
    };
    let theme = document.documentElement.dataset.theme;
    let colors = read();

    const quiet = prefersReducedMotion();
    let W = 0;
    let H = 0;
    let frame = 0;
    let last = 0;
    let wait = 0;
    let drawn = quiet ? 1 : 0;
    const pace = () => Math.max(0.55, Math.min(1, W / 1100));

    const draw = () => {
      if (document.documentElement.dataset.theme !== theme) {
        theme = document.documentElement.dataset.theme;
        colors = read();
      }
      const { timeMs: ms, stopped: dead } = live.current;
      const y0 = H * base;
      const high = Math.min(H * amp, y0 - pen);
      const k = Math.max(0.6, high / 62);
      const edge = ms === undefined ? 0 : W * (1 - barPercent(ms) / 100);
      const from = Math.max(edge, W * (1 - drawn));
      const color = ms === undefined ? colors.signal : colors[dead ? 'dead' : dangerLevel(ms)];

      ctx.clearRect(0, 0, W, H);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (ms !== undefined) {
        ctx.strokeStyle = dead ? colors.danger : colors.rest;
        ctx.lineWidth = dead ? pen : Math.max(1.5, pen * 0.6);
        ctx.beginPath();
        ctx.moveTo(W * (1 - drawn), y0);
        ctx.lineTo(dead ? W : edge, y0);
        ctx.stroke();
        if (dead) return;
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = pen;
      ctx.beginPath();
      ctx.moveTo(W + 4, y0);
      for (let x = W; x >= from; x -= 1.5) {
        let y = 0;
        for (const b of beats.current) {
          const u = (x - b.x) / k;
          if (u > -52 && u < 52) y += wave(u) * b.power;
        }
        ctx.lineTo(x, y0 - Math.min(y * high, y0 - pen));
      }
      ctx.stroke();
      if (ms !== undefined || drawn < 1) {
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.fillStyle = color;
        ctx.fillRect(from - 1, y0 - high * 0.42, 3, high * 0.84);
        ctx.restore();
      }
    };
    paint.current = () => {
      if (quiet) draw();
    };

    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = el.clientWidth;
      H = el.clientHeight;
      width.current = W;
      el.width = W * dpr;
      el.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!beats.current.length) {
        const { timeMs: ms, every: calm } = live.current;
        const gap = speed * pace() * (ms === undefined ? calm : beatSeconds(ms) * 0.72);
        for (let x = W * 0.92; x > 0; x -= gap) {
          beats.current.push({ x, power: 1, told: true });
        }
      }
      draw();
    };

    const thump = (power: number) =>
      marker?.current?.animate(
        [
          { transform: 'scale(1)' },
          { transform: `scale(${1 + 0.05 * power})`, offset: 0.16 },
          { transform: 'scale(1.004)', offset: 0.36 },
          { transform: `scale(${1 + 0.024 * power})`, offset: 0.52 },
          { transform: 'scale(1)' },
        ],
        { duration: 620, easing: 'ease-out' },
      );

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      const { timeMs: ms, stopped: dead, every: calm } = live.current;
      if (drawn < 1) drawn = Math.min(1, drawn + dt / 0.9);

      const gap = ms === undefined ? calm : beatSeconds(ms) * 0.72;
      wait += dt;
      if (wait >= gap && !dead) {
        wait = 0;
        beats.current.push({ x: W + 60, power: 1, told: false });
      }

      const box = marker?.current ? el.getBoundingClientRect() : null;
      const target = marker?.current?.getBoundingClientRect();
      const mid = box && target ? target.left + target.width / 2 - box.left : -1;
      for (const b of beats.current) {
        b.x -= speed * pace() * dt;
        if (!b.told && mid > 0 && b.x <= mid) {
          b.told = true;
          thump(b.power);
        }
      }
      beats.current = beats.current.filter((b) => b.x > -80);
      draw();
      frame = requestAnimationFrame(step);
    };

    const size = new ResizeObserver(fit);
    size.observe(el);
    fit();
    const eye = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = 0;
      if (entry.isIntersecting && !quiet) frame = requestAnimationFrame(step);
    });
    eye.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      eye.disconnect();
    };
  }, [amp, base, marker, pen, speed]);

  return <canvas ref={canvas} className={`block w-full ${className}`} aria-hidden="true" />;
}

const SHUT_MS = 380;
const OPEN_MS = 440;
const READY_MS = 2000;

type Cut = (swap: () => void, ready?: Promise<unknown>) => boolean;

const CutContext = createContext<Cut>((swap) => {
  swap();
  return true;
});
const PrepareContext = createContext<(to: string) => Promise<unknown>>(() => Promise.resolve());

export const useCut = () => useContext(CutContext);

export function useGo() {
  const cut = useCut();
  const prepare = useContext(PrepareContext);
  const navigate = useNavigate();
  return useCallback(
    (to: string) => {
      const from = window.location.href;
      cut(() => {
        if (window.location.href === from) void navigate(to);
      }, prepare(to));
    },
    [cut, navigate, prepare],
  );
}

export function PulseTransition({
  prepare,
  children,
}: {
  prepare: (to: string) => Promise<unknown>;
  children: ReactNode;
}) {
  const [phase, setPhase] = useState<'idle' | 'shut' | 'open'>('idle');
  const busy = useRef(false);

  const cut = useCallback<Cut>((swap, ready) => {
    if (busy.current) return false;
    if (prefersReducedMotion()) {
      swap();
      return true;
    }
    busy.current = true;
    setPhase('shut');
    const shut = new Promise((done) => window.setTimeout(done, SHUT_MS));
    const late = new Promise((done) => window.setTimeout(done, READY_MS));
    void Promise.allSettled([shut, Promise.race([ready, late])]).then(() => {
      swap();
      setPhase('open');
      window.setTimeout(() => {
        busy.current = false;
        setPhase('idle');
      }, OPEN_MS);
    });
    return true;
  }, []);

  return (
    <PrepareContext.Provider value={prepare}>
      <CutContext.Provider value={cut}>
        {children}
        {phase !== 'idle' && (
          <div
            className={`beat-cut is-${phase}`}
            style={{ '--shut': `${SHUT_MS}ms`, '--open': `${OPEN_MS}ms` } as CSSProperties}
            aria-hidden="true"
          >
            <span className="beat-cut-half is-top" />
            <span className="beat-cut-half is-bottom" />
            <span className="beat-cut-wave" />
          </div>
        )}
      </CutContext.Provider>
    </PrepareContext.Provider>
  );
}

export function PulseLink({
  to,
  onClick,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  const go = useGo();
  return (
    <a
      {...props}
      href={to}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        go(to);
      }}
    />
  );
}

/**
 * طريقُ العودة إلى الصفحة الرئيسية تحت زرّ الدخول أو الإنشاء: من فتح
 * البابَ الخطأ يرجع بضغطة، لا بزرّ الرجوع في المتصفّح يخمّن أين يقع.
 */
export function HomeLink() {
  return (
    <PulseLink
      to="/"
      className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-chip py-3 text-[14px] font-bold text-muted transition hover:bg-surface-2 hover:text-ink"
    >
      <ArrowIcon size={16} className="-scale-x-100" />
      الصفحة الرئيسية
    </PulseLink>
  );
}

export function PulseTabs<T extends string>({
  value,
  tabs,
  onPick,
  label,
  className = '',
}: {
  value: T;
  tabs: { id: T; label: string; icon?: ReactNode; count?: number }[];
  onPick: (id: T) => void;
  label: string;
  className?: string;
}) {
  const at = tabs.findIndex((tab) => tab.id === value);
  const box = useRef<HTMLDivElement>(null);

  const step = (by: number) => {
    const next = (at + by + tabs.length) % tabs.length;
    onPick(tabs[next].id);
    box.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div
      ref={box}
      role="tablist"
      aria-label={label}
      className={`beat-tabs ${className}`}
      style={{ '--n': tabs.length, '--at': at } as CSSProperties}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') step(1);
        if (event.key === 'ArrowRight') step(-1);
      }}
    >
      <span className="beat-tabs-blip" aria-hidden="true">
        <svg key={value} viewBox="0 0 120 24" preserveAspectRatio="none">
          <path d="M120 18H78c-2 0-3-3-5-3s-3 3-5 3h-3l-2 2-4-18-4 21-2-5h-3c-3 0-4-4-6-4s-3 4-6 4H0" />
        </svg>
      </span>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === value}
          tabIndex={tab.id === value ? 0 : -1}
          onClick={() => onPick(tab.id)}
          className="tap beat-tab"
        >
          {tab.icon}
          <span>{tab.label}</span>
          {tab.count !== undefined && <b className="tnum">{tab.count}</b>}
        </button>
      ))}
    </div>
  );
}
