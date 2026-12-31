import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ask, onWake, socket, useConnection, useFreshBuild, watchSession } from '../lib/socket';
import {
  clearTeamSession as clearSession,
  deviceId,
  loadTeamSession as loadSession,
  saveTeamSession as saveSession,
} from '../lib/session';
import {
  Pace,
  paceOf,
  projectRoom,
  projectTeam,
  roomTicking,
  rushBegins,
  teamTicking,
  useProjected,
} from '../lib/clock';
import type {
  CardId,
  CardEvent,
  PublicTeam,
  Question,
  Reveal as Unmask,
  RoomResult,
  RoomState,
  TeamState,
} from '../lib/types';
import { CARD_LOOK, effectText } from '../lib/cards';
import { EffectBadges } from '../components/effects';
import { DuelFaceOff } from '../components/duel';
import { LivesBar } from '../components/lives';
import {
  Button,
  Card,
  ErrorNote,
  FormPage,
  Input,
  Menu,
  PulseMark,
  beatSeconds,
  Flag,
  formatTime,
  toast,
  useTheme,
  type MenuAction,
} from '../components/ui';
import { CardChip } from '../components/CardGlyph';
import { HomeLink, PulseTabs } from '../components/pulse';
import { CODE_LENGTH, CodeCells } from '../components/CodeCells';
import { Lobby } from './play/Lobby';
import { Monitor } from './play/Monitor';
import { BreakTimer, PlayerCard } from './play/PlayerCard';
import {
  ExitIcon,
  HistoryIcon,
  CheckIcon,
  CrownIcon,
  OfflineIcon,
  ReviveIcon,
  SoundOffIcon,
  SoundOnIcon,
  SparkIcon,
} from '../components/icons';
import {
  CommentCard,
  CountdownGate,
  Curtain,
  CURTAIN_OUT_MS,
  HistoryModal,
  Lane,
  PausedMark,
  ReviewList,
  Standings,
  TheEnd,
  useReorderSlide,
} from '../components/game';
import { Shop, FreezeOverlay } from '../components/Shop';
import { Tour, tourSeen, type TourStep } from '../components/Tour';
import {
  isMuted,
  playBeat,
  playCorrect,
  playFlatline,
  playWrong,
  setMuted,
  unlockAudio,
} from '../lib/sound';
import { countOf } from '../lib/arabic';

/** كم يبقى الصواب مُضاءً بعد الخطأ — أقلّ من ثانية فالوقت يجري */
const REVEAL_MS = 900;

type Reveal = { question: Question; right: number; chosen: number };
type ResultPayload = {
  isCorrect: boolean;
  questionId: string;
  answer: number;
  shielded?: boolean;
  /* وكم بقي من السماح بعد أن غطّى خطأً */
  streaked?: boolean;
  shieldLeft?: number;
};

