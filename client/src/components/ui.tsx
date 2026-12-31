import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  ArrowIcon,
  CheckIcon,
  ChevronIcon,
  MenuIcon,
  MoonIcon,
  SoundOffIcon,
  SoundOnIcon,
  SunIcon,
} from './icons';
import QRCode from 'qrcode';
import { isMuted, setMuted } from '../lib/sound';

/* ════════════ الوقت والحالة ════════════ */

export function formatTime(ms: number) {
  const seconds = Math.max(0, ms) / 1000;
  return seconds >= 100 ? seconds.toFixed(0) : seconds.toFixed(1);
}

/**
 * المجرى يمتلئ عند بداية الجولة ثم ينحسر مع الوقت.
 *
 * والقيمة تتبع startSeconds في السيرفر: لو خالفتها لبدأ المجرى ممتلئاً
 * زمناً لا يتحرّك فيه، أو ناقصاً وهو في أوّله.
 */
export const BAR_FULL_MS = 30000;

export const barPercent = (ms: number) => Math.max(0, Math.min(100, (ms / BAR_FULL_MS) * 100));

export type Level = 'safe' | 'warn' | 'danger' | 'dead';

/*
 * عتبتان بالثواني لا بالنِّسَب: اللاعب يعدّ الثواني ولا يحسب نِسَباً،
 * والمنظّم ينادي «بقيت عشر» لا «بقي الثلث». وثباتهما بالثواني يجعل
 * لونَ الشاشة يعني الشيءَ نفسه مهما اختلف ما بدأ به اللاعب.
 */
export const WARN_MS = 10000;
export const DANGER_MS = 5000;

/** أخضر فوق العشر، كهرماني تحتها، أحمر تحت الخمس */
export function dangerLevel(ms: number): Level {
  if (ms > WARN_MS) return 'safe';
  if (ms > DANGER_MS) return 'warn';
  return 'danger';
}

export const levelVar: Record<Level, string> = {
  safe: 'var(--color-safe)',
  warn: 'var(--color-warn)',
  danger: 'var(--color-danger)',
  dead: 'var(--color-faint)',
};

/**
 * حالة اللاعب كما تُقرأ من طرف واحد: السكون يسبق كل شيء، ثم ما بقي من
 * الوقت. والتجميد ليس منها: هو حالةُ اللاعب لا حالةُ نبضه، فلونه على
 * سطح صفّه لا على مخطّطه — والمخطّط لا يكذب في قراءة الوقت.
 */
export function teamLevel(ms: number, flatlined?: boolean): Level {
  return flatlined ? 'dead' : dangerLevel(ms);
}

/**
 * زمن النبضة الواحدة بالثواني، متّصل لا متدرّج:
 * يقترب من 2.2ث عند بداية الجولة ومن 0.42ث عند الصفر،
 * فيُحسّ التسارع كتصاعد لا كقفزة بين ثلاث درجات.
 */
export function beatSeconds(ms: number) {
  const t = Math.max(0, Math.min(1, ms / BAR_FULL_MS));
  return 0.42 + 1.78 * t;
}

/**
 * متغيّرات الحالة التي ترثها العناصر: لون الحالة وزمن النبضة.
 *
 * الزمن هنا مُقرَّب إلى ربع ثانية عمداً: حركات CSS (إنذار الإطار ونبض
 * العدّاد) تُعاد مواءمتها كلما تغيّرت مدّتها، فلو مرّرنا القيمة المتّصلة
 * لتقطّعت ستين مرة في الثانية. أما المخطّط نفسه فيقرأ القيمة المتّصلة
 * داخل حلقة الإطارات ولا يمرّ من هنا.
 */
export function stateStyle(level: Level, ms: number, extra?: CSSProperties) {
  const beat = Math.max(0.5, Math.round(beatSeconds(ms) * 4) / 4);
  return {
    '--state': levelVar[level],
    '--beat': `${beat}s`,
    ...extra,
  } as CSSProperties;
}

/**
 * هل الشاشة واسعة؟ بعض التخطيطات تختلف بنيةً لا مقاساً — صفٌّ واحد على
 * الحاسب وبطاقةٌ من صفّين على الجوال — ولا يصحّ فيها ازدواج الشجرة:
 * مخطّطٌ مخفيّ بـdisplay:none يبقى يستهلك إطاراته.
 */
export function useWide(query = '(min-width: 640px)') {
  const [wide, setWide] = useState(() => window.matchMedia?.(query).matches ?? true);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const sync = () => setWide(mq.matches);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [query]);
  return wide;
}

/** هل طلب المستخدم تقليل الحركة؟ */
export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/* ════════════ الوضع الغامق والفاتح ════════════ */

const THEME_KEY = 'nabda:theme';

type Theme = 'dark' | 'light';

function readTheme(): Theme {
  return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
}

/**
 * شاشة العرض غامقة دائماً ولوحة المنظّم فاتحة دائماً — لا خيار فيهما.
 * شاشة اللاعب وحدها تتبع اختيار صاحب الجهاز.
 */
