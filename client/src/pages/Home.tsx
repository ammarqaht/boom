import { useEffect, useRef, useState } from 'react';
import { Credit, useTheme } from '../components/ui';
import { CardsIcon, PlayIcon, SlidersIcon, UsersIcon } from '../components/icons';
import { PulseLine, PulseLink, PulseTabs, useGo, type PulseHandle } from '../components/pulse';
import { Practice } from './home/Practice';
import { CardLab } from './home/CardLab';
import { tap } from './home/hooks';

const CODE_LENGTH = 4;
const GO_DELAY_MS = 260;

type Channel = 'join' | 'try' | 'cards';

const CHANNELS = [
  { id: 'join', label: 'ادخل', icon: <UsersIcon size={20} /> },
  { id: 'try', label: 'جرّب', icon: <PlayIcon size={20} /> },
  { id: 'cards', label: 'البطاقات', icon: <CardsIcon size={20} /> },
] satisfies { id: Channel; label: string; icon: React.ReactNode }[];

const channelOf = (hash: string): Channel =>
  hash === '#try' ? 'try' : hash === '#cards' ? 'cards' : 'join';

function useChannel() {
  const [channel, setChannel] = useState(() => channelOf(location.hash));

  useEffect(() => {
    const sync = () => setChannel(channelOf(location.hash));
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const tune = (next: Channel) => {
    if (next === channel) return;
    const url = next === 'join' ? '/' : `/#${next}`;
    if (channel === 'join') history.pushState(history.state, '', url);
    else history.replaceState(history.state, '', url);
    setChannel(next);
  };

  return [channel, tune] as const;
}

function Join() {
  const go = useGo();
  const line = useRef<PulseHandle>(null);
  const name = useRef<HTMLHeadingElement>(null);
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
      line.current?.kick(next.length === CODE_LENGTH ? 1.45 : 1.15);
      tap();
    }
    setCode(next);
  };

  return (
    <div className="join">
      <div className="join-monitor" onPointerDown={() => line.current?.kick(1.3)}>
        <PulseLine
          ref={line}
          marker={name}
          every={ready ? 0.7 : 1.7}
          base={0.68}
          amp={0.74}
          pen={4}
          className="join-line"
        />
        <h1 ref={name} className="join-name">
          <span className="word-txt">نبضة</span>
        </h1>
      </div>

      <p className="join-title">
        ثلاثون ثانية… <span className="whitespace-nowrap">والنبض بين يديك</span>
      </p>

      <div className="join-doors">
        <label className="join-code">
          <span className="join-label">رمز الغرفة</span>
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
        </label>
        <PulseLink to="/admin" className="tap join-make" onClick={tap}>
          <SlidersIcon size={20} />
          أنشئ غرفة
        </PulseLink>
      </div>
    </div>
  );
}

export default function Home() {
  useTheme('dark');
  const [channel, tune] = useChannel();
  const first = useRef(channel);
  const [tuned, setTuned] = useState(false);

  useEffect(() => {
    if (channel !== first.current) setTuned(true);
  }, [channel]);

  return (
    <div className="home">
      <main key={channel} className={`home-stage is-${channel} ${tuned ? 'is-tuned' : ''}`}>
        {channel === 'join' && <Join />}
        {channel === 'try' && <Practice startKey={1} />}
        {channel === 'cards' && <CardLab />}
      </main>
      <span
        key={`head-${channel}`}
        className={tuned ? 'home-sweep' : 'hidden'}
        aria-hidden="true"
      />

      <footer className="home-foot">
        <PulseTabs
          label="أقسام الصفحة"
          value={channel}
          tabs={CHANNELS}
          onPick={(next) => {
            tap();
            tune(next);
          }}
        />
        <Credit className="justify-center" />
      </footer>
    </div>
  );
}