export default function Play() {
  const [params] = useSearchParams();
  /*
   * اللاعبُ غامقٌ دائماً، ولا خيار.
   *
   * شاشتُه تُقرأ في قاعةٍ مُطفأةٍ بجانب بروجكتر، وهي أختُ شاشة العرض
   * ولوحة المنظّم في المجلس نفسه. والمجرى — وهو اللعبةُ كلّها — مبنيٌّ
   * على سوادٍ يُضيء عليه الخطّ. فخيارُ الفاتح بابٌ إلى شاشةٍ أسوأ، ومن
   * فتحه في القاعة أضرّ بنفسه ولم ينفع.
   */
  useTheme('dark');
  const [state, setState] = useState<TeamState | null>(null);
  /* حالُ الوصل: شاشةٌ مقطوعة لا تلعب، فلا تُترك تبدو سليمة */
  const { live, restarting } = useConnection();
  /*
   * جلسةٌ محفوظة ولم تصل حالُها بعد: «نُعيدك إلى غرفتك» لا باب الدخول.
   * كان الباب يظهر فيظنّ اللاعب أنه طُرد فيدخل من جديد — فيُقال له
   * «الاسم مستخدم» أو يصير له في القائمة اسمان.
   */
  const [returning, setReturning] = useState(() => {
    const saved = loadSession();
    if (!saved) return false;
    /* رابطٌ إلى غرفةٍ أخرى: تُطوى جلسةُ القديمة ويُفتح بابُ الجديدة (lib/socket.ts) */
    const wanted = params.get('code')?.toUpperCase();
    if (wanted && wanted !== saved.code) {
      clearSession();
      return false;
    }
    return true;
  });
  const [room, setRoom] = useState<RoomState | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState(params.get('code')?.toUpperCase() ?? '');
  const [name, setName] = useState('');
  const [real, setReal] = useState('');
  const [found, setFound] = useState('');
  const [miss, setMiss] = useState('');
  const codeField = useRef<HTMLInputElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const realField = useRef<HTMLInputElement>(null);
  const [flash, setFlash] = useState<{ key: number; correct: boolean } | null>(null);
  // القفل مرتبط بمعرّف السؤال لا بقيمة منطقية:
  // وصول سؤال جديد يفكّه تلقائياً حتى لو ضاع ردّ السيرفر.
  const [lockedFor, setLockedFor] = useState<string | null>(null);
  /*
   * كشف الصواب: حين يخطئ اللاعب نُجمّد السؤال الذي أجاب عنه أقل من ثانية
   * ونُضيء الصواب. والسيرفر قد سحب السؤال التالي فعلاً، فنحتفظ بالمعروض
   * هنا ونعرضه بدلاً منه حتى ينقضي الكشف.
   */
  const [reveal, setReveal] = useState<Reveal | null>(null);
  /* ما بلّغ عنه هذا اللاعب — ليُشكر عليه ولا يُبلّغ مرّتين */
  const [reported, setReported] = useState<Set<string>>(new Set());
  const asked = useRef<{ question: Question; choice: number } | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [muted, setMute] = useState(isMuted);
  /* جهازٌ لا يخزّن: الجلسة في الذاكرة وحدها، فتحديثُ الصفحة يُخرجه */
  const [volatile, setVolatile] = useState(false);

  const locked = !!lockedFor && lockedFor === state?.question?.id;

  // شبكة أمان: لو رفض السيرفر الإجابة ولم يرسل ردّاً، نفكّ القفل بعد لحظة
  useEffect(() => {
    if (!lockedFor) return;
    const timer = setTimeout(() => setLockedFor(null), 1500);
    return () => clearTimeout(timer);
  }, [lockedFor]);

  /*
   * الوميض يُمسح بعد أن ينتهي — وإلا بقي في الحالة إلى ما لا نهاية، فإذا
   * غادرت الشاشةُ شجرةَ اللعب (نهاية جولة أو إيقاف) ثم عادت، رُكّب من
   * جديد فأعاد تشغيل حركته: يرى اللاعب «−٣» عند بدء الجولة بلا سبب.
   */
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(timer);
  }, [flash]);

  useEffect(() => {
    const onState = (next: TeamState) => setState(next);
    const onRoom = (next: RoomState) => setRoom(next);
    const onRemoved = () => {
      clearSession();
      setState(null);
      setError('أزالك المنظّم من الغرفة');
    };
    socket.on('team:state', onState);
    socket.on('room:state', onRoom);
    socket.on('team:removed', onRemoved);
    return () => {
      socket.off('team:state', onState);
      socket.off('room:state', onRoom);
      socket.off('team:removed', onRemoved);
    };
  }, []);

  /*
   * الرجوع بعد انقطاعٍ أو تحديثٍ للصفحة.
   *
   * الهويّة تُرسل مع الاتصال نفسه (lib/socket.ts)، والسيرفر يردّ بأحد
   * خبرين: عادت جلستك بحالها، أو انتهت. ولا تُمحى الجلسة إلا بالثاني —
   * كانت تُمحى إذا أبطأ ردُّ «رجّعني» ست ثوانٍ، فيُطرد اللاعب وهو لم يُطرد.
   */
  useEffect(() => {
    const stop = watchSession('team', {
      resumed: (payload) => {
        /*
         * ولعبةٌ انتهت يُعاد إليها أيضاً: لوحةُ الأوائل.
         *
         * كانت الجلسة تُطوى هنا ويُرمى اللاعب إلى الباب — فالجوّال الذي
         * ينقطع سوكِتُه ثوانيَ بعد الإعلان (شاشةٌ تخفت، شبكةٌ تتبدّل) كان
         * يعود فيفقد الأوائل والقاعةُ تصفّق لهم. والجلسة تُطوى بزرّي
         * الخروج وحدهما، وغرفةُ يومٍ آخر يغلبها رابطُها (lib/socket.ts).
         */
        setReturning(false);
        setState(payload.state as TeamState);
        setRoom(payload.room as RoomState);
      },
      invalid: (payload) => {
        clearSession();
        setReturning(false);
        setState(null);
        setError(payload.error);
      },
    });
    /*
     * عاد من قفل الشاشة والسوكِت حيّ: قد فاته في نومه ما فاته، فيُسأل عن
     * حاله كاملة. ومن أزاله المنظّم في غيبته يُقال له ذلك.
     */
    const offWake = onWake(async () => {
      if (!loadSession()) return;
      const res = await ask<{ state: TeamState; room: RoomState; gone?: boolean }>('session:sync');
      if (res.ok) {
        setState(res.state);
        setRoom(res.room);
      } else if ('gone' in res && res.gone) {
        clearSession();
        setState(null);
        setError('أزالك المنظّم من الغرفة');
      }
    });
    return () => {
      stop();
      offWake();
    };
  }, []);

  // صوت النتيجة + وميض الشاشة — يُنادى من إقرار الإجابة
  const onResult = ({
    isCorrect,
    questionId,
    answer: right,
    shielded,
    shieldLeft,
  }: ResultPayload) => {
    if (shielded) {
      const look = CARD_LOOK.shield;
      toast('السماح حفظ وقتك', {
        tone: look.tone,
        icon: <look.Icon size={19} />,
        note: shieldLeft
          ? `بقي له ${countOf(shieldLeft, { one: 'خطأٌ واحد', two: 'خطآن', few: 'أخطاء', many: 'خطأً' })}`
          : 'انتهى السماح',
      });
    }
    setFlash({ key: Date.now(), correct: isCorrect });
    setLockedFor(null);
    (isCorrect ? playCorrect : playWrong)();

    // الصواب يُكشف عند الخطأ وحده: الإصابة تُكافأ بالمضيّ لا بالانتظار
    const last = asked.current;
    if (!isCorrect && last && last.question.id === questionId) {
      setReveal({ question: last.question, right, chosen: last.choice });
    }
  };

  useEffect(() => {
    if (!reveal) return;
    const timer = setTimeout(() => setReveal(null), REVEAL_MS);
    return () => clearTimeout(timer);
  }, [reveal]);

  const wanted = !state && code.length === 4 ? code : '';
  useEffect(() => {
    setFound('');
    setMiss('');
    if (!wanted) return;
    let live = true;
    void ask<{ name: string }>('room:find', { code: wanted }).then((res) => {
      if (!live || (!res.ok && res.offline)) return;
      if (!res.ok) return setMiss(res.error);
      setFound(res.name);
      nameField.current?.focus({ preventScroll: true });
    });
    return () => {
      live = false;
    };
  }, [wanted]);

  const join = async () => {
    setError('');
    setBusy(true);
    unlockAudio();
    const res = await ask<{ teamId: string; token: string; state: TeamState }>('team:join', {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      real: real.trim(),
      device: deviceId(),
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    /* الشاشة أولاً: الانضمام نجح فعلاً، فلا يقف اللاعب على الباب لأجل تخزين */
    setState(res.state);
    const stored = saveSession({
      code: code.trim().toUpperCase(),
      teamId: res.teamId,
      token: res.token,
    });
    setVolatile(!stored);
  };

  /*
   * البلاغ من المراجعة بعد الجولة. ونُعلّمه محليّاً فور الإرسال: السيرفر
   * لا يُعيد إلى اللاعب سجلّ المُبلَّغ عنه — ذاك للمنظّم — وهو لا يحتاج
   * إلا أن يعرف أن ملاحظته وصلت.
   */
  const onReport = (questionId: string, reason: string) => {
    setReported((current) => new Set(current).add(questionId));
    void ask('team:report', { questionId, reason });
  };

  const answer = (choice: number) => {
    if (!state?.question || locked || reveal) return;
    asked.current = { question: state.question, choice };
    setLockedFor(state.question.id);
    /*
     * بإقرار: إن انقطع الاتصال لحظةَ الضغط بقيت الإجابة في طابور السوكِت
     * وتُرسل عند عودته — والسيرفر يعرف الجهاز من الاتصال نفسه فلا يرميها.
     * وإن وصلت متأخرةً بعد أن تبدّل السؤال رُدّت «قديمة» وصُحّحت الشاشة.
     */
    socket
      .timeout(8000)
      .emit(
        'team:answer',
        { questionId: state.question.id, choice, left: leftNow() },
        (err: unknown, res?: { ok: boolean } & Partial<ResultPayload>) => {
          if (err || !res) return; // شبكةُ الأمان تفكّ القفل، وحالُ السيرفر تصل عند العودة
          if (res.ok) onResult(res as ResultPayload);
          else setLockedFor(null);
        },
      );
  };

  /*
   * ما بقي على شاشته الآن — يُرسل مع الإجابة. إن وصلت والسيرفر قد بلغ
   * عنده الصفر (الشبكة أخّرتها) حُسبت ما دامت ضُغطت والشاشة تقول إن له وقتاً.
   */
  const clock = useRef({ ms: 0, at: 0 });
  useEffect(() => {
    if (state) clock.current = { ms: state.timeMs, at: performance.now() };
  }, [state]);
  const leftNow = () => Math.max(0, clock.current.ms - (performance.now() - clock.current.at));

  /*
   * الشاشةُ لا تنطفئ أثناء الجولة. قفلُ الجوّال الآلي بعد ثلاثين ثانية
   * يجمّد الصفحة والوقتُ يجري — فيسكن نبضُ لاعبٍ لم يفعل شيئاً.
   */
  useWakeLock(state?.status === 'running' || state?.status === 'countdown');

  const heard = useRef({ round: 0, count: 0 });
  useEffect(() => {
    if (!state) return;
    const notices = state.notices ?? [];
    if (heard.current.round !== state.round) heard.current = { round: state.round, count: 0 };
    if (state.status !== 'running') {
      heard.current.count = notices.length;
      return;
    }
    for (const notice of notices.slice(heard.current.count)) {
      const look = notice.includes('الإنعاش') ? CARD_LOOK.revive : CARD_LOOK.mirror;
      toast(notice, { tone: look.tone, icon: <look.Icon size={19} /> });
    }
    heard.current.count = notices.length;
  }, [state]);

  /* حزمةٌ أقدم من السيرفر تُحدَّث بين الجولات — والجلسة تعيده إلى مكانه */
  useFreshBuild(!state || (state.status !== 'running' && state.status !== 'countdown'));
  const shown = useProjected(state, projectTeam, teamTicking);
  /* حالُ الغرفة تُنزَل محلياً بين رسالتين — فمن يشاهد الجولة يرى العدّادات تجري */
  const liveRoom = useProjected(room, projectRoom, roomTicking);

  /*
   * جلسةٌ محفوظة والحالُ في الطريق: يُطمأن اللاعب أنه عائدٌ إلى غرفته.
   * وبابٌ لمن أراد غيرها — فلا يُحبس على غرفةٍ لا يريدها.
   */
  if (!state && returning) {
    return (
      <FormPage title="نُعيدك إلى غرفتك">
        <Card className="grid gap-4 text-center">
          <p className="text-sm font-medium text-muted">
            {live ? 'جارٍ استرجاع مكانك…' : 'ننتظر الشبكة، نعود فور اتصالها'}
          </p>
          <Button
            variant="ghost"
            onClick={() => {
              clearSession();
              setReturning(false);
            }}
          >
            انضمّ إلى غرفة أخرى
          </Button>
        </Card>
      </FormPage>
    );
  }

  if (!state) {
    const inside = found !== '' && code.length === CODE_LENGTH;
    const waitingFor = !name.trim() ? nameField : !real.trim() ? realField : null;
    return (
      <FormPage title="انضمام لاعب">
        <HomeLink />
        <form
          className="join"
          onSubmit={(event) => {
            event.preventDefault();
            if (busy) return;
            if (!inside) return codeField.current?.focus();
            if (waitingFor) return waitingFor.current?.focus();
            void join();
          }}
        >
          {inside ? (
            <button
              type="button"
              className="tap join-room thump"
              aria-label={`غرفة ${found}، غيّر الرمز`}
              onClick={() => {
                setCode('');
                window.setTimeout(() => codeField.current?.focus());
              }}
            >
              <CheckIcon size={24} strokeWidth={3} className="shrink-0 text-safe" />
              <b>{found}</b>
              <span className="tnum" dir="ltr">
                {code}
              </span>
            </button>
          ) : (
            <label className="join-code">
              <span className="join-label">رمز الغرفة</span>
              <CodeCells value={code} onType={setCode} field={codeField} wrong={miss !== ''} />
              {miss && <b className="thump text-center text-danger">{miss}</b>}
            </label>
          )}
          <label>
            <span className="join-label">اسمك في اللعبة</span>
            <Input
              ref={nameField}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="الظلّ"
              maxLength={24}
              enterKeyHint="next"
              className="join-name"
            />
          </label>
          <label>
            <span className="join-label">اسمك الحقيقي</span>
            <Input
              ref={realField}
              value={real}
              onChange={(e) => setReal(e.target.value)}
              placeholder="محمد العتيبي"
              maxLength={20}
              enterKeyHint="go"
              className="join-name"
            />
          </label>
          <ErrorNote>{error}</ErrorNote>
          <Button size="lg" type="submit" disabled={busy}>
            {busy ? 'جارٍ الانضمام…' : 'انضمّ'}
          </Button>
        </form>
      </FormPage>
    );
  }

  const actions: MenuAction[] = [
    {
      label: muted ? 'تشغيل الصوت' : 'كتم الصوت',
      icon: muted ? <SoundOffIcon size={17} /> : <SoundOnIcon size={17} />,
      onClick: () => {
        setMuted(!muted);
        setMute(!muted);
      },
    },
    {
      label: 'سجل الجولات',
      icon: <HistoryIcon size={17} />,
      onClick: () => setShowHistory(true),
    },
    {
      label: 'الخروج من اللعبة',
      icon: <ExitIcon size={17} />,
      confirm: true,
      onClick: () => {
        clearSession();
        location.href = '/';
      },
    },
  ];

  return (
    <Pace value={paceOf(liveRoom ?? shown ?? state)}>
      <TeamScreen
        state={shown ?? state}
        room={room}
        teams={(liveRoom ?? room)?.teams ?? []}
        history={room?.history ?? []}
        cardEvents={room?.cardEvents ?? []}
        unmask={room?.reveal ?? null}
        flash={flash}
        reveal={reveal}
        reported={reported}
        onReport={onReport}
        locked={locked}
        onAnswer={answer}
        actions={actions}
        live={live}
        restarting={restarting}
        volatile={volatile}
      />
      {showHistory && (
        <HistoryModal
          history={room?.history ?? []}
          teamId={state.id}
          onClose={() => setShowHistory(false)}
        />
      )}
    </Pace>
  );
}

/** الشريط العلوي: من نحن، وكم لنا — في ٥٦ بكسل */
function TopBar({
  state,
  actions,
  live,
  restarting,
  volatile: unsaved,
}: {
  state: TeamState;
  actions: MenuAction[];
  live: boolean;
  /** السيرفر قال إنه يتجدّد — نشرٌ جديد، لا عطبٌ في شبكة اللاعب */
  restarting?: boolean;
  /** جهازٌ رفض حفظ الجلسة — تحديثُ الصفحة يُخرج اللاعب */
  volatile?: boolean;
}) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <PulseMark size={24} className="shrink-0 text-signal" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[17px] leading-tight font-black">{state.name}</span>
            {/* المضاعفة فعّالة: يراها صاحبها في ترويسته كما تراها القاعة على شريطه */}
            {/* نبضاتُ الجولة: تنقص مع كل لاعبٍ يسكن — ومن كانوا ثمانيةً فأقلّ لا تُرسم */}
            {(state.lives ?? 1) > 1 &&
              (state.status === 'running' || state.status === 'countdown') && (
                <LivesBar
                  lives={state.lives ?? 1}
                  fallen={state.fallen ?? []}
                  className="shrink-0"
                />
              )}
            {(state.shop.pending.double || state.doubled) && (
              <span className="shrink-0 rounded-chip px-1.5 py-px text-[11px] font-black text-gold shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-gold)_55%,transparent)]">
                ×٢
              </span>
            )}
          </div>
          {/* الانقطاع يُقال صراحةً: شاشةٌ مقطوعة تبدو سليمة، وإجاباتُها تذهب سُدىً */}
          {!live ? (
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-danger">
              <OfflineIcon size={12} />
              {restarting ? 'السيرفر يتجدّد، ثوانٍ ونعود' : 'انقطع الاتصال، يُعاد الوصل'}
            </div>
          ) : unsaved ? (
            /*
             * جهازٌ لا يخزّن (تصفّحٌ خاصّ غالباً): الوصلُ قائمٌ والجلسةُ في
             * الذاكرة، فانقطاعُ الشبكة لا يضرّ — وتحديثُ الصفحة يُخرجه. فيُقال
             * له ما يملك أن يتجنّبه، لا ما لا يفهمه.
             */
            <div className="text-[11px] font-bold text-warn">
              لا تُحدّث الصفحة، جهازك لا يحفظ الجلسة
            </div>
          ) : null}
        </div>
      </div>

      <Menu actions={actions} />
    </header>
  );
}

