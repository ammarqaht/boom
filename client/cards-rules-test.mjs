import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const server = join(dirname(fileURLToPath(import.meta.url)), '..', 'server');
const { createRoom, dropRoom, restoreRoom, RUSH } = await import(pathToFileURL(join(server, 'game.js')).href);
const { projectTeam, projectRoom, paceOf, rushBegins } = await import('./src/lib/clock.ts');

let failed = 0;
const check = (label, ok) => {
  console.log(`${ok ? '✅' : '❌'} ${label}`);
  if (!ok) failed++;
};

function setup(names = ['أ', 'ب', 'ج']) {
  const room = createRoom(['quran']);
  const teams = names.map((n) => room.addTeam(n));
  for (const t of teams) t.connected = true;
  room.start();
  room.tick(room.countdownEndsAt);
  room.endRound();
  for (const t of teams) t.sparks = 50;
  return { room, teams };
}
function begin(room) {
  room.start();
  const now = room.countdownEndsAt;
  room.tick(now);
  return now;
}
const base = (room) => room.settings.startSeconds * 1000;

{
  const { room, teams: [a, b] } = setup();
  const score = a.score;
  check('لا يُشترى سلاحٌ على النفس', !room.buyCard(a.id, 'steal', a.id).ok);
  check('ولا السلاحُ نفسُه على الهدف نفسه مرّتين', room.buyCard(a.id, 'freeze', b.id).ok && !room.buyCard(a.id, 'freeze', b.id).ok);
  check('ولا بطاقةٌ ذاتيةٌ مرّتين للجولة نفسها', room.buyCard(a.id, 'shield').ok && !room.buyCard(a.id, 'shield').ok);
  check('والوقتُ الإضافي بطاقةٌ واحدة للجولة', room.buyCard(a.id, 'time').ok && !room.buyCard(a.id, 'time').ok);
  const before = a.sparks;
  check('النقضُ يردّ الشرارات', room.refundCard(a.id, 'freeze').ok && a.sparks === before + 5);
  check('والشراءُ لا يمسّ نقاط الفوز', a.score === score);
  dropRoom(room.code);
}

{
  const { room, teams: [a, b, c] } = setup();
  const held = (t, id) => room.teamState(t.id).shop.rivals.find((r) => r.id === id).struck;
  check('قبل الهجوم لا أحد محجوز', !held(b, c.id));
  room.buyCard(a.id, 'freeze', c.id);
  const sparks = b.sparks;
  check('ضربةٌ واحدة على اللاعب: لا تجميدَ ثانٍ', !room.buyCard(b.id, 'freeze', c.id).ok);
  check('ولا سرقةَ فوق التجميد', !room.buyCard(b.id, 'steal', c.id).ok);
  check('ولا من المهاجم نفسه ببطاقةٍ أخرى', !room.buyCard(a.id, 'steal', c.id).ok);
  check('والمرفوضُ لا يخسر شراراته', b.sparks === sparks && b.pendingBuys.length === 0);
  check('والمتجر يعلّمه محجوزاً', held(b, c.id) === true);
  check('وغيرُه يُهاجَم', room.buyCard(b.id, 'steal', a.id).ok);
  c.score = a.score + 5;
  check('والمبارزة لا يمنعها الحجز', room.buyCard(a.id, 'duel', c.id).ok);
  room.refundCard(a.id, 'freeze');
  check('والنقضُ يفكّ الحجز', !held(b, c.id) && room.buyCard(b.id, 'freeze', c.id).ok);
  begin(room);
  check('تجميدٌ واحد: ثماني ثوانٍ', c.lockedMs === 8000 && c.frozenBy === 'ب');
  check('والمجمَّدُ يعرف من جمّده', c.notices.includes('جمّدك ب'));
  check('والمهاجمُ يُخبَر', b.notices.includes('جمّدتَ ج'));
  dropRoom(room.code);
}

{
  const { room, teams: [a, b] } = setup(['أ', 'ب']);
  room.buyCard(a.id, 'freeze', b.id);
  room.buyCard(b.id, 'mirror');
  begin(room);
  check('المرآة تردّ التجميد على صاحبه', a.lockedMs === 8000 && b.lockedMs === 0);
  check('والمجمَّدُ بالمرآة يعرف من ردّها', a.frozenBy === 'ب');
  dropRoom(room.code);
}

