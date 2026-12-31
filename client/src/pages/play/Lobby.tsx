import type { PublicTeam, TeamState } from '../../lib/types';
import { UsersIcon } from '../../components/icons';
import { livesFor } from '../../components/lives';
import { CardLab } from '../home/CardLab';
import { Stages } from '../home/Stages';
import { Monitor } from './Monitor';

export function Lobby({
  state,
  teams,
  title,
}: {
  state: TeamState;
  teams: PublicTeam[];
  title: string;
}) {
  const inRoom = teams.filter((team) => !team.waiting).length;
  const others = teams.filter((team) => team.id !== state.id).reverse();

  return (
    <div className="lobby">
      <Monitor timeMs={state.timeMs} />
      <header className="lobby-head">
        <h2>{title}</h2>
        <div className="lobby-crew">
          <span className="lobby-count tnum" aria-label={`في الغرفة ${teams.length}`}>
            <UsersIcon size={20} />
            <b key={teams.length} className="thump">
              {teams.length}
            </b>
          </span>
          <span className="lobby-names no-scrollbar">
            {others.map((team) => (
              <span key={team.id} className="rise-in">
                {team.name}
              </span>
            ))}
          </span>
        </div>
      </header>
      <Stages strip lives={livesFor(inRoom)} />
      <CardLab />
    </div>
  );
}
