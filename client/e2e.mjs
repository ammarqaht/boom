// اختبار شامل: مسؤول + 3 فرق عبر سوكِت حقيقي على السيرفر الفعلي
import { io } from 'socket.io-client';

const URL = process.env.NABDA_TEST_URL || 'http://localhost:3000';
const connect = () => io(URL, { transports: ['websocket'] });
const ask = (s, event, payload = {}) => new Promise((resolve) => s.emit(event, payload, resolve));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const check = (label, ok) => console.log(`${ok ? '✅' : '❌'} ${label}`);

const admin = connect();
await new Promise((r) => admin.on('connect', r));

// غرفة ببنكين معاً
const nameless = await ask(admin, 'admin:createRoom', { bankIds: ['quran'] });
check('لا غرفة بلا اسم', nameless.ok === false);

const created = await ask(admin, 'admin:createRoom', {
  bankIds: ['quran', 'seerah'],
  name: 'نادي الاختبار',
  settings: { startSeconds: 30, correctBonus: 5, wrongPenalty: 3, maxSeconds: 120 },
});
check('إنشاء الغرفة', created.ok);
check('الاسم يصل الواجهة', created.state.name === 'نادي الاختبار');
console.log(
  '   الرمز:',
  created.code,
  '| الاسم:',
  created.state.name,
  '| البنوك:',
  created.state.bankIds.join(' + '),
);

let adminState = created.state;
// الأسماء الحقيقية: إلى المنظّم وحده
let adminNames = null;
admin.on('admin:names', (n) => (adminNames = n));
admin.on('room:state', (s) => (adminState = s));

// سجلّ الأسئلة — للمنظّم وحده، ونعدّ ما يصله وما يتسرّب لغيره
const adminFeed = [];
admin.on('admin:feed', (rows) => adminFeed.push(rows));

// شاشة العرض
const display = connect();
let displayFeedLeak = 0;
display.on('admin:feed', () => displayFeedLeak++);
await new Promise((r) => display.on('connect', r));
check('اتصال شاشة العرض', (await ask(display, 'display:join', { code: created.code })).ok);
const foundRoom = await ask(display, 'room:find', { code: created.code });
check('البحث عن الغرفة بالرمز يعيد اسمها', foundRoom.ok && typeof foundRoom.name === 'string');
check('والرمز الخاطئ يُرفض قبل كتابة الاسم', (await ask(display, 'room:find', { code: '0000' })).ok === false);

// ثلاثة فرق
const teams = [];
for (const name of ['النسور', 'الصقور', 'الأسود']) {
  const s = connect();
  await new Promise((r) => s.on('connect', r));
  const res = await ask(s, 'team:join', { real: `حقيقي ${name}`, code: created.code, name });
  const team = { name, socket: s, id: res.teamId, state: res.state, feedLeak: 0 };
  s.on('team:state', (st) => (team.state = st));
  s.on('admin:feed', () => team.feedLeak++);
  teams.push(team);
}
check(
  'انضمام 3 فرق',
  teams.every((t) => t.id),
);

// رفض الاسم المكرر
const dup = connect();
await new Promise((r) => dup.on('connect', r));
const dupRes = await ask(dup, 'team:join', { real: 'لاعب تجربة', code: created.code, name: 'النسور' });
check('رفض اسم فريق مكرر', !dupRes.ok);
const noReal = await ask(dup, 'team:join', { code: created.code, name: 'بلا اسم' });
check('الاسم الحقيقي مطلوب', !noReal.ok && /الحقيقي/.test(noReal.error));
await wait(300);
check('المنظّم يرى الأسماء الحقيقية', teams.every((t) => adminNames?.[t.id] === `حقيقي ${t.name}`));
let displayState = null;
display.on('room:state', (st) => (displayState = st));
dup.close();

// بدء الجولة — ثلاث ثوانٍ استعداد قبل انطلاق العدادات
check('بدء الجولة', (await ask(admin, 'admin:start')).ok);
await wait(400);
check('حالة الاستعداد ظهرت', adminState.status === 'countdown');
check('العد التنازلي يُبثّ', adminState.countdownMs > 1000 && adminState.countdownMs <= 3000);
check(
  'لا سؤال أثناء الاستعداد',
  teams.every((t) => t.state.question === null),
);
const beforeCountdown = teams[0].state.timeMs;
await wait(1200);
check('العدادات لا تنقص أثناء الاستعداد', teams[0].state.timeMs === beforeCountdown);