{
  const { room, teams: [a, b] } = setup(['أ', 'ب']);
  room.buyCard(a.id, 'steal', b.id);
  room.buyCard(b.id, 'mirror');
  begin(room);
  check('وتردّ السرقة', b.timeMs === base(room) + 8000 && a.timeMs === base(room) - 8000);
  check('والسرقةُ المردودة تُقال بصيغتها', a.notices.some((n) => n.includes('ردّت سرقتك')));
  dropRoom(room.code);
}

{
  const { room, teams: [a, b, c, d] } = setup(['أ', 'ب', 'ج', 'د']);
  room.buyCard(a.id, 'freeze', b.id);
  room.buyCard(a.id, 'steal', c.id);
  room.buyCard(b.id, 'mirror');
  room.buyCard(c.id, 'mirror');
  room.buyCard(d.id, 'steal', a.id);
  begin(room);
  check('المردودُ على من هوجم يضيع: سرقةُ د وحدها', a.lockedMs === 0 && a.timeMs === base(room) - 8000);
  check('وصاحبا المرآتين سالمان', b.lockedMs === 0 && c.timeMs === base(room));
  check('والقاعة تُخبَر بالصدّ', room.cardEvents.filter((e) => e.kind === 'parried').length === 2);
  dropRoom(room.code);
}

{
  const { room, teams: [a, b] } = setup(['أ', 'ب']);
  room.buyCard(a.id, 'freeze', b.id);
  room.buyCard(b.id, 'freeze', a.id);
  room.buyCard(a.id, 'mirror');
  room.buyCard(b.id, 'mirror');
  begin(room);
  check('مرآتان متقابلتان: يضيع الهجومان', a.lockedMs === 0 && b.lockedMs === 0);
  check('والقاعة تُخبَر', room.cardEvents.filter((e) => e.kind === 'blocked').length === 2);
  dropRoom(room.code);
}

{
  const { room, teams: [a, b] } = setup(['أ', 'ب']);
  room.buyCard(a.id, 'steal', b.id);
  begin(room);
  check('السرقة: ثمانٍ تُؤخذ وتُضاف', a.timeMs === base(room) + 8000 && b.timeMs === base(room) - 8000);
  check('والمسروقُ يعرف السارق', b.notices.some((n) => n.includes('سرق أ')));
  const fx = room.publicState().teams.find((t) => t.id === b.id).effects;
  check('وشارةُ السرقة على الصفّين', fx.some((e) => e.card === 'steal' && e.n === -8 && e.who === 'أ'));
  dropRoom(room.code);
}

{
  const { room, teams: [a, b, c] } = setup();
  room.settings.startSeconds = 12;
  room.buyCard(a.id, 'steal', c.id);
  begin(room);
  check('السرقة لا تُنزل أحداً تحت عشر ثوانٍ', c.timeMs === 10000);
  check('والسارقُ يأخذ ما وُجد', a.timeMs === 12000 + 2000 && b.timeMs === 12000);
  dropRoom(room.code);
}

{
  const { room, teams: [a] } = setup(['أ', 'ب']);
  room.buyCard(a.id, 'shield');
  begin(room);
  const t0 = a.timeMs;
  for (let i = 0; i < 3; i++) room.answer(a.id, a.current.id, (a.current.answer + 1) % 4);
  check('السماح: ثلاثة أخطاء بلا خصم', a.timeMs === t0 && a.shieldLeft === 0);
  room.answer(a.id, a.current.id, (a.current.answer + 1) % 4);
  check('والرابعُ يُخصم', a.timeMs === t0 - room.settings.wrongPenalty * 1000);
  dropRoom(room.code);
}

{
  const { room, teams: [a, b] } = setup(['أ', 'ب']);
  room.buyCard(a.id, 'revive');
  const now = begin(room);
  b.timeMs = 60000;
  a.timeMs = 100;
  room.tick(now + 500);
  check('الإنعاش: يعود النبض بعشرين ثانية', a.timeMs === 20000 && !a.flatlined);
  check('والجولة لا تنتهي', room.status === 'running');
  a.timeMs = 100;
  room.tick(now + 1000);
  room.tick(now + 1000 + 2000);
  check('ومرّةً واحدة فقط', a.flatlined && room.status === 'ended');
  dropRoom(room.code);
}

