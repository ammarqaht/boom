import type { ReactNode } from 'react';
import { Lane } from '../../components/game';
import { dangerLevel, formatTime, stateStyle } from '../../components/ui';

export function Monitor({
  timeMs,
  shown = timeMs,
  running = false,
  flatlined = false,
  dying = false,
  note,
  children,
}: {
  timeMs: number;
  shown?: number;
  running?: boolean;
  flatlined?: boolean;
  dying?: boolean;
  note?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      className="monitor"
      style={stateStyle(flatlined ? 'danger' : dangerLevel(shown), shown)}
    >
      <div className="monitor-time">
        <span className={`ink-state tnum ${dying ? 'beat-danger is-dying' : ''}`}>
          {formatTime(shown)}
        </span>
        {note}
      </div>
      <Lane
        timeMs={timeMs}
        running={running}
        flatlined={flatlined}
        size="md"
        className="monitor-lane"
      />
      {children && <div className="monitor-foot">{children}</div>}
    </section>
  );
}
