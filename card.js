// The score card: a 3:4 postcard made from a real moment of the run. Words here, drawing below.
import { SIGHTS, sightsPassed } from './model.js';

const RANKS = [
  [0, '实习泊车员', '导航还没开口，你已经停好了。'], [260, '歌剧院门口打卡游客', '照片拍了，桥还没上。'], [480, '过桥费纳税人', '桥上了，过桥费也算交了。'],
  [920, '夜班网约车司机', '市区的霓虹，你都路过了。'], [1330, '跨年夜占座选手', '离烟花只差一脚油门。'], [1540, '烟花特等席车主', '别人提前八小时占位，你开着车就看了。'],
  [2320, '凌晨四点的悉尼司机', '烟花散了，你还没散。'], [2640, '新年第一缕阳光', '从除夕开到日出，油箱辛苦了。'], [3900, '海港环线包年用户', '这条路的限速牌都认识你了。'],
  [5300, '垃圾桶鸡认证老司机', '白鹮开会，专门讨论过你。'], [8000, '海港大桥荣誉桥墩', '桥每天都在，你也是。'], [12000, '白鹮见了都让道', '悉尼没有堵车，只有你。'],
];
const CAUSE = { barrier: '败给了施工围栏：悉尼永远在修路。', ibis: '撞翻了白鹮的垃圾桶，它记住你的车牌了。', cones: '败给一排雪糕筒。', taxi: '追尾出租车，表还在跳。', ute: '追尾皮卡，冲浪板没事。', bus: '追上了公交，可惜是用车头。' };
export function rankOf(distance) { let r = RANKS[0]; for (const k of RANKS) if (distance >= k[0]) r = k; return { title: r[1], line: r[2] }; }
export const causeOf = (run) => CAUSE[run.cause] || '';
export function summary(run) {
  const m = Math.floor(run.distance), r = rankOf(m); return { metres: m, title: r.title, line: r.line, cause: causeOf(run), combo: run.bestCombo, scared: run.scared, sights: sightsPassed(run), total: SIGHTS.length, party: run.parties > 0 };
}
export function shareText(s) { // used for the note and the comment
  return { title: `我在悉尼开了 ${s.metres} 米`.slice(0, 20), body: `称号：${s.title}。${s.line}\n最高连擦 ${s.combo} 下，吓飞 ${s.scared} 只白鹮，路过 ${s.sights} 处风景${s.party ? '，还赶上了跨年烟花' : ''}。\n来超我。`, comment: `开了 ${s.metres} 米，拿到「${s.title}」。来超我。` };
}

