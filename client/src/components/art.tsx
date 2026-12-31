import type { CardId } from '../lib/types';

/*
 * ══════════════════════════════════════════════════════════════
 * صورُ البنوك والمراحل
 *
 * لكل بنكٍ صورةٌ تُعرف بالنظر قبل أن يُقرأ اسمُها — كما تُعرض فئاتُ
 * «سين جيم» بطاقاتٍ مصوّرة لا قائمةَ أسماء. والشرطُ أن تقول الصورةُ
 * فئتَها بلا شرح: مسجدٌ للأنبياء، وكعبةٌ للعبادات، وليلةُ الهجرة للسيرة.
 *
 * والصورُ من Fluent Emoji 3D لمايكروسوفت (رخصة MIT — الملفّ معها في
 * public/art)، ملوّنةً بألوان نبضة مع بقاء تجسيمها، وبعضُها مركّب: غلافُ
 * المصحف، والكلمةُ تحت العدسة، والمسجدُ بعلامته. تُصنع كلّها من جديد بـ
 *   python3 scripts/art/tint.py && node scripts/art/compose.mjs
 * وتُخدم من موقعنا لا من شبكةٍ خارجية: القاعةُ قد تحجبها.
 *
 * والبنكُ الذي يُضاف لاحقاً من لوحة المالك يأخذ «other» حتى تُختار له
 * صورة: يُنسخ ملفُّها إلى public/art باسم معرّف البنك.
 * ══════════════════════════════════════════════════════════════
 */

const BANKS = new Set([
  'amma',
  'anbiya',
  'hadith',
  'ibadat',
  'lugha',
  'quran',
  'sahaba',
  'science',
  'seerah',
  'tarikh',
  'ulum',
  'capitals',
  'football-world',
  'football-saudi',
]);

/*
 * رقمُ نسخة الصور: يُرفع كلما أُعيد صنعُها. ملفاتُ public تُخزَّن ساعةً
 * عند المتصفّح، فلو بقي الاسمُ نفسه لرأى من فتح الصفحة قبلُ الصورَ القديمة.
 */
const ART_VERSION = 10;

function Picture({ name }: { name: string }) {
  return (
    <img
      src={`/art/${name}.png?v=${ART_VERSION}`}
      alt=""
      width={256}
      height={256}
      draggable={false}
      decoding="async"
    />
  );
}

export function BankArt({ id }: { id: string }) {
  return <Picture name={BANKS.has(id) ? id : 'other'} />;
}

export function LevelArt({ id }: { id: string }) {
  return <Picture name={id} />;
}

export function CardArt({
  id,
  live = false,
  className = '',
}: {
  id: CardId;
  live?: boolean;
  className?: string;
}) {
  return (
    <span className={`card-art ${live ? 'is-live' : ''} ${className}`} data-card={id}>
      <img
        src={`/art/cards/${id}.png?v=${ART_VERSION}`}
        alt=""
        width={256}
        height={256}
        draggable={false}
        decoding="async"
      />
    </span>
  );
}

const BEAT = 'l-3 0-2 3-4-19-5 25-3-9-4 0';
const BEAT_BACK = 'l3 0 2 3 4-19 5 25 3-9 4 0';

const TRACE: Record<CardId, { main: string; rest?: string; alt?: string; ice?: string }> = {
  time: { main: `M160 24H128${BEAT}H30M30 9V35`, rest: 'M160 24H0M84 13V32' },
  shield: { main: 'M116 24C114-1 46-1 44 24', rest: `M160 24H92${BEAT}H0` },
  revive: { main: `M96 24${BEAT}${BEAT}H0`, rest: 'M160 24H96' },
  double: { main: `M160 24H102${BEAT}${BEAT}H0` },
  freeze: { main: `M160 24H118${BEAT}H84`, ice: 'M82 24H0' },
  steal: { main: `M96 15${BEAT}H68`, rest: 'M160 24H102M60 24H0' },
  duel: { main: `M0 24H46${BEAT_BACK}H77`, alt: `M160 24H114${BEAT}H83` },
  mirror: { main: `M160 19H91${BEAT}H0`, rest: 'M160 22H91l-3 0-2-1-4 12-5-14-3 3-4 0H0' },
};

export function CardTrace({ id, live = false }: { id: CardId; live?: boolean }) {
  const { main, rest, alt, ice } = TRACE[id];
  return (
    <svg
      viewBox="0 0 160 36"
      preserveAspectRatio="none"
      className={`card-trace ${live ? 'is-live' : ''}`}
      aria-hidden="true"
    >
      {rest && <path d={rest} className="is-rest" />}
      <g>
        {alt && <path d={alt} className="is-alt" />}
        <path d={main} />
        {ice && <path d={ice} className="is-ice" />}
      </g>
    </svg>
  );
}
