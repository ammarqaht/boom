import type { CSSProperties, ReactNode } from 'react';
import { CARD_LOOK } from '../lib/cards';
import type { CardId } from '../lib/types';

const BLADE = 'M0-37 6-28V8H-6V-28z';

function Sword({ rival = false }: { rival?: boolean }) {
  return (
    <g
      className={rival ? 'g-rival' : 'g-mine'}
      transform={`translate(56 39) rotate(${rival ? -42 : 42}) scale(1.22)`}
    >
      <path className="g-fill" d={BLADE} />
      <path className="g-half" d="M0-37 6-28V8H0z" />
      <path d="M-12 8.5H12M0 9v13" />
      <circle className="g-half" cy="25" r="3" />
    </g>
  );
}

const GLYPH: Record<CardId, ReactNode> = {
  time: (
    <>
      <path className="g-rest" d="M31 36H-200" />
      <circle className="g-fill" cx="56" cy="36" r="25" />
      <path className="g-half" d="M56 36V11a25 25 0 0 1 25 25z" />
      <path d="M50 3h12M56 3v8M77 13l4 4M300 36H56V20" />
    </>
  ),
  shield: (
    <>
      <path className="g-fill" d="M91 36a35 35 0 0 0-70 0z" />
      <path d="M300 36H91a35 35 0 0 0-70 0H-200M46 11l20 20M66 11 46 31" />
      <circle className="g-half" cx="37" cy="53" r="4.5" />
      <circle className="g-half" cx="56" cy="53" r="4.5" />
      <circle className="g-half" cx="75" cy="53" r="4.5" />
    </>
  ),
  revive: (
    <>
      <path className="g-rest" d="M300 36H86" />
      <path
        className="g-fill"
        d="M56 67C30 50 25 36 29 24 35 11 51 12 56 24c5-12 21-13 27 0 4 12-1 26-27 43z"
      />
      <path d="M86 36H68l-5-15-8 30-6-15H22l-4-10-6 20-4-10H-200" />
    </>
  ),
  double: (
    <>
      <path d="M300 36H128l-4-11-6 22-4-11H97" />
      <text x="80" y="50" fontSize="38">
        ×
      </text>
      <text x="42" y="54" fontSize="58">
        ٢
      </text>
      <path d="M20 27H-2l-4-9-6 18-4-9H-200M20 47H-2l-4-9-6 18-4-9H-200" />
    </>
  ),
  freeze: (
    <>
      <path className="g-rest" d="M300 36H88" />
      <path className="g-rest" strokeDasharray="0.1 8" d="M20 36H-200" />
      <path d="M84 36H28M42 11.8l28 48.4M70 11.8 42 60.2" />
      <path d="M78 29l-8 7 8 7M34 29l8 7-8 7M42.9 23.4l10 3.4 2-10.4M69.1 48.6l-10-3.4-2 10.4M69.1 23.4l-10 3.4-2-10.4M42.9 48.6l10-3.4 2 10.4" />
    </>
  ),
  steal: (
    <>
      <path className="g-fill" d="M70 12H50a24 24 0 0 0 0 48h20V47H50a11 11 0 0 1 0-22h20z" />
      <path className="g-half" d="M60 12h10v13H60zM60 47h10v13H60z" />
      <path d="M26 36H-200M300 36H104M98 36h-3l-4-12-7 24-4-12h-3" />
    </>
  ),
  duel: (
    <>
      <path className="g-rival" d="M300 36H122l-4-13-7 26-4-13H97L78 60" />
      <path className="g-mine" d="M-200 36H-10l4-13 7 26 4-13H15L34 60" />
      <Sword rival />
      <Sword />
      <path className="g-clash" d="M56 17V4M46 19l-5-9M66 19l5-9" />
    </>
  ),
  mirror: (
    <>
      <path className="g-rest" d="M34 36H-200" />
      <ellipse className="g-fill" cx="48" cy="32" rx="15" ry="27" />
      <path d="M48 59v11M42 33l10-13M45 43l8-10" />
      <path d="M300 46H76c-9 0-12-4-12-9s4-9 12-9h8l4-11 6 20 4-9h10M101 21l8 7-8 7" />
    </>
  ),
};

export function CardGlyph({
  id,
  live = false,
  className = '',
}: {
  id: CardId;
  live?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 112 72"
      className={`glyph ${live ? 'is-live' : ''} ${className}`}
      aria-hidden="true"
    >
      {GLYPH[id]}
    </svg>
  );
}

export function CardChip({ id, live = false }: { id: CardId; live?: boolean }) {
  return (
    <span
      data-card={id}
      className="card-face card-chip"
      style={{ '--c': CARD_LOOK[id].color } as CSSProperties}
    >
      <CardGlyph id={id} live={live} />
    </span>
  );
}