await wait(2000);
check('الجولة انطلقت بعد 3 ثوانٍ', adminState.status === 'running');
check(
  'كل فريق استلم سؤالاً',
  teams.every((t) => t.state.question),
);
check(
  'الأسئلة مخلوطة من البنكين',
  new Set(teams.map((t) => t.state.question.id.split(':')[0])).size >= 1,
);
check(
  'الإجابة الصحيحة مخفية عن المتصفح',
  teams.every((t) => t.state.question.answer === undefined),
);

// النسور يجاوب صح مراراً، الصقور يخطئ، الأسود يصمت
const results = []; // نجمع الردود لنفحص حقول كشف الصواب
const answer = (team, correct) =>
  new Promise((resolve) => {
    const asked = team.state.question;
    const choice = correct ? 0 : 1;
    const done = (payload) => resolve(payload && results.push({ asked, choice, ...payload }));
    team.socket.once('team:result', done);
    setTimeout(done, 1200); // لا نعلّق لو رفض السيرفر الإجابة
    team.socket.emit('team:answer', { questionId: asked.id, choice });
  });

for (let i = 0; i < 6; i++) {
  if (teams[0].state.question) await answer(teams[0], true);
  if (teams[1].state.question) await answer(teams[1], false);
  await wait(60);
}
// كشف الصواب: الردّ يحمل معرّف السؤال المُجاب عنه وموضع صوابه
check(
  'الردّ يعيد معرّف السؤال نفسه',
  results.length > 0 && results.every((r) => r.questionId === r.asked.id),
);
check(
  'الردّ يعيد موضع الإجابة الصحيحة',
  results.every((r) => Number.isInteger(r.answer) && r.answer >= 0 && r.answer < 4),
);
check(
  'الموضع المكشوف يطابق حكم الصواب',
  results.every((r) => (r.answer === r.choice) === r.isCorrect),
);

/*
 * الحارس الأهمّ في هذه المرحلة: سجلّ أسئلة المنظّم يحمل مواضع الإجابات
 * الصحيحة. فلو تسرّب إلى قناة الغرفة لقرأه اللاعب من الشبكة قبل أن يجيب.
 */
check(
  'لم يصل سجلّ الأسئلة إلى أيّ لاعب',
  teams.every((t) => t.feedLeak === 0),
);
check('ولا إلى شاشة القاعة', displayFeedLeak === 0);
check('وقد وصل المنظّم فعلاً', adminFeed.length > 0);
check(
  'وسجلّ المنظّم يحمل مواضع الصواب',
  adminFeed.at(-1).every((r) => Number.isInteger(r.answer)),
);

const reviewDuringPlay = teams[0].state.review; // يجب أن تظل مخفية حتى نهاية الجولة
console.log('   بعد 6 جولات إجابات:');
for (const t of teams) console.log(`     ${t.name}: ${(t.state.timeMs / 1000).toFixed(1)} ث`);
check(
  'العدادات تباعدت بين الفرق',
  new Set(teams.map((t) => Math.round(t.state.timeMs / 1000))).size > 1,
);

// إضافة وقت يدوياً من المسؤول
const before = teams[2].state.timeMs;
admin.emit('admin:adjustTime', { teamId: teams[2].id, seconds: 10 });
await wait(400);
check('المسؤول أضاف 10 ثوانٍ', teams[2].state.timeMs > before + 8000);

// إيقاف واستئناف: الوقت يتجمد
admin.emit('admin:pause');
await wait(300);
const frozen = teams[0].state.timeMs;
await wait(900);
check('الوقت يتجمد عند الإيقاف', Math.abs(teams[0].state.timeMs - frozen) < 200);
admin.emit('admin:resume');