{
  const { room, teams: [a, b] } = setup(['أ', 'ب']);
  room.buyCard(a.id, 'revive');
  begin(room);
  b.timeMs = 60000;
  a.timeMs = 1000;
  room.answer(a.id, a.current.id, (a.current.answer + 1) % 4);
  check('وإجابةٌ خاطئة تُصفّر العدّاد يُنقذها الإنعاش', a.timeMs === 20000 && room.status === 'running');
  dropRoom(room.code);
}

{
  const { room, teams: [a, b] } = setup(['أ', 'ب']);
  b.score = 5;
  room.buyCard(a.id, 'duel', b.id);
  room.buyCard(b.id, 'mirror');
  const now = begin(room);
  check('المرآة لا تردّ المبارزة', a.duels.includes(b.id) && b.duels.includes(a.id));
  room.answer(a.id, a.current.id, a.current.answer);
  room.answer(b.id, b.current.id, b.current.answer);
  b.timeMs = 0;
  b.dyingAt = 0;
  room.tick(now + 100);
  const duelOf = (t) => room.result.awards.find((x) => x.teamId === t.id).duels[0];
  check('التعادل في المبارزة لا شيء', duelOf(a).won === null && duelOf(b).won === null);
  dropRoom(room.code);
}

{
  const { room, teams: [a, b] } = setup(['أ', 'ب']);
  room.buyCard(a.id, 'freeze', b.id);
  room.buyCard(a.id, 'time');
  begin(room);
  room.pause();
  check('إعادةُ الجولة تُعيد آثار البطاقات', room.restartRound() && b.lockedMs === 8000 && a.timeMs === base(room) + 15000);
  dropRoom(room.code);
}

{
  const { room, teams: [a, b] } = setup(['أ', 'ب']);
  let now = begin(room);
  const run = (ms) => {
    for (let left = ms; left > 0; left -= 250) room.tick((now += Math.min(250, left)));
  };
  a.timeMs = b.timeMs = 120000;
  run(45000);
  check('تسارع النبض: أول ٤٥ ثانية بلا تسارع', RUSH.afterMs === 45000 && a.timeMs === 75000);
  check('والسرعةُ واحدة حتى تلك اللحظة', paceOf(room.publicState()) === 1);

  a.timeMs = b.timeMs = 120000;
  room.pause();
  now += 60000;
  room.tick(now);
  check('والإيقافُ لا يُقدّم التسارع', room.runMs === 45000 && a.timeMs === 120000);
  room.resume();
  room.lastTickAt = now;
  const phone = room.teamState(a.id);
  const wall = room.publicState();
  run(30000);
  check('بعد ٣٠ ثانيةً من التسارع ينقص أكثر مما مضى', a.timeMs === 120000 - 30000 - 22500);
  check('والجميعُ سواء', a.timeMs === b.timeMs);
  check('والجوّالُ يحسبها كالسيرفر', Math.abs(projectTeam(phone, 30000).timeMs - a.timeMs) < 1);
  check('وشاشةُ العرض كذلك', Math.abs(projectRoom(wall, 30000).teams[0].timeMs - a.timeMs) < 1);
  check('وبلغت السرعةُ ضعفين ونصفاً', paceOf(room.publicState()) === 2.5);
  a.timeMs = b.timeMs = 120000;
  run(10000);
  check('ولا تزيد بعدها', a.timeMs === 120000 - 25000 && paceOf(room.publicState()) === 2.5);
  check('والخبرُ يُقال عند بدئه وحده', rushBegins(projectRoom(wall, 1000)) && !rushBegins(room.publicState()));

  const saved = JSON.parse(JSON.stringify(room.snapshot()));
  check('واللقطةُ تحفظ عمر الجولة', restoreRoom(saved).runMs === 85000);
  room.pause();
  room.restartRound();
  check('وإعادةُ الجولة تبدأ بلا تسارع', room.runMs === 0);
  dropRoom(room.code);
}

console.log(failed ? `\n❌ فشل ${failed}` : '\n✅ قوانين البطاقات كلها نجحت');
process.exit(failed ? 1 : 0);