const OWN_CARDS = new Set<CardId>(['time', 'shield', 'revive', 'mirror']);
const OWN_NOTICE = /^(وقتك الإضافي|السماح|الإنعاش|المضاعفة)/;

function TeamScreen({
  state,
  room,
  teams,
  history,
  cardEvents,
  unmask,
  flash,
  reveal,
  reported,
  onReport,
  locked,
  onAnswer,
  actions,
  live,
  restarting,
  volatile: unsaved,
}: {
  state: TeamState;
  room: RoomState | null;
  teams: PublicTeam[];
  history: RoomResult[];
  cardEvents: CardEvent[];
  /** كشفُ الأسماء الحقيقية بعد الأوائل */
  unmask: Unmask | null;
  flash: { key: number; correct: boolean } | null;
  reveal: Reveal | null;
  reported: Set<string>;
  onReport: (questionId: string, reason: string) => void;
  locked: boolean;
  onAnswer: (choice: number) => void;
  actions: MenuAction[];
  live: boolean;
  restarting?: boolean;
  volatile?: boolean;
}) {
  const running = state.status === 'running' && !state.flatlined;
  const pace = paceOf(state);
  const shown = useSmoothTime(state.timeMs, running, pace);
  const rushing = running && !state.waiting && rushBegins(state);
  const frozen = running && state.lockedMs > 0;
  const over = state.status === 'ended' || state.flatlined;
  const phase = useEndPhase(over);
  const dying = running && shown <= 5000;

  useHeartbeat(shown, running, pace);
  useEffect(() => {
    if (rushing) {
      toast('تسارع النبض', {
        tone: 'danger',
        icon: <PulseMark size={20} />,
        note: 'وقتك ينقص أسرع',
      });
    }
  }, [rushing]);
  useFlatlineSound(state.flatlined);

  /*
   * الخروج من شاشة النهاية يمحو الجلسة: اللعبةُ انتهت، فلا معنى لأن
   * تُعيدك الصفحةُ إلى ترتيبٍ لا يتغيّر. وتحميلٌ كاملٌ لا تنقّلٌ داخليّ —
   * فتُطوى الحالة كلها طيّاً نظيفاً.
   */
  const leave = (to: string) => {
    clearSession();
    location.href = to;
  };

  const frame = (children: React.ReactNode) => (
    <div className="relative flex h-full flex-col px-3.5 pb-4">
      <TopBar
        state={state}
        actions={actions}
        live={live}
        restarting={restarting}
        volatile={unsaved}
      />
      {children}
    </div>
  );

  // انتهت اللعبة كلياً — الأوائل على المدرّج
  if (state.status === 'finished' && state.standings) {
    return frame(
      <div key="final" className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-5">
        {/* m-auto يوسّط اللوحة حين تقصر، ولا يقصّ أعلاها حين تطول */}
        <div className="m-auto w-full">
          {/* الكشفُ يصل الجوّالَ في لحظته على الشاشة: يرى كلٌّ من كان يبارزه */}
          {state.teamsCount > 1 && <PlayerCard state={state} />}
          <Standings standings={state.standings} meId={state.id} names={unmask?.names} />
          <CommentCard onSend={(payload) => ask('feedback:comment', payload)} />
          <TheEnd
            primary="العب من جديد"
            onPrimary={() => leave('/play')}
            onHome={() => leave('/')}
          />
        </div>
      </div>,
    );
  }

  /*
   * دخل والجولة جارية: ينتظر القادمة.
   *
   * قبل هذا كان الباب يُغلق في وجهه: «الجولة بدأت — انتظر القادمة» رسالةُ
   * خطأٍ على شاشة الدخول، فيظلّ يضغط «انضمّ» كلما مرّت دقيقة. والآن مجموعته
   * مسجّلةٌ يراها المنظّم، وشاشته تقول له إنه داخلٌ وإنما ينتظر — وهذا
   * الفرعُ قبل فرع الاستعداد، فعدّادُ جولةٍ ليست له لا يُعرض عليه.
   */
  if (state.waiting) {
    return frame(
      <StandBy
        state={state}
        room={room}
        teams={teams}
        history={history}
        title="انتظر الجولة القادمة"
      />,
    );
  }

  if (state.status === 'countdown') {
    /*
     * مبارزتي — متحدّياً أو متحدّى — مواجهةٌ أعلى الشاشة، وسطرُها في
     * الإشعارات يُطوى: قيل فيها أكبرَ مما يقوله السطر.
     */
    const myDuels = cardEvents.filter(
      (event) => event.kind === 'duel' && (event.by === state.name || event.on === state.name),
    );
    const notices = (state.notices ?? []).filter(
      (notice) => !OWN_NOTICE.test(notice) && (myDuels.length === 0 || !notice.includes('بارز')),
    );
    const ready = (state.effects ?? [])
      .filter((fx) => OWN_CARDS.has(fx.card))
      .map((fx) => ({ id: fx.card, short: effectText(fx).short }));
    if (state.doubled || state.shop.pending.double) ready.push({ id: 'double', short: '' });
    return frame(
      <>
        <CountdownGate ms={state.countdownMs} on />
        {myDuels.length > 0 && (
          <div className="pointer-events-none fixed inset-x-0 top-[7vh] z-[70] mx-auto grid w-full max-w-md gap-2.5 px-4">
            {myDuels.map((event, i) => (
              <DuelFaceOff
                key={`${event.by}-${event.on}`}
                event={event}
                size="phone"
                me={state.name}
                delay={i * 0.22}
              />
            ))}
          </div>
        )}
        <div className="count-foot">
          {ready.length > 0 && (
            <div className="ready-row">
              {ready.map(({ id, short }) => (
                <span key={id} className="rise-in">
                  <CardChip id={id} />
                  {short && <b className="tnum">{short}</b>}
                </span>
              ))}
            </div>
          )}
          {notices.map((notice, i) => (
            <p key={i} className="rise-in" style={{ animationDelay: `${i * 0.1}s` }}>
              {notice}
            </p>
          ))}
        </div>
      </>,
    );
  }

  if (state.status === 'lobby' || state.status === 'paused') {
    return frame(
      <StandBy
        state={state}
        room={room}
        teams={teams}
        history={history}
        paused={state.status === 'paused'}
        title="بانتظار بدء الجولة"
      />,
    );
  }

  /*
   * انتقال نهاية الجولة: ستارة قصيرة تحمل المصير بلونها ونصّها،
   * ثم تُستبدل بلوحة النتيجة — بدل أن تقفز المراجعة فجأة.
   */
  if (over && phase !== 'done') {
    const dead = state.flatlined;
    return frame(
      <>
        <Centered>
          <div className="tnum text-6xl font-black opacity-40">{formatTime(state.timeMs)}</div>
        </Centered>
        <Curtain
          mode="bloom"
          tone={dead ? 'var(--color-danger)' : 'var(--color-safe)'}
          leaving={phase === 'leaving'}
        >
          <div className="grid gap-6 text-center">
            <Lane timeMs={state.timeMs} flatlined={dead} size="md" className="monitor-lane !h-24" />
            <p
              className="thump text-5xl font-black"
              style={{ color: dead ? 'var(--color-danger)' : 'var(--color-safe)' }}
            >
              {dead ? 'توقف نبضك' : 'نبضك مستمر'}
            </p>
          </div>
        </Curtain>
      </>,
    );
  }

  /*
   * سكن نبضُك والجولةُ قائمة (نبضاتُها لم تنكسر كلها): تُشاهَد حيّة —
   * من بقي ونبضُهم، وما بقي من نبضات الجولة — حتى تنتهي فتأتي النتيجة.
   */
  if (state.flatlined && state.status !== 'ended') {
    return frame(<Spectate state={state} teams={teams} />);
  }

  // نهاية الجولة: قراءة واحدة ثم لسان واحد مفتوح
  if (over) {
    /* بين الجولتين لا ترويسة: بطاقةُ اللاعب رأسُ الصفحة، وفيها خياراته */
    return (
      <div key="round-end" className="relative flex h-full flex-col px-3.5 pb-4">
        <RoundEnd
          state={state}
          teams={teams}
          last={history[history.length - 1] ?? null}
          reported={reported}
          onReport={onReport}
          actions={actions}
          live={live}
          restarting={restarting}
        />
      </div>
    );
  }

  const beat = `${beatSeconds(shown).toFixed(2)}s`;
  // أثناء الكشف يبقى السؤال المُجاب عنه معروضاً، والجديد ينتظر دوره
  const asking = reveal?.question ?? state.question;
  const mark = (i: number) => {
    if (!reveal) return '';
    if (i === reveal.right) return 'opt-right';
    if (i === reveal.chosen) return 'opt-wrong';
    return 'opt-mute';
  };

  return frame(
    <>
      {/* الثواني الأخيرة: الشاشة كلها تُنذر — والنصّ يبقى بكامل وضوحه */}
      {dying && (
        <div
          className="alarm pointer-events-none fixed inset-0 z-20"
          style={{ '--beat': beat } as CSSProperties}
          aria-hidden="true"
        />
      )}

      {flash && (
        <div
          key={flash.key}
          className={`flash answer-edge pointer-events-none fixed inset-0 z-20 ${
            flash.correct ? 'is-right' : 'is-wrong'
          }`}
          aria-hidden="true"
        />
      )}

      <Monitor
        timeMs={state.timeMs}
        shown={shown}
        running
        dying={dying}
        note={
          flash && (
            <b
              key={flash.key}
              dir="ltr"
              className={`monitor-jolt tnum ${flash.correct ? 'is-right' : 'is-wrong'}`}
            >
              {flash.correct ? `+${state.bonus}` : `−${state.penalty}`}
            </b>
          )
        }
      >
        <StreakMeter streak={state.streak} />
        <EffectBadges effects={state.effects} size="md" />
      </Monitor>

      <div className="ask">
        {asking?.flag && <Flag key={asking.flag} code={asking.flag} className="h-[104px]" />}
        <p key={asking?.id} className={`ask-q ${sizeOf(asking?.q)}`}>
          {asking?.q}
        </p>
      </div>

      <div className="ask-options">
        {asking?.options.map((option, i) => (
          <button
            key={i}
            onClick={() => onAnswer(i)}
            disabled={locked || frozen || !!reveal}
            style={{ '--opt': `var(--color-opt-${(i % 4) + 1})` } as CSSProperties}
            className={`opt opt-mid ask-opt ${option.length > 24 ? 'is-long' : ''} ${mark(i)}`}
          >
            {option}
          </button>
        ))}
      </div>

      {/* التجميد يقفل الشاشة حتى ينقضي */}
      {frozen && <FreezeOverlay frozenBy={state.frozenBy} lockedMs={state.lockedMs} />}
      <RevivePulse at={state.revivedAt ?? null} />
    </>,
  );
}