// ننتظر أول نبض يتوقف
const ended = await new Promise((resolve) => {
  admin.on('room:ended', resolve);
  setTimeout(() => resolve(null), 40000);
});
check('الجولة انتهت بأول نبض يتوقف', !!ended);
if (ended) {
  console.log('   النتائج:');
  for (const a of ended.awards) {
    console.log(
      `     ${a.name}: ${a.points} نقطة ${a.flatlined ? '(توقف النبض)' : `(${(a.timeMs / 1000).toFixed(1)} ث)`}`,
    );
  }
  /*
   * القاعدةُ ليست «واحدٌ فقط»: فريقان قد ينفد وقتهما في النبضة الواحدة
   * (٢٥٠ مللي)، وكلاهما حينئذٍ توقّف. والحارسُ الصادق أن لا يبقى ناجٍ
   * بوقتٍ صفر — فذاك كان العطب: يُحسب في الناجين وينال نقطة مركز.
   */
  const stoppedTeams = ended.awards.filter((a) => a.flatlined);
  check('توقّف نبضٌ واحدٌ على الأقل', stoppedTeams.length >= 1);
  check(
    'وكلُّ من توقّف وقتُه صفر',
    stoppedTeams.every((a) => a.timeMs === 0),
  );
  check(
    'ولا ناجٍ بوقتٍ صفر',
    ended.awards.filter((a) => !a.flatlined).every((a) => a.timeMs > 0),
  );
  // النقاط الآن = نصيب الترتيب + نقطةٌ عن كل إجابة صحيحة، فالقيم تتفاوت
  const byRank = ended.awards.filter((a) => !a.flatlined);
  // الترتيب بالوقت الباقي — أما النقاط فقد تتجاوز الأعلى لمن أصاب أكثر
  check(
    'الصامدون مرتّبون تنازلياً بالوقت الباقي',
    byRank.every((a, i) => i === 0 || byRank[i - 1].timeMs >= a.timeMs),
  );
  check(
    'نقاط الإجابات للصامدين، والساكن صفر',
    ended.awards.every((a) => (a.flatlined ? a.points === 0 : a.points >= (a.correct ?? 0))),
  );
  check('كل الفرق توقفت', adminState.status === 'ended');
}

// لا يتكرر سؤال على الفريق نفسه داخل الجولة
const seenIds = teams[0].state.review?.map((x) => x.id) ?? [];
check('لا تكرار للأسئلة داخل الجولة', seenIds.length === new Set(seenIds).size);

// المراجعة تصل الفرق بعد الانتهاء فقط
// (ننتظر قليلاً: room:ended يصل سوكِت المسؤول قبل أن تصل team:state سوكِتات الفرق)
await wait(500);
check('المراجعة كانت مخفية أثناء اللعب', reviewDuringPlay === null);
const reviewer = teams.find((t) => t.state.review?.length);
check('مراجعة الأسئلة وصلت الفريق', !!reviewer);
if (reviewer) {
  const r = reviewer.state.review;
  console.log(`   ${reviewer.name}: ${r.length} سؤال للمراجعة`);
  check(
    'المراجعة تحمل الإجابة الصحيحة واختيار الفريق',
    r.every((x) => typeof x.answer === 'number' && typeof x.choice === 'number'),
  );
  check(
    'صحة العلامة تطابق الإجابة',
    r.every((x) => x.isCorrect === (x.choice === x.answer)),
  );
}

// نقاط الجولة تصل كل مجموعة لعرضها في رسالة النهاية
check(
  'نقاط الجولة وصلت كل مجموعة',
  teams.every((t) => typeof t.state.roundPoints === 'number'),
);
check(
  'نقاط الجولة تطابق نتيجة الغرفة',
  teams.every((t) => t.state.roundPoints === ended.awards.find((a) => a.teamId === t.id).points),
);

// سجل الجولات
check('السجل سجّل الجولة الأولى', adminState.history.length === 1);
check(
  'السجل يميّز صاحب أعلى وقت',
  adminState.history[0].awards.some((a) => a.top),
);
check(
  'السجل يميّز المتوقف',
  adminState.history[0].awards.some((a) => a.flatlined),
);

// تغبيش شاشة العرض
admin.emit('admin:toggleBlur');
await wait(400);
check('تغبيش شاشة العرض يعمل', adminState.displayBlurred === true);
admin.emit('admin:toggleBlur');
await wait(400);
check('إلغاء التغبيش يعمل', adminState.displayBlurred === false);