const FONT = '"PingFang SC","HarmonyOS Sans SC","MiSans","Noto Sans SC","Microsoft YaHei",system-ui,sans-serif';
const W = 1080, H = 1440;
function fit(q, text, size, weight, max) { let s = size; do { q.font = `${weight} ${s}px ${FONT}`; s -= 2; } while (q.measureText(text).width > max && s > 18); }
export function drawCard(canvas, frame, s, { footer = '', record = false, now = new Date() } = {}) {
  canvas.width = W; canvas.height = H; const q = canvas.getContext('2d');
  // The picture, cropped to fill.
  const k = Math.max(W / frame.width, H / frame.height), fw = W / k, fh = H / k; q.imageSmoothingQuality = 'high'; q.drawImage(frame, (frame.width - fw) / 2, (frame.height - fh) * 0.42, fw, fh, 0, 0, W, H);
  let g = q.createLinearGradient(0, H * 0.46, 0, H); g.addColorStop(0, 'rgba(16,10,44,0)'); g.addColorStop(0.14, 'rgba(16,10,44,.1)'); g.addColorStop(0.38, 'rgba(16,10,44,.72)'); g.addColorStop(1, 'rgba(12,8,36,.97)'); q.fillStyle = g; q.fillRect(0, H * 0.46, W, H);
  g = q.createLinearGradient(0, 0, 0, 260); g.addColorStop(0, 'rgba(16,10,44,.62)'); g.addColorStop(1, 'rgba(16,10,44,0)'); q.fillStyle = g; q.fillRect(0, 0, W, 260);
  q.textBaseline = 'alphabetic'; q.textAlign = 'left'; const L = 72;
  q.fillStyle = '#fff8ec'; q.font = `900 62px ${FONT}`; q.fillText('悉尼港开车', L, 128); q.font = `700 22px ${FONT}`; q.globalAlpha = 0.85; spaced(q, 'SYDNEY HARBOUR DRIVE', L + 3, 168, 6); q.globalAlpha = 1;
  postmark(q, W - 168, 150, now);
  // Distance first: it is what people compare.
  q.fillStyle = '#fff8ec'; q.font = `900 190px ${FONT}`; const n = String(s.metres); q.fillText(n, L - 8, 1068); const nw = q.measureText(n).width; q.font = `800 56px ${FONT}`; q.fillText('米', L + nw + 10, 1066);
  if (record) { q.save(); q.translate(L + nw + 92, 1000); q.fillStyle = '#ff4f5e'; round(q, 0, 0, 176, 62, 31); q.fill(); q.fillStyle = '#fff'; q.font = `800 34px ${FONT}`; q.textAlign = 'center'; q.fillText('新纪录', 88, 43); q.restore(); }
  q.fillStyle = '#ffc94a'; fit(q, s.title, 78, 900, W - L * 2); q.fillText(s.title, L, 1164);
  q.fillStyle = 'rgba(255,248,236,.92)'; const line = s.cause && s.metres < 1330 ? s.cause : s.line; fit(q, line, 35, 500, W - L * 2); q.fillText(line, L, 1218);
  q.fillStyle = 'rgba(255,255,255,.2)'; q.fillRect(L, 1252, W - L * 2, 2);
  const cols = [['最高连擦', String(s.combo), '下'], ['吓飞白鹮', String(s.scared), '只'], ['路过风景', `${s.sights}/${s.total}`, '处']]; cols.forEach(([a, b, c], i) => { const x = L + i * ((W - L * 2) / 3); q.fillStyle = 'rgba(255,248,236,.72)'; q.font = `500 26px ${FONT}`; q.fillText(a, x, 1300); q.fillStyle = '#fff8ec'; q.font = `800 50px ${FONT}`; q.fillText(b, x, 1354); const w = q.measureText(b).width; q.font = `600 26px ${FONT}`; q.fillText(c, x + w + 8, 1352); });
  q.fillStyle = 'rgba(255,248,236,.66)'; fit(q, footer, 25, 500, W - L * 2); q.fillText(footer, L, 1404);
  return canvas;
}
function spaced(q, text, x, y, gap) { for (const c of text) { q.fillText(c, x, y); x += q.measureText(c).width + gap; } }
function round(q, x, y, w, h, r) { q.beginPath(); q.moveTo(x + r, y); q.arcTo(x + w, y, x + w, y + h, r); q.arcTo(x + w, y + h, x, y + h, r); q.arcTo(x, y + h, x, y, r); q.arcTo(x, y, x + w, y, r); q.closePath(); }
function postmark(q, x, y, now) { // like the stamp on a postcard
  q.save(); q.translate(x, y); q.rotate(-0.2); q.strokeStyle = q.fillStyle = 'rgba(255,248,236,.92)'; q.lineWidth = 5; q.beginPath(); q.arc(0, 0, 88, 0, 7); q.stroke(); q.lineWidth = 2.5; q.beginPath(); q.arc(0, 0, 76, 0, 7); q.stroke();
  q.textAlign = 'center'; q.font = `800 23px ${FONT}`; q.fillText('SYDNEY', 0, -34); q.font = `900 41px ${FONT}`; q.fillText(`${now.getMonth() + 1}.${now.getDate()}`, 0, 13); q.font = `700 25px ${FONT}`; q.fillText(String(now.getFullYear()), 0, 47);
  q.lineWidth = 4; for (let i = 0; i < 4; i++) { q.beginPath(); for (let t = 0; t <= 40; t++) { const px = -206 + t * 2.9, py = -33 + i * 22 + Math.sin(t * 0.42) * 6; t ? q.lineTo(px, py) : q.moveTo(px, py); } q.stroke(); } q.restore();
}