const LONG_Q = 90;
const SHORT_Q = 46;
const sizeOf = (q = '') => (q.length > LONG_Q ? 'is-long' : q.length > SHORT_Q ? '' : 'is-short');

const STREAK = 3;

function StreakMeter({ streak }: { streak: number }) {
  const filled = streak % STREAK;
  const paid = streak > 0 && filled === 0;
  return (
    <span className="streak" aria-label={`${filled} من ${STREAK}`}>
      {Array.from({ length: STREAK }, (_, i) => (
        <i key={i} className={i < filled ? 'is-on' : ''} aria-hidden="true" />
      ))}
      <SparkIcon key={paid ? streak : 'idle'} size={20} className={paid ? 'is-paid' : ''} />
    </span>
  );
}

/**
 * الإنعاشُ حين يعمل: وميضٌ أحمر وقلبٌ ينبض وسط الشاشة لحظةً، فيعرف
 * اللاعب أن نبضه عاد ولم تنتهِ جولته. ويُرسم مرّةً لكل صعقة (at).
 */
function RevivePulse({ at }: { at: number | null }) {
  const [shown, setShown] = useState<number | null>(null);
  const seen = useRef(at);
  useEffect(() => {
    if (!at || at === seen.current) return;
    seen.current = at;
    setShown(at);
    navigator.vibrate?.([80, 60, 80]);
    const timer = setTimeout(() => setShown(null), 1600);
    return () => clearTimeout(timer);
  }, [at]);
  if (!shown) return null;
  return (
    <div
      key={shown}
      className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center gap-3"
    >
      <span className="flash absolute inset-0 bg-danger" aria-hidden="true" />
      <ReviveIcon size={96} className="thump relative text-danger" />
      <p className="thump relative text-3xl font-black">عاد نبضك</p>
    </div>
  );
}