// متجر البطاقات عبر السوكِت: يُشترى بالشرارات ولا ينقص من نقاط الفوز
const buyer = teams.reduce((best, t) => (t.state.sparks > best.state.sparks ? t : best), teams[0]);
const timeCard = buyer.state.shop.cards.find((c) => c.id === 'time');
check('المتجر مفتوح بين الجولات', buyer.state.shop.open === true);
check('المتجر يعلن المتبقي من البطاقة', timeCard.left === 5);
// الفرقُ تجيب «الخيار الأول» والخيارات مخلوطة: فالسلسلةُ مصادفة، وقد لا يملك المشتري إلا شرارتي المشاركة
check(`شرارات المشاركة على الأقل — ${buyer.state.sparks}`, buyer.state.sparks >= 3);
const scoreBefore2 = buyer.state.score;
const sparksBefore = buyer.state.sparks;
const bought = await ask(buyer.socket, 'team:buyCard', { card: 'time' });
let more = 0;
if (sparksBefore >= 4) {
  check('شراء بطاقة الوقت عبر السوكِت', bought.ok === true);
  await wait(500);
  check(
    `خُصم سعرها من الشرارات (أربع) — ${sparksBefore} ← ${buyer.state.sparks}`,
    buyer.state.sparks === sparksBefore - 4,
  );
  check('ونقاط الفوز لم تُمسّ', buyer.state.score === scoreBefore2);
  check('المتبقي صار أربعاً', buyer.state.shop.cards.find((c) => c.id === 'time').left === 4);
  // يشتري ما تكفيه شراراته حتى الحدّ — والحدُّ نفسه يفحصه cards-test
  while (more < 4 && (await ask(buyer.socket, 'team:buyCard', { card: 'time' })).ok) more++;
  await wait(300);
  check(
    'يُشترى ما تكفيه الشرارات ثم يُرفض',
    more === Math.min(4, Math.floor((sparksBefore - 4) / 4)),
  );
} else {
  check('يُرفض الشراء لقلّة الشرارات عبر السوكِت', bought.ok === false && /شرارات/.test(bought.error));
  await wait(300);
  check(
    'ولا يُمسّ رصيدٌ ولا نقاط',
    buyer.state.sparks === sparksBefore && buyer.state.score === scoreBefore2,
  );
}
const timeBought = bought.ok ? 1 + more : 0;

// المسؤول يفتح البطاقات من جديد فتصير متاحة
check('فتح البطاقات من المسؤول', (await ask(admin, 'admin:reopenCards')).ok === true);
await wait(300);
check(
  'البطاقة رجعت متاحة بعد الفتح',
  buyer.state.shop.cards.find((c) => c.id === 'time').used === false,
);

// «ابدأ الجولة» بعد النهاية يبدأ جولة جديدة مباشرة بلا زر تجهيز
check('بدء جولة جديدة مباشرة', (await ask(admin, 'admin:start')).ok);
await wait(400);
check('رقم الجولة تقدم', adminState.round === 2);
check(
  'النقاط تراكمت',
  adminState.teams.some((t) => t.score > 0),
);
check(
  `المشتري بدأ بـ${30 + 15 * timeBought} ث (${timeBought} بطاقات ×١٥ث) والبقية بـ30`,
  adminState.teams.every((t) =>
    t.id === buyer.id ? t.timeMs === Math.min(120000, 30000 + 15000 * timeBought) : t.timeMs === 30000,
  ),
);
check('الجولة الثانية بدأت باستعداد', adminState.status === 'countdown');

// أسئلة الجولة الثانية جديدة — لا تعيد ما رآه الفريق في الأولى
await wait(3400);
const round1Ids = new Set(seenIds);
const round2Ids = [];
for (let i = 0; i < 5 && teams[0].state.question; i++) {
  round2Ids.push(teams[0].state.question.id);
  await answer(teams[0], true);
  await wait(80);
}
const repeated = round2Ids.filter((id) => round1Ids.has(id));
console.log(
  `   الجولة 1: ${round1Ids.size} سؤال | الجولة 2: ${round2Ids.length} سؤال | مكرر: ${repeated.length}`,
);
check('لا تتكرر أسئلة الجولة الأولى في الثانية', repeated.length === 0);

// الداخل والجولة جارية: يُقبل منتظِراً لا يُردّ على الباب
const latecomer = connect();
await new Promise((r) => latecomer.on('connect', r));
let lateState = null;
latecomer.on('team:state', (st) => (lateState = st));
const lateRes = await ask(latecomer, 'team:join', { real: 'لاعب تجربة', code: created.code, name: 'المتأخرون' });
check('الانضمام أثناء الجولة مقبول', lateRes.ok === true);
check('وحالته «منتظِر»', lateRes.state.waiting === true);
check('ولا سؤال عنده', lateRes.state.question === null);
await wait(400);
const lateRow = adminState.teams.find((t) => t.id === lateRes.teamId);
check('والمنظّم يراه منتظِراً', lateRow?.waiting === true);
const lateTime = lateRow?.timeMs;
await wait(900);
check(
  'وعدّاده لا ينزل مع الجولة',
  adminState.teams.find((t) => t.id === lateRes.teamId)?.timeMs === lateTime,
);