export function useTheme(mode: Theme | 'user') {
  const [theme, setTheme] = useState<Theme>(() => (mode === 'user' ? readTheme() : mode));

  useEffect(() => {
    const next = mode === 'user' ? theme : mode;
    document.documentElement.dataset.theme = next;
    const meta = document.querySelector('meta[name="theme-color"]');
    /* يطابق ‎--color-ground‎ في الوضعين — ولو تخلّف ظهر شريطٌ بلونٍ غريب */
    meta?.setAttribute('content', next === 'light' ? '#F6F8F9' : '#0F1821');
  }, [mode, theme]);

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);
    setTheme(next);
  };

  return { theme, toggle };
}

export function ThemeButton({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const label = theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الغامق';
  return (
    <IconButton title={label} onClick={onToggle}>
      {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
    </IconButton>
  );
}

/* ════════════ الذرّات ════════════ */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonProps) {
  const skin = {
    primary: 'bg-action text-on-action hover:brightness-110',
    ghost: 'text-ink shadow-[inset_0_0_0_1px_var(--color-line-2)] hover:bg-surface-2',
    danger:
      'text-danger shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-danger)_45%,transparent)] hover:bg-danger-2',
  }[variant];
  const box = {
    lg: 'min-h-13 px-4 text-lg whitespace-nowrap',
    md: 'px-4 py-2.5',
    sm: 'px-3 py-1.5 text-[13px]',
  }[size];
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-chip font-black transition duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${skin} ${box} ${className}`}
    />
  );
}

/*
 * المقاس بخاصيّةٍ صريحة لا بصنفٍ يُمرّر: size-9 مكتوبٌ في الأساس، وأيّ
 * size-8 يأتي من الخارج يسقط بترتيب المصدر لا بترتيب السلسلة — فكان
 * النداء يطلب ٣٢ ويأخذ ٣٦ صامتاً.
 */
const ICON_SIZE = { 8: 'size-8', 9: 'size-9', 11: 'size-11', bar: 'size-11 sm:size-9' } as const;

export function IconButton({
  children,
  danger,
  size = 9,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  danger?: boolean;
  size?: 8 | 9 | 11 | 'bar';
}) {
  return (
    <button
      {...props}
      className={`flex ${ICON_SIZE[size]} shrink-0 items-center justify-center rounded-chip transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-35 disabled:active:scale-100 ${
        danger
          ? 'text-danger shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-danger)_40%,transparent)] hover:bg-danger-2'
          : 'text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-2)] hover:bg-surface-2'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`tile p-5 ${className}`}>{children}</div>;
}

/*
 * ══════════════ شريط التمرير ══════════════
 *
 * شريطُ المتصفّح يقتطع من عرض الصفحة ويُرسم برماد النظام، ولا يُلوَّن إلا
 * قليلاً ولا يُزاح عن مكانه. وهذا بديلُه: خيطٌ يطفو في حافّة الشاشة اليسرى،
 * لا يدخل في التخطيط، ولا يظهر إلا حين تُمرّر أو تقترب منه، ويُسحَب باليد
 * كما يُسحب شريط النظام.
 *
 * ويُمرَّر له الصندوقُ الذي يجري فيه التمرير، أو لا يُمرَّر شيءٌ فيتولّى
 * الصفحة كلها.
 */
export function Scrollbar({ box }: { box?: RefObject<HTMLElement | null> }) {
  const [bar, setBar] = useState<{ top: number; size: number } | null>(null);
  const [awake, setAwake] = useState(false);
  const [held, setHeld] = useState(false);
  const nap = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const grab = useRef<{ y: number; from: number } | null>(null);

  const node = useCallback(
    () => (box ? box.current : (document.scrollingElement as HTMLElement | null)),
    [box],
  );
  const view = useCallback(
    () => (box?.current ? box.current.clientHeight : window.innerHeight),
    [box],
  );

  /*
   * القياس مرّةً في كل إطار لا مرّةً في كل حدث.
   *
   * حدثُ scroll يقع عشرات المرّات في الثانية، وكان كلٌّ منها يقيس ويضع
   * حالةً — فتُعاد الصورة مرّةً لكل حدث لا مرّةً لكل إطار، ويتقطّع التمرير
   * في لوحةٍ فيها مخطّطاتٌ تتحرّك أصلاً. فتُجمع النداءات في إطارٍ واحد،
   * ولا تُوضع الحالة إلا إن تبدّل الرقم فعلاً بعد التقريب.
   */
  const pending = useRef(0);
  const last = useRef<{ top: number; size: number } | null>(null);

  const measure = useCallback(() => {
    if (pending.current) return;
    pending.current = requestAnimationFrame(() => {
      pending.current = 0;
      const el = node();
      if (!el) {
        last.current = null;
        return setBar(null);
      }
      const seen = view();
      const all = el.scrollHeight;
      if (all <= seen + 2) {
        if (last.current === null) return;
        last.current = null;
        return setBar(null);
      }
      const size = Math.round(Math.max(36, (seen / all) * seen));
      const top = Math.round((el.scrollTop / (all - seen)) * (seen - size));
      if (last.current && last.current.top === top && last.current.size === size) return;
      last.current = { top, size };
      setBar({ top, size });
    });
  }, [node, view]);

  useEffect(() => () => cancelAnimationFrame(pending.current), []);

  /*
   * يستيقظ مع التمرير ثم ينام — فلا يبقى خطٌّ معلّقٌ على شاشةٍ ساكنة.
   * والإيقاظ لا يُعاد وضعه وهو مستيقظ: المؤقّت وحده يُجدَّد.
   */
  const up = useRef(false);
  const wake = useCallback(() => {
    if (!up.current) {
      up.current = true;
      setAwake(true);
    }
    clearTimeout(nap.current);
    nap.current = setTimeout(() => {
      up.current = false;
      setAwake(false);
    }, 1100);
  }, []);

  useEffect(() => {
    const el = node();
    const target: EventTarget = box?.current ?? window;
    const onScroll = () => {
      measure();
      wake();
    };
    target.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure);
    /* المحتوى يطول ويقصر بلا تمرير — والمراقب يرى ذلك */
    const watch = new ResizeObserver(measure);
    if (el) {
      watch.observe(el);
      if (el.firstElementChild) watch.observe(el.firstElementChild);
    }
    measure();
    return () => {
      target.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measure);
      watch.disconnect();
      clearTimeout(nap.current);
    };
  }, [box, node, measure, wake]);

  useEffect(() => {
    if (!held) return;
    const move = (event: PointerEvent) => {
      const el = node();
      const start = grab.current;
      if (!el || !start || !bar) return;
      const seen = view();
      const span = seen - bar.size;
      if (span <= 0) return;
      const ratio = (event.clientY - start.y) / span;
      el.scrollTop = start.from + ratio * (el.scrollHeight - seen);
    };
    const up = () => setHeld(false);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    return () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
    };
  }, [held, bar, node, view]);

  if (!bar) return null;

  return (
    <div
      onPointerEnter={wake}
      className={`${box ? 'absolute' : 'fixed'} top-0 bottom-0 left-0 z-40 w-3`}
      style={{ pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <span
        data-held={held}
        onPointerDown={(event) => {
          const el = node();
          if (!el) return;
          grab.current = { y: event.clientY, from: el.scrollTop };
          setHeld(true);
          wake();
        }}
        className="scroll-thumb"
        style={{
          height: bar.size,
          transform: `translateY(${bar.top}px)`,
          /* لا يختفي تماماً: موضعُك في الصفحة خبرٌ يُحتاج ولو سكنت */
          opacity: awake || held ? 1 : 0.45,
          pointerEvents: 'auto',
        }}
      />
    </div>
  );
}

/*
 * القائمة المنسدلة — مكتوبةٌ بالكامل لا مأخوذةٌ من النظام.
 *
 * قائمةُ النظام تُرسمها المنصّة لا الصفحة: خطُّها خطُّ ويندوز، وحوافّها
 * حوافّه، وحبرُها أسوده — فتقع في وسط الشاشة كرقعةٍ من برنامجٍ آخر.
 * ولا تُصلَح بالـCSS لأن قائمتها المنسدلة خارج المستند أصلاً.
 *
 * والمكتوبة تكلّف ما تكلّفه لوحةُ المفاتيح: الأسهم تتنقّل، وEnter يختار،
 * وEsc يغلق، والضغط خارجها يغلقها. وبغير ذلك تكون زينةً لا أداة.
 */
export type Choice = { value: string; label: string; hint?: string };

export function Select({
  value,
  choices,
  onChange,
  className = '',
  align = 'start',
}: {
  value: string;
  choices: Choice[];
  onChange: (value: string) => void;
  className?: string;
  align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const current = choices.find((c) => c.value === value);

  useEffect(() => {
    if (!open) return;
    setActive(
      Math.max(
        0,
        choices.findIndex((c) => c.value === value),
      ),
    );
    const away = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open, choices, value]);

  const keys = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') return setOpen(false);
    if (!open && (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown')) {
      event.preventDefault();
      return setOpen(true);
    }
    if (!open) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((n) => (n + step + choices.length) % choices.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      onChange(choices[active].value);
      setOpen(false);
    }
  };

  return (
    <div ref={box} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((on) => !on)}
        onKeyDown={keys}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex w-full items-center gap-2 rounded-chip bg-surface px-3 py-2 text-sm font-bold text-ink shadow-[inset_0_0_0_1px_var(--color-line-2)] transition outline-none hover:bg-surface-2 ${
          open ? 'shadow-[inset_0_0_0_1.5px_var(--color-signal)]' : ''
        }`}
      >
        <span className="min-w-0 flex-1 truncate text-right">{current?.label ?? '-'}</span>
        <ChevronIcon
          size={15}
          className={`shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          className={`tile absolute top-[calc(100%+4px)] z-40 max-h-72 min-w-full overflow-y-auto p-1 shadow-xl ${
            align === 'end' ? 'end-0' : 'start-0'
          }`}
        >
          {choices.map((choice, i) => (
            <li key={choice.value}>
              <button
                type="button"
                role="option"
                aria-selected={choice.value === value}
                onMouseEnter={() => setActive(i)}
                onClick={() => {
                  onChange(choice.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-chip px-2.5 py-2 text-right text-sm whitespace-nowrap transition ${
                  choice.value === value ? 'font-black text-signal-ink' : 'font-bold text-ink-2'
                } ${i === active ? 'bg-surface-2' : ''}`}
              >
                <span className="flex-1">{choice.label}</span>
                {choice.hint && <span className="tnum text-xs text-muted">{choice.hint}</span>}
                {choice.value === value && <CheckIcon size={14} className="text-signal" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * حقلٌ بعنوانه.
 *
 * ⚠ و‎group‎ ليس زينة: ‎<label>‎ تُحيل كلَّ ضغطةٍ داخلها إلى أوّل عنصرٍ
 * تفاعليٍّ فيها — ولو وقعت في فراغٍ بين عنصرين. فكان الضغط في الفراغ بين
 * بنكين يُفعّل «تحديد الكل» لأنه أوّلُ زرٍّ في الحقل، فتنقلب البنوك كلُّها
 * ولا يدري المنظّم لماذا. والعلاج أن تكون ‎<label>‎ لحقلٍ ذي عنصرٍ واحد،
 * ومجموعةً لما سواه.
 */
export function Field({
  label,
  group,
  children,
}: {
  label: string;
  /** الحقل مجموعةُ عناصر لا عنصرٌ واحد — فلا يُلفّ بـ‎<label>‎ */
  group?: boolean;
  children: ReactNode;
}) {
  const head = (
    <span className="mb-2 block text-sm font-bold tracking-[0.08em] text-muted">{label}</span>
  );
  if (group) {
    return (
      <div role="group" aria-label={label} className="block">
        {head}
        {children}
      </div>
    );
  }
  return (
    <label className="block">
      {head}
      {children}
    </label>
  );
}

/**
 * مربّعُ تحديدٍ بهوية الموقع — مع لفظه، وكلاهما يُضغط.
 *
 * ولفظُه ثابتٌ لا ينقلب بين «تحديد الكل» و«إلغاء التحديد»: اللفظُ المنقلب
 * يُقرأ أمراً حين يُقرأ خبراً، فيظنّ الناظرُ أن الزرّ عمل وحده. والمربّع
 * يقول الحالَ والنصُّ يقول الفعل.
 */
export function CheckAll({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={checked}
      className="flex shrink-0 items-center gap-2 rounded-chip px-2 py-1 text-xs font-black text-signal transition hover:bg-signal-2"
    >
      <span
        className={`flex size-[16px] shrink-0 items-center justify-center rounded-[3px] transition ${
          checked
            ? 'bg-signal text-on-signal'
            : 'text-transparent shadow-[inset_0_0_0_1.5px_var(--color-line-2)]'
        }`}
        aria-hidden="true"
      >
        <CheckIcon size={10} strokeWidth={4} />
      </span>
      {label}
    </button>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-chip bg-sunk px-4 py-3 text-lg font-bold text-ink shadow-[inset_0_0_0_1px_var(--color-line-2)] outline-none transition placeholder:text-faint focus:shadow-[inset_0_0_0_2px_var(--color-signal)] ${props.className ?? ''}`}
    />
  );
}

/**
 * حقلُ نصٍّ يطاول محتواه.
 *
 * المقبضُ اليدويّ في الزاوية خيارٌ لا يريده أحد: من كتب سؤالاً من ثلاثة
 * أسطر لا يريد أن يسحب الزاوية ليراه، ومن كتب سطراً لا يريد صندوقاً
 * فارغاً تحته. فيُقاس الارتفاع من scrollHeight عند كل تغيّر، ويُمنع
 * السحب. والحدُّ الأعلى يمنع أن تبتلع الصفحةَ لصقةٌ طويلة.
 */
export function AutoTextarea({
  value,
  maxRows = 10,
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string; maxRows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const line = parseFloat(getComputedStyle(el).lineHeight) || 24;
    const pad = el.offsetHeight - el.clientHeight; // الحدود
    el.style.height = `${Math.min(el.scrollHeight, line * maxRows) + pad}px`;
  }, [value, maxRows]);

  return (
    <textarea
      {...props}
      ref={ref}
      value={value}
      rows={1}
      className={`w-full resize-none overflow-y-auto ${className}`}
    />
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p className="rounded-chip bg-danger-2 px-4 py-2.5 text-center font-bold text-danger">
      {children}
    </p>
  );
}

/** شارة بيانات: تسمية خافتة وقيمة سوداء */
export function Chip({
  label,
  value,
  signal,
}: {
  label: string;
  value: ReactNode;
  signal?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-chip px-3.5 py-1.5 font-medium text-muted shadow-[inset_0_0_0_1px_var(--color-line-2)]">
      {label}
      <b className={`tnum font-black ${signal ? 'tracking-[0.14em] text-signal' : 'text-ink'}`}>
        {value}
      </b>
    </span>
  );
}

/* ════════════ الوردمارك ════════════ */

/** المخطّط هو سطر الكتابة، وقمّة R وحدها تنهض فوق الحروف */
const WORD_TRACE = 'M120 34h-22q-5-6-10 0h-6l-2 4l-3.5-30l-3.5 34l-2-8h-7q-6-8-12 0H0';

export function Wordmark({ className = 'text-2xl' }: { className?: string }) {
  return (
    <span className={`word ${className}`}>
      <svg className="word-sig" viewBox="0 0 120 48" preserveAspectRatio="none" aria-hidden="true">
        <path d={WORD_TRACE} />
      </svg>
      <span className="word-txt">نبضة</span>
    </span>
  );
}

/** العلامة المختصرة — نفس قمّة الوردمارك، مربّعة */
export function PulseMark({ size = 26, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M38 22h-8l-2 3l-3.5-16l-4 26l-3-13h-4l-2.5 4H2"
        stroke="currentColor"
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ════════════ أدوات الشاشات ════════════ */

export function MuteButton() {
  const [muted, setMutedState] = useState(isMuted());
  const label = muted ? 'تشغيل الصوت' : 'كتم الصوت';
  return (
    <IconButton
      size="bar"
      title={label}
      aria-label={label}
      danger={muted}
      onClick={() => {
        const next = !muted;
        setMuted(next);
        setMutedState(next);
      }}
    >
      {muted ? <SoundOffIcon size={17} /> : <SoundOnIcon size={17} />}
    </IconButton>
  );
}

export interface MenuAction {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  /** فعلٌ لا رجعة فيه: يحتاج ضغطتين، والثانيةُ تأكيد */
  confirm?: boolean;
}

/**
 * قائمة الخيارات — ومكان الأفعال الخطرة الوحيد.
 * إخفاؤها عن الشاشة يمنع الضغط بالخطأ، والضغطةُ الثانية تمنعه مرة أخرى.
 */
/**
 * مقاسُ أقراص الترويسة.
 *
 * الترويسةُ صفٌّ واحد، وما استوى فيها ارتفاعاً وحشواً يُقرأ صفّاً؛ وما
 * اختلف يُقرأ أحدُهما أهمَّ من الآخر بغير قصد. فالمقاسُ هنا ثابتٌ يتشاركه
 * «خيارات» و«إنهاء» ومن بعدهما.
 */
export const CHIP_BTN = 'h-11 min-w-11 shrink-0 gap-1.5 px-3 sm:h-9 sm:gap-2 sm:px-3.5';

export function Menu({ actions }: { actions: MenuAction[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    /* المفتاح الهارب يُغلق: من فتح بالخطأ لا يُجبَر على إصابة الخارج */
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      {/* على الجوال تكفي الأيقونة: الترويسة ضيّقة والكلمة تُزاحم ما هو أهم */}
      <Button
        variant="ghost"
        size="sm"
        className={CHIP_BTN}
        aria-label="خيارات"
        title="خيارات"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MenuIcon size={15} />
        <span className="hidden sm:inline">خيارات</span>
      </Button>

      {/*
       * مقاسُ القائمة عُرفٌ لا ذوق: صفٌّ في حدود ٣٤ بكسلاً ونصٌّ ١٣٫٥ وأيقونة
       * ١٦ وعرضٌ ٢٤٠ — هي حدود قوائم النظام وRadix وshadcn. وكانت ٢٨٨ عرضاً
       * بصفوفٍ ٤٤ ونصٍّ ١٦، فتقرأ كأنها صفحةٌ لا قائمة، وتبتلع شاشة الجوال.
       */}
      {open && (
        <div
          role="menu"
          className="rise-in absolute left-0 z-50 mt-1.5 w-[240px] max-w-[calc(100vw-1.5rem)] rounded-card bg-surface p-1 shadow-[inset_0_0_0_1px_var(--color-line-2),0_18px_40px_-16px_rgb(0_0_0/0.5)]"
        >
          {actions.map((action) =>
            action.confirm ? (
              <ConfirmButton
                key={action.label}
                label={action.label}
                onConfirm={() => {
                  setOpen(false);
                  action.onClick();
                }}
              />
            ) : (
              <button
                key={action.label}
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  action.onClick();
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-chip px-2.5 py-2 text-right text-[13.5px] sm:min-h-0 font-bold text-ink-2 transition hover:bg-surface-2"
              >
                {action.icon && <span className="shrink-0 text-muted">{action.icon}</span>}
                <span className="min-w-0 flex-1 truncate">{action.label}</span>
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

/* كم يبقى الزرُّ متأهّباً بعد الضغطة الأولى، ثم يعود كما كان */
const ARM_MS = 3500;

/**
 * زرٌّ بضغطتين: الأولى تُنبّه والثانية تؤكّد.
 *
 * كان يُنفَّذ بضغطٍ مستمرٍّ يملأ الزر، فلا يعرفه من لم يُخبَر به: يضغط
 * فلا يحدث شيء فيظنّه معطوباً. والضغطتان مألوفتان: الأولى تُبدّل الزرَّ
 * إلى «اضغط للتأكيد» بلونٍ أشدّ، والثانية تُنفّذ. ومن لم يضغط الثانية خلال
 * ثلاث ثوانٍ ونصف عاد الزرُّ كما كان — فلا يبقى فعلٌ خطِرٌ معلّقاً.
 */
export function ConfirmButton({
  label,
  hint,
  onConfirm,
  className = '',
  tone = 'danger',
  bare = false,
  glyph,
}: {
  label: string;
  hint?: string;
  onConfirm: () => void;
  className?: string;
  /** danger: صفٌّ في قائمة. action: زرٌّ أساسيّ. ghost: زرٌّ ثانويّ كبير. chip: قرصُ ترويسة. icon: رمزٌ وحده */
  tone?: 'danger' | 'action' | 'ghost' | 'chip' | 'icon' | 'remove';
  /** رمزٌ مكان النصّ — لبطاقةٍ ضيّقة لا تحتمل جملة. واللفظُ يبقى في title */
  glyph?: ReactNode;
  /** بلا فاصلٍ علويّ ولا هامش — حين لا يكون آخرَ صفٍّ في قائمة */
  bare?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const press = () => {
    clearTimeout(timer.current);
    if (armed) {
      setArmed(false);
      onConfirm();
      return;
    }
    setArmed(true);
    timer.current = setTimeout(() => setArmed(false), ARM_MS);
  };

  const base =
    tone === 'icon'
      ? 'relative flex size-9 shrink-0 items-center justify-center rounded-chip transition select-none'
      : tone === 'action'
        ? 'relative flex w-full items-center justify-center min-h-13 gap-2.5 rounded-chip px-4 text-center text-lg font-black transition select-none'
        : tone === 'ghost'
          ? 'relative flex min-h-13 w-full items-center justify-center gap-2 rounded-chip px-4 text-center text-lg whitespace-nowrap font-black transition select-none'
          : tone === 'remove'
            ? 'relative flex h-11 w-full items-center justify-center rounded-chip text-[15px] font-black whitespace-nowrap transition select-none'
            : tone === 'chip'
              ? 'relative flex h-10 shrink-0 items-center gap-2 rounded-chip px-3.5 text-[13.5px] font-bold whitespace-nowrap transition select-none'
              : 'relative flex w-full items-center gap-2.5 rounded-chip px-2.5 py-2 text-right text-[13.5px] leading-snug font-black transition select-none';

  /* المتأهّبُ أحمرُ مصمت في كل الأحوال: لونُ «انتبه، الضغطةُ القادمة تُنفّذ» */
  const look = armed
    ? 'bg-danger text-white shadow-none'
    : tone === 'icon'
      ? 'text-danger shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-danger)_25%,transparent)] hover:bg-danger-2'
      : tone === 'action'
        ? 'bg-action text-on-action hover:brightness-110'
        : tone === 'ghost'
          ? 'text-ink shadow-[inset_0_0_0_1px_var(--color-line-2)] hover:bg-surface-2'
          : tone === 'chip' || tone === 'remove'
            ? 'text-danger shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-danger)_30%,transparent)] hover:bg-danger-2'
            : 'text-danger hover:bg-danger-2';

  return (
    <div className={`${bare ? '' : 'mt-1 border-t border-line pt-1'} ${className}`}>
      <button
        type="button"
        onClick={press}
        onBlur={() => {
          clearTimeout(timer.current);
          setArmed(false);
        }}
        title={armed ? 'اضغط مرّةً ثانية للتأكيد' : label}
        aria-label={armed ? `${label}: اضغط مرّةً ثانية للتأكيد` : label}
        className={`${base} ${look}`}
      >
        <span className="relative flex items-center gap-2">
          {armed ? (
            tone === 'icon' ? (
              <CheckIcon size={15} strokeWidth={3} />
            ) : (
              'اضغط للتأكيد'
            )
          ) : (
            (glyph ?? label)
          )}
        </span>
      </button>
      {hint && !armed && (
        <p
          className={`text-[11px] font-medium text-muted ${
            tone === 'action' ? 'px-1 pt-1.5 text-center' : 'px-2.5 pt-1 pb-0.5'
          }`}
        >
          {hint}
        </p>
      )}
    </div>
  );
}

/* ════════════ خبرٌ عابر ════════════ */

/*
 * اللونُ يسبق الحرف.
 *
 * ثلاثُ بطاقاتٍ تُشترى في ثانيةٍ بين جولتين، فالخبرُ عنها يُقرأ بلونه قبل
 * نصّه: صقيعٌ أزرقُ للتجميد، وذهبٌ لامعٌ للمضاعفة، وأخضرُ للوقت. ومن رأى
 * اللونَ عرف ماذا اشترى بلا أن يقرأ.
 */
export type Tone = 'signal' | 'safe' | 'danger' | 'frost' | 'gold';

type Note = {
  id: number;
  text: string;
  tone: Tone;
  icon?: ReactNode;
  /** سطرٌ ثانٍ يشرح: ما الذي يقع، أو ما الذي تغيّر */
  note?: string;
  out?: boolean;
};

/* لونُ كلِّ نبرة — يُحقن في ‎--tint‎ فتأخذه الحافّةُ والوهجُ والشريط */
const TINT: Record<Tone, string> = {
  signal: 'var(--color-signal)',
  safe: 'var(--color-safe)',
  danger: 'var(--color-danger)',
  frost: 'var(--color-frost)',
  gold: 'var(--color-gold)',
};

/* وقرصُ الأيقونة وحده يحمل ملمسَ البطاقة — فالبطاقةُ كلُّها لا تُصبغ */
const BADGE: Record<Tone, string> = {
  signal: 'bg-signal-2 text-signal-ink',
  safe: 'bg-safe-2 text-safe-ink',
  danger: 'bg-danger-2 text-danger-ink',
  frost: 'skin-frost text-frost',
  gold: 'skin-gold text-gold',
};

/* يُقرأ في أربعٍ — وكان في اثنتين ونصف فيمرّ قبل أن يُلتفت إليه */
const NOTE_MS = 4200;
const NOTE_OUT_MS = 300;

let noteSeq = 0;
const listeners = new Set<(note: Note) => void>();

/**
 * توستٌ أعلى الشاشة — خبرٌ يمضي.
 *
 * ولماذا أعلى الشاشة لا في موضع الفعل؟ لأن الفعل قد يقع في لوحٍ طويل
 * يُمرَّر: يشتري اللاعب بطاقةً وهو في أسفل المتجر، فيقع أثرُها في سطرٍ
 * خرج من نظره. والأعلى ثابتٌ يُرى على كل حال.
 *
 * ووحدةٌ عامّة لا حالٌ في كل صفحة: يُنادى من أي موضعٍ بلا تمرير دوالّ
 * عبر ثلاث طبقات.
 */
export function toast(
  text: string,
  options: { tone?: Tone; icon?: ReactNode; note?: string } = {},
) {
  const note = {
    id: ++noteSeq,
    text,
    tone: options.tone ?? 'signal',
    icon: options.icon,
    note: options.note,
  };
  for (const listen of listeners) listen(note);
}

/** مرفأُ التوست — يُركَّب مرّةً في الصفحة، ويستقبل كل نداء */
export function Toasts() {
  const [notes, setNotes] = useState<Note[]>([]);

  /*
   * الخروجُ على مرحلتين: يُعلَّم «خارج» فتجري حركةُ الطلوع، ثم يُحذف.
   * ولو حُذف رأساً لاختفى قطعاً — والظهورُ بانزلاقٍ والاختفاءُ ببتر يُقرأ
   * عطباً في الصفحة لا نهايةَ خبر.
   */
  useEffect(() => {
    const add = (note: Note) => {
      setNotes((list) => [...list.slice(-2), note]);
      window.setTimeout(() => {
        setNotes((list) => list.map((n) => (n.id === note.id ? { ...n, out: true } : n)));
        window.setTimeout(
          () => setNotes((list) => list.filter((n) => n.id !== note.id)),
          NOTE_OUT_MS,
        );
      }, NOTE_MS);
    };
    listeners.add(add);
    return () => {
      listeners.delete(add);
    };
  }, []);

  if (notes.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4 pt-4"
    >
      {notes.map((item) => (
        <div
          key={item.id}
          style={
            {
              '--tint': TINT[item.tone],
              '--life': `${NOTE_MS}ms`,
            } as CSSProperties
          }
          className={`toast-note flex w-full max-w-[26rem] items-center gap-3 py-3 pe-4 ps-5 ${
            item.out ? 'is-out' : ''
          }`}
        >
          <span className="toast-edge" aria-hidden="true" />

          {item.icon && (
            <span
              className={`relative flex size-10 shrink-0 items-center justify-center rounded-chip ${BADGE[item.tone]}`}
              aria-hidden="true"
            >
              {item.icon}
            </span>
          )}

          <span className="relative min-w-0 flex-1">
            <b className="block text-[14px] leading-snug font-black text-ink">{item.text}</b>
            {item.note && (
              <span className="mt-0.5 block text-[12.5px] leading-relaxed font-medium text-muted">
                {item.note}
              </span>
            )}
          </span>

          <span className="toast-bar" aria-hidden="true" />
        </div>
      ))}
    </div>
  );
}

/**
 * مبدّل مقطعي: خيارات قليلة يُنتقى أحدها، ويُشرح المنتقى تحته.
 * أوضح من قائمة منسدلة حين تكون الخيارات قليلة وأثرها كبير.
 *
 * والأعمدة بعدد الخيارات لا برقمٍ ثابت: ثلاثةُ أعمدة مع أربعة خيارات
 * تترك الرابع وحيداً في سطرٍ ثانٍ، فيُقرأ استثناءً لا نظيراً لإخوته.
 * وعلى الجوّال عمودان دائماً — أربعةٌ في عرض الهاتف تُقصّ كلماتها.
 */
export function Segmented<T extends string>({
  value,
  options,
  onPick,
}: {
  value: T;
  options: { id: T; label: string }[];
  onPick: (id: T) => void;
}) {
  return (
    <div>
      <div
        className="grid grid-cols-2 gap-1.5 sm:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))]"
        style={{ '--cols': options.length } as CSSProperties}
      >
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onPick(option.id)}
            className={`rounded-chip py-2.5 text-center text-sm font-black transition ${
              option.id === value
                ? 'bg-signal text-on-signal'
                : 'text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-2)] hover:bg-surface-2'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** زرّ نصّي صغير يتصدّر قائمةً — «تحديد الكل» ونحوه */
export function MiniAction({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 rounded-chip px-3 text-sm font-black text-signal transition hover:bg-signal-2"
    >
      {children}
    </button>
  );
}

/** خيار قابل للتحديد المتعدد — لبنوك الأسئلة */
export function CheckOption({
  checked,
  onToggle,
  title,
  hint,
}: {
  checked: boolean;
  onToggle: () => void;
  title: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`flex items-center gap-2.5 rounded-chip px-2.5 py-2.5 text-right text-[15px] font-bold transition sm:gap-3 sm:px-3 sm:text-base ${
        checked
          ? 'text-ink shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-signal)_45%,transparent)]'
          : 'text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-surface-2'
      }`}
    >
      <span
        className={`flex size-[18px] shrink-0 items-center justify-center rounded-[3px] transition ${
          checked
            ? 'bg-signal text-on-signal'
            : 'text-transparent shadow-[inset_0_0_0_1.5px_var(--color-line-2)]'
        }`}
      >
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M20 6L9 17l-5-5" />
        </svg>
      </span>
      {title}
      {hint && <span className="tnum mr-auto text-xs font-medium text-muted">{hint}</span>}
    </button>
  );
}

/** رمز الانضمام — مشترك بين شاشة العرض ولوحة المسؤول */
export function useQr(url: string, dark: string, light: string) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    void QRCode.toDataURL(url, {
      margin: 0,
      width: 240,
      color: { dark, light },
    })
      .then(setSrc)
      .catch(() => setSrc(''));
  }, [url, dark, light]);
  return src;
}

/**
 * توقيع مـــداد — نفس السطر الذي تُذيَّل به حلقة وبناء وعطاء.
 *
 * الشعار صورةٌ مورَّدة لا يُعاد رسمها ولا تلوينها، فله نسختان: الكريمي
 * للغامق والفيروزي للفاتح، والسمةُ على <html> هي من يختار بينهما (‎.medad-mark‎).
 */
export function Credit({ className = '' }: { className?: string }) {
  return (
    <p className={`inline-flex items-center gap-1.5 text-xs font-medium text-faint ${className}`}>
      تم تطوير هذا النظام بواسطة
      <img src="/brand/medad-cream.png" alt="مداد" className="medad-mark medad-on-dark" />
      <img
        src="/brand/medad-teal.png"
        alt=""
        aria-hidden="true"
        className="medad-mark medad-on-light"
      />
    </p>
  );
}

/**
 * هيكل شاشات الدخول.
 * على الجوال: عمود واحد يملأ الشاشة. وعلى الحاسب: الهوية والشرح يميناً
 * والنموذج يساراً — فلا تبقى بطاقة صغيرة وحيدة وسط فراغ واسع.
 */
export function FormPage({
  title,
  lead,
  foot,
  wide,
  children,
}: {
  title: string;
  /** سطرُ تعريفٍ تحت العنوان — يُترك لمن لا يحتاجه الداخل */
  lead?: string;
  /** ما يُوضع تحت النموذج — تمهيدٌ أو تنبيه، تخصّه الصفحةُ لا الإطار */
  foot?: ReactNode;
  /**
   * عرضٌ أوسع لمن نموذجُه أكثرُ من حقلين.
   *
   * اثنتان وثلاثون ريماً عرضُ بابٍ: حقلان وزرّ. وشاشةُ إنشاء الغرفة فيها
   * أحدَ عشرَ بنكاً تُنتقى، فتنحشر فيه وتتراصّ — فتُعطى سعتَها.
   */
  wide?: boolean;
  children: ReactNode;
}) {
  /*
   * عمودٌ واحدٌ في المقاسين: بطلٌ ثم ما تحته.
   *
   * كان عمودين على الحاسب — تعريفٌ يميناً ونموذجٌ يساراً — فيقرأ الداخلُ
   * شاشتين مختلفتين لصفحةٍ واحدة بحسب جهازه. والصفحةُ بابٌ لا لوحة: بابٌ
   * واحدٌ في منتصف الشاشة أصدقُ من عمودين، ويختصر على الذهن قفزةً.
   *
   * والعرضُ محبوسٌ بـ‎32rem‎: البابُ لا يتمدّد بتمدّد الشاشة.
   */
  return (
    <div className="flex min-h-full flex-col">
      <div
        className={`mx-auto flex w-full flex-1 flex-col justify-center px-5 py-10 ${
          wide ? 'max-w-[42rem]' : 'max-w-[32rem]'
        }`}
      >
        <header className="text-center">
          <Wordmark className="text-5xl sm:text-6xl" />
          <span className="mt-2.5 block text-[12.5px] font-bold tracking-[0.14em] text-muted">
            {title}
          </span>
          {lead && (
            <p className="mx-auto mt-3.5 max-w-[38ch] text-[14px] leading-relaxed text-muted">
              {lead}
            </p>
          )}
        </header>

        {/* المجرى تحت البطل، ذائبَ الطرفين كمجرى الصفحة التعريفية */}
        <div
          className="lane lane-bare rail-fade mt-6 mb-7 h-14 shrink-0 sm:h-16"
          style={
            {
              '--state': 'var(--color-signal)',
              '--tile': '116px',
              '--amp': '48px',
            } as CSSProperties
          }
          aria-hidden="true"
        >
          <span className="lane-run lane-drift" style={{ '--drift': '6s' } as CSSProperties} />
        </div>

        {children}
        {foot}
      </div>
      <Credit className="justify-center self-center px-5 pb-6" />
    </div>
  );
}

/**
 * طريقُ العودة إلى الصفحة الرئيسية تحت زرّ الدخول أو الإنشاء: من فتح
 * البابَ الخطأ يرجع بضغطة، لا بزرّ الرجوع في المتصفّح يخمّن أين يقع.
 */
export function HomeLink() {
  return (
    <a
      href="/"
      className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-chip py-3 text-[14px] font-bold text-muted transition hover:bg-surface-2 hover:text-ink"
    >
      <ArrowIcon size={16} className="-scale-x-100" />
      الصفحة الرئيسية
    </a>
  );
}

/**
 * علمُ دولة — من flag-icons (رخصة MIT) في public/flags باسم رمزها.
 *
 * وإطارٌ رقيق حوله: أعلامٌ بيضاءُ الأطراف (اليابان، كوريا) تذوب في
 * البطاقة الفاتحة بلا حدّ، والحدُّ يردّها علماً.
 */
export function Flag({ code, className = '' }: { code: string; className?: string }) {
  return (
    <img
      src={`/flags/${code}.svg`}
      alt=""
      draggable={false}
      className={`flag aspect-[4/3] shrink-0 rounded-[4px] object-cover shadow-[0_0_0_1px_rgb(255_255_255_/_0.14),0_6px_16px_-6px_rgb(0_0_0_/_0.6)] ${className}`}
    />
  );
}