function Spectate({ state, teams }: { state: TeamState; teams: PublicTeam[] }) {
  const alive = teams.filter((t) => !t.flatlined && !t.waiting);
  return (
    <>
      <Monitor timeMs={0} flatlined>
        <LivesBar lives={state.lives ?? 1} fallen={state.fallen ?? []} size="md" names />
      </Monitor>
      <h2 className="screen-title">توقف نبضك</h2>
      <Pulses teams={alive} meId={state.id} />
    </>
  );
}

function Pulses({ teams, meId }: { teams: PublicTeam[]; meId: string }) {
  const box = useRef<HTMLDivElement>(null);
  const byPulse = [...teams].sort(
    (a, b) => Number(a.flatlined) - Number(b.flatlined) || b.timeMs - a.timeMs,
  );
  useReorderSlide(box, byPulse.map((team) => team.id).join());
  if (teams.length < 1) return null;

  return (
    <div ref={box} className="pulses">
      {byPulse.map((team) => (
        <div
          key={team.id}
          data-row={team.id}
          className={`pulse-row ${team.id === meId ? 'is-me' : ''} ${
            team.locked && !team.flatlined ? 'frosted' : ''
          }`}
        >
          <b className="pulse-name">{team.name}</b>
          <Lane
            timeMs={team.timeMs}
            flatlined={team.flatlined}
            size="sm"
            className="lane-bare h-9 min-w-0 flex-1"
          />
          <span className="tnum pulse-time">{formatTime(team.timeMs)}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * بين الجولتين: بطاقةُ اللاعب أعلى الصفحة بدل الترويسة، ثم الألسنة —
 * البطاقات (وتحتها نبضُ الجميع) أو الترتيب أو المراجعة. ولا يُكرَّر رقمٌ
 * في موضعين: ما في بطاقة اللاعب لا يُعاد تحتها.
 */
function RoundEnd({
  state,
  teams,
  last,
  reported,
  onReport,
  actions,
  live,
  restarting,
}: {
  state: TeamState;
  teams: PublicTeam[];
  last: RoomResult | null;
  reported: Set<string>;
  onReport: (questionId: string, reason: string) => void;
  actions: MenuAction[];
  live: boolean;
  restarting?: boolean;
}) {
  const [tab, setTab] = useState<'cards' | 'ranking' | 'review'>('cards');
  const reviewCount = state.review?.length ?? 0;
  /* أوّلُ استراحةٍ يراها اللاعب: جولةٌ تعريفية قصيرة فوق الواجهة نفسها */
  const [touring, setTouring] = useState(() => !tourSeen() && state.shop.open);

  /*
   * صفحةٌ واحدة تجري كلها: كان الرأس والتبويبان ثابتين ولا يجري إلا ما
   * تحتهما، فيقرأ اللاعب أسئلته في نافذةٍ ضيّقة. فصار المجرى واحداً من
   * أعلى البطاقة إلى آخر صفّ.
   */
  return (
    <div className="-mx-3.5 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-3.5 pt-3.5 pb-4">
      <PlayerCard
        state={state}
        menu={<Menu actions={actions} />}
        live={live}
        restarting={restarting}
        note={roundNote(state)}
        duels={state.roundDuels.map((duel) => ({
          text: duelLine(duel),
          mine: duel.mine,
          theirs: duel.theirs,
        }))}
      />
      <BreakTimer ms={state.breakMs ?? 0} />

      <PulseTabs
        label="بين الجولتين"
        value={tab}
        onPick={setTab}
        className="round-tabs"
        tabs={[
          { id: 'cards', label: 'البطاقات' },
          { id: 'ranking', label: 'الترتيب' },
          { id: 'review', label: 'المراجعة', count: `${state.correct}/${reviewCount}` },
        ]}
      />

      <div className="round-body">
        {tab === 'ranking' ? (
          <Ranking teams={teams} meId={state.id} last={last} />
        ) : tab === 'cards' ? (
          <Shop shop={state.shop} />
        ) : (
          <ReviewList review={state.review ?? []} reported={reported} onReport={onReport} />
        )}
      </div>

      {touring && (
        <Tour
          steps={TOUR}
          onDone={() => {
            setTouring(false);
            setTab('cards');
          }}
        />
      )}
    </div>
  );
}

const TOUR: TourStep[] = [
  {
    target: 'score',
    title: 'نقاطك',
    body: 'عليها الترتيب: نقطة لكل إجابة صحيحة، وزيادة لمن بقي نبضه أطول.',
  },
  {
    target: 'sparks',
    title: 'شراراتك',
    body: 'تشتري بها البطاقات: ٣ لكل جولة، و٢ لكل ٣ إجابات صحيحة متتالية.',
  },
  {
    target: 'shop',
    title: 'البطاقات',
    body: 'لمسة تشتري، ولمسة ثانية تتراجع، والضغط المطوّل يشرح.',
  },
];

/* ما سُرق في المبارزة: «نقطة» و«نقطتين» و«٧ نقاط» */
const STOLEN = { one: 'نقطة', two: 'نقطتين', few: 'نقاط', many: 'نقطة' };

/** سطرُ المبارزة كما يقرؤه طرفُه: المتحدّي غلب أو لم يغلب، والخصمُ صدّ أو سُرق منه */
function duelLine(duel: TeamState['roundDuels'][number]) {
  const pts = Math.abs(duel.points ?? 0);
  if (duel.challenger) {
    if (duel.won) return `غلبتَ ${duel.rival} وسرقت ${countOf(pts, STOLEN)}`;
    return duel.won === null ? `تعادلتَ مع ${duel.rival}، لا سرقة` : `لم تغلب ${duel.rival}`;
  }
  if (duel.won === false) return `${duel.rival} غلبك وسرق ${countOf(pts, STOLEN)}`;
  return `صددتَ مبارزة ${duel.rival}`;
}

function StandBy({
  state,
  room,
  teams,
  history,
  title,
  paused,
}: {
  state: TeamState;
  room: RoomState | null;
  teams: PublicTeam[];
  history: RoomResult[];
  title: string;
  paused?: boolean;
}) {
  if (paused) {
    return (
      <>
        <Monitor timeMs={state.timeMs} />
        <div className="flex flex-1 items-center justify-center pb-16">
          <PausedMark />
        </div>
      </>
    );
  }

  if (history.length === 0 && !state.waiting) {
    return <Lobby state={state} teams={teams} room={room} title={title} />;
  }

  const ready = state.shop.cards.filter((card) => state.shop.pending[card.id]);
  const playing = teams.filter((team) => !team.waiting);

  return (
    <div className="-mx-3.5 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-3.5 pb-4">
      <Monitor timeMs={state.timeMs} />
      <h2 className="screen-title">{title}</h2>
      {ready.length > 0 && (
        <div className="ready-row">
          {ready.map((card) => (
            <span key={card.id}>
              <CardChip id={card.id} />
            </span>
          ))}
        </div>
      )}
      {state.waiting ? (
        <Pulses teams={playing} meId={state.id} />
      ) : (
        <>
          <PlayerCard state={state} />
          <div className="mt-4">
            <Ranking teams={teams} meId={state.id} />
          </div>
        </>
      )}
    </div>
  );
}

/**
 * سطرُ الحساب تحت نقاط الجولة: «٤ × ٢ = ٨» للمضاعفة، و«+٥ مبارزة» لمن
 * غلب، و«المضاعفة احترقت» لمن راهن وسكن نبضه — فيعرف لماذا صفر.
 * أرقامٌ غربية كجيرانها في البلاطة — والمزجُ في سطرٍ واحد يُتعتع.
 */
function roundNote(state: TeamState) {
  const d = state.roundDuelPoints;
  const duel = d > 0 ? ` + ${d}` : d < 0 ? ` − ${-d}` : '';
  if (state.roundDoubled && state.roundBase !== null) {
    return `${state.roundBase} × 2${duel} = ${state.roundPoints}`;
  }
  if (duel && state.roundPoints !== null) {
    return `${state.roundPoints - d}${duel} مبارزة`;
  }
  return undefined;
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 items-center justify-center px-6">{children}</div>;
}

/**
 * السيرفر يبثّ كل 250 مللي — نُكمل بينها محلياً حتى يبدو العداد سلساً،
 * مع تصحيح فوري كلما وصلت قيمة جديدة من السيرفر.
 */
function useSmoothTime(serverMs: number, running: boolean, pace: number) {
  const [shown, setShown] = useState(serverMs);
  const anchor = useRef({ ms: serverMs, at: performance.now() });
  const speed = useRef(pace);
  speed.current = pace;

  useEffect(() => {
    anchor.current = { ms: serverMs, at: performance.now() };
  }, [serverMs]);

  useEffect(() => {
    if (!running) return setShown(serverMs);
    let frame = 0;
    // العدّاد يعرض أعشار الثانية، فإعادة الرسم عشر مرات في الثانية تكفي —
    // والمجرى يتولّى سلاسته بنفسه على مستوى الإطار
    const loop = () => {
      const { ms, at } = anchor.current;
      const next = Math.max(0, ms - (performance.now() - at) * speed.current);
      setShown((prev) => (Math.round(prev / 100) === Math.round(next / 100) ? prev : next));
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  return shown;
}

/** نبضة مسموعة تتبع الإيقاع نفسه الذي يجري به المخطّط */
function useHeartbeat(shown: number, running: boolean, pace: number) {
  const last = useRef(0);
  useEffect(() => {
    if (!running) return;
    const interval = (beatSeconds(shown) * 1000) / pace;
    const now = performance.now();
    if (now - last.current >= interval) {
      last.current = now;
      playBeat();
    }
  }, [shown, running, pace]);
}

/** ثلاث مراحل بعد انتهاء الجولة: الستارة تُطبق، ثم تُقصّ وتنفرج، ثم النتيجة */
const CURTAIN_HOLD_MS = 900;

function useEndPhase(over: boolean) {
  const [phase, setPhase] = useState<'live' | 'fading' | 'leaving' | 'done'>('live');

  useEffect(() => {
    if (!over) return setPhase('live');
    setPhase('fading');
    const cut = setTimeout(() => setPhase('leaving'), CURTAIN_HOLD_MS);
    const done = setTimeout(() => setPhase('done'), CURTAIN_HOLD_MS + CURTAIN_OUT_MS);
    return () => {
      clearTimeout(cut);
      clearTimeout(done);
    };
  }, [over]);

  return phase;
}

/*
 * صوتُ السكون يُقال مرّةً في كل جولة لا مرّةً في العمر.
 *
 * كانت الرايةُ تُرفع عند أول توقّفٍ ولا تُنزَّل أبداً، فيسمع اللاعب الصفير
 * في جولته الأولى ثم لا يسمعه بقيّة المسابقة — والغياب يُقرأ عطلاً. وهي
 * تُنزَّل حين يعود النبض: بدءُ الجولة يردّ flatlined إلى false.
 */
function useFlatlineSound(flatlined: boolean) {
  const played = useRef(false);
  useEffect(() => {
    if (!flatlined) {
      played.current = false;
      return;
    }
    if (played.current) return;
    played.current = true;
    playFlatline();
    navigator.vibrate?.([200, 80, 400]);
  }, [flatlined]);
}

/**
 * يُبقي الشاشة مضاءةً ما دام on (Screen Wake Lock).
 *
 * والقفلُ يسقط وحده إذا غابت الصفحة، فيُطلب من جديد عند عودتها. وعلى
 * جهازٍ لا يدعمه (iOS قبل 16.4) لا شيء يُكسر — يبقى التنبيه المكتوب.
 */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const take = async () => {
      if (done || document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (done) void lock.release();
      } catch {
        /* رفضه المتصفح (بطّاريةٌ منخفضة مثلاً) — فالتنبيه وحده */
      }
    };
    void take();
    document.addEventListener('visibilitychange', take);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', take);
      void lock?.release();
    };
  }, [on]);
}

/**
 * ترتيبُ نقاط الفوز: من الأول إلى الأخير، والمتساويان في مركزٍ واحد،
 * وصفُّك مُضاءٌ فيه. هو الجواب الواضح عن «أين أنا؟» — والعدّادات تقول
 * من صمد في الجولة، أما هذا فيقول من يتقدّم في اللعبة.
 */
function Ranking({
  teams,
  meId,
  last,
}: {
  teams: PublicTeam[];
  meId: string;
  last?: RoomResult | null;
}) {
  const sorted = [...teams]
    .filter((t) => !t.waiting)
    .sort((a, b) => b.score - a.score || (b.totalCorrect ?? 0) - (a.totalCorrect ?? 0));
  if (sorted.length === 0) return null;
  return (
    <section className="pulses">
      {sorted.map((team, i) => {
        const mine = team.id === meId;
        const rank = team.rank ?? i + 1;
        const gained = last?.awards.find((a) => a.teamId === team.id)?.points;
        return (
          <div key={team.id} className={`pulse-row rank-row ${mine ? 'is-me' : ''}`}>
            <span className={`tnum rank-n ${rank === 1 ? 'is-first' : ''}`}>
              {rank === 1 ? <CrownIcon size={20} /> : rank}
            </span>
            <b className="pulse-name">{team.name}</b>
            {last ? (
              <Lane
                timeMs={team.timeMs}
                flatlined={team.flatlined}
                size="sm"
                className="lane-bare h-8 min-w-0 flex-1"
              />
            ) : (
              <span className="flex-1" />
            )}
            <span dir="ltr" className="tnum rank-plus">
              {gained ? `+${gained}` : ''}
            </span>
            <b className="tnum rank-score">{team.score}</b>
          </div>
        );
      })}
    </section>
  );
}