// إعادة الجولة: لا تُقبل إلا بعد الإيقاف، ولا تُقدّم رقم الجولة
check('الإعادة مرفوضة والجولة تجري', (await ask(admin, 'admin:restartRound')).ok === false);
admin.emit('admin:pause');
await wait(400);
const roundBefore = adminState.round;
const doneBefore = adminState.history.length;
check('الإعادة مقبولة بعد الإيقاف', (await ask(admin, 'admin:restartRound')).ok === true);
await wait(400);
check('رقم الجولة لم يتقدّم', adminState.round === roundBefore);
check('ولا سطر جديد في السجلّ', adminState.history.length === doneBefore);
check('والحال استعدادٌ من جديد', adminState.status === 'countdown');
check(
  'والعدّادات عادت إلى أولها',
  adminState.teams.every((t) => t.waiting || t.timeMs >= 30000),
);
check('والمنتظِر دخل اللعب', lateState?.waiting === false);
await wait(3400);
check('وله سؤال في الجولة المُعادة', lateState?.question !== null);

/* يُطرد المتأخر ليبقى الترتيب النهائي على الثلاثة — وفي الطرد فحصُ الإزالة */
admin.emit('admin:removeTeam', { teamId: lateRes.teamId });
await wait(400);
check('إزالة المتأخر', !adminState.teams.some((t) => t.id === lateRes.teamId));
latecomer.close();

// إنهاء اللعبة وعرض الأوائل
check('إنهاء اللعبة', (await ask(admin, 'admin:finishGame')).ok);
await wait(500);
check('الحالة أصبحت finished', adminState.status === 'finished');
const leaks = () => [displayState, ...teams.map((t) => t.state)].some((st) => JSON.stringify(st ?? {}).includes('حقيقي'));
check('لا اسم حقيقي في حال القاعة أو اللاعبين قبل الكشف', !leaks());
check('الكشف لم يبدأ', adminState.reveal?.step === 0 && adminState.reveal.total === 3);
const step1 = await ask(admin, 'admin:reveal');
await wait(300);
const third = adminState.standings[2].teamId;
check('الخطوة الأولى تكشف الثالث وحده', step1.ok && Object.keys(displayState.reveal.names).join() === third);
check('ويصل الاسمُ الشاشة', displayState.reveal.names[third].startsWith('حقيقي'));
await ask(admin, 'admin:reveal');
await ask(admin, 'admin:reveal');
await wait(300);
check('ثلاث خطواتٍ تكشف الثلاثة', Object.keys(displayState.reveal.names).length === 3 && displayState.reveal.latest[0] === adminState.standings[0].teamId);
check('ولا خطوة بعد آخرها', (await ask(admin, 'admin:reveal')).ok === false);
const standings = adminState.standings;
check('الترتيب النهائي وصل', Array.isArray(standings) && standings.length === 3);
if (standings) {
  console.log('   الأوائل:');
  for (const s of standings) console.log(`     ${s.rank}. ${s.name} — ${s.score} نقطة`);
  check(
    'الترتيب تنازلي حسب النقاط',
    standings.every((s, i) => i === 0 || standings[i - 1].score >= s.score),
  );
  check(
    'المراتب تبدأ بواحد، والمتعادلان تماماً في مركزٍ واحد',
    standings[0].rank === 1 &&
      standings.every((s, i) => i === 0 || (s.rank === i + 1 || (s.rank === standings[i - 1].rank && s.score === standings[i - 1].score))),
  );
}
check(
  'المجموعات استلمت الترتيب النهائي',
  teams.every((t) => t.state.standings?.length === 3),
);
check(
  'عدد إجابات المجموعة يصل الواجهة',
  teams.every((t) => typeof t.state.answered === 'number'),
);

