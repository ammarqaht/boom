import type { CSSProperties } from 'react';
import { CARD_LOOK } from '../lib/cards';
import type { CardId } from '../lib/types';

export function CardChip({ id, size = 36 }: { id: CardId; size?: number }) {
  const { Icon, color } = CARD_LOOK[id];
  return (
    <span
      data-card={id}
      className="card-face card-chip"
      style={{ '--c': color, width: size * 1.85, height: size * 1.85 } as CSSProperties}
    >
      <Icon size={size} strokeWidth={1.8} className="card-icon" />
    </span>
  );
}