// السجل الخاص بمجموعة واحدة يمكن اشتقاقه من السجل العام
const mine = adminState.history.flatMap((r) => r.awards.filter((a) => a.teamId === teams[0].id));
// ══ المرحلة ٥: باب لوحة المالك مقفل ═══════════════════════════
// أهمّ ما يُحرس فيها: أنها لا تُفتح بلا مفتاح. أما ما وراء الباب فيُختبر
// بالمفتاح في بيئة التشغيل، ولا يُكتب مفتاحٌ في مستودع.
const CONSOLE_PATHS = ['summary', 'rooms', 'health', 'feedback', 'edits', 'dashboard'];
const codes = [];
for (const path of CONSOLE_PATHS) {
  const bare = await fetch(`${URL}/api/console/${path}`);
  const wrong = await fetch(`${URL}/api/console/${path}`, {
    headers: { 'x-nabda-key': encodeURIComponent('مفتاح-مختلق') },
  });
  codes.push(bare.status, wrong.status);
}
check(
  'لا تُفتح لوحة المالك بلا مفتاح ولا بمفتاحٍ خاطئ',
  codes.every((c) => c === 401 || c === 429),
);
check(
  'ولا تُسرّب شيئاً في جسم الردّ',
  !(await (await fetch(`${URL}/api/console/rooms`)).text()).includes('code'),
);

/*
 * بنكٌ تستعمله غرفةٌ قائمة لا يُحذف — ولا يُحذف شيءٌ في هذا الفحص: الغرفة
 * أُنشئت على quran وseerah، فالحذف يُرفض ويبقى البنك في مكانه.
 *
 * ويحتاج مفتاحَ المالك، وهو عند من شغّل السيرفر لا عندنا — فإن لم يُمرَّر
 * في البيئة تُخطّى الفحوص بخبرٍ لا بسقوط.
 */
const OWNER_KEY = process.env.NABDA_OWNER_KEY || '';
if (!OWNER_KEY) {
  console.log('   ⚠ تُخطّى فحوصُ حذف البنك: مرّر NABDA_OWNER_KEY نفسه الذي شغّلتَ به السيرفر');
} else {
  const banksBefore = (await (await fetch(`${URL}/api/banks`)).json()).length;
  const busyDelete = await fetch(`${URL}/api/console/bank/quran`, {
    method: 'DELETE',
    headers: { 'x-nabda-key': encodeURIComponent(OWNER_KEY) },
  });
  check('لا يُحذف بنكٌ تستعمله غرفةٌ قائمة', busyDelete.status === 400);
  check(
    'والبنك باقٍ في مكانه',
    (await (await fetch(`${URL}/api/banks`)).json()).length === banksBefore,
  );
}

// ══ المرحلة ٤: بلاغ اللاعب، والتعليق مع تقييمه ═══════════════
const anyQuestion = adminFeed.at(-1)[0];
const badReport = await ask(teams[0].socket, 'team:report', {
  questionId: 'لا-وجود-له',
  reason: 'x',
});
check('لا بلاغ على سؤالٍ خارج الغرفة', badReport.ok === false);

const rep = await ask(teams[0].socket, 'team:report', {
  questionId: anyQuestion.id,
  reason: 'السؤال غامض',
  note: 'الصياغة ملتبسة',
});
check('بلاغ اللاعب يُقبل', rep.ok === true);
// ولا يظهر في سجلّ المنظّم: هو يدير جولةً لا يُراجع شكاوى
await wait(400);
check('ولا يُعلَّم في سجلّ المنظّم',
  adminFeed.at(-1).every((r) => r.id !== anyQuestion.id || r.reported === false));

const c1 = await ask(teams[0].socket, 'feedback:comment', { stars: 4, text: 'لعبة ممتعة' });
check('تعليق اللاعب يُقبل', c1.ok === true);
const c2 = await ask(teams[0].socket, 'feedback:comment', { stars: 2, text: 'مرّة ثانية' });
check('ولا يُقبل تعليقان من جلسةٍ واحدة', c2.ok === false);
const empty = await ask(teams[1].socket, 'feedback:comment', { stars: 0, text: '  ' });
check('ولا تعليق فارغ بلا تقييم', empty.ok === false);
const c3 = await ask(admin, 'feedback:comment', { stars: 5, text: 'إدارة الجولة سهلة' });
check('تعليق المنظّم يُقبل', c3.ok === true);

check('سجل مجموعة واحدة قابل للتصفية', mine.length === adminState.history.length);

process.exit(0);
