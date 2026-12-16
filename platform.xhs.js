// The Xiaohongshu mini tool. Every native call is checked for client version and existence first,
// and the game still plays to the end when none of them are there.
const KEY = 'sydney-harbour-drive-v1';
const tool = () => (window.xhs && window.xhs.miniTool) || null;
const has = (name) => { const t = tool(); return !!t && typeof t[name] === 'function'; };
function readBuild(o) { const e = o && o.miniToolEnv, v = e && e.buildVersion; if (typeof v !== 'number' && typeof v !== 'string') return null; return /^[1-9]\d{6,}$/.test(String(v)) && Number.isSafeInteger(Number(v)) ? Number(v) : null; }
// The last three digits are a build counter: 9462004 is client 9.46.2, so 9462. null means unknown.
let version; const clientVersion = () => version || (version = (async () => { let b = readBuild(window.xhs && window.xhs.launchOptions); if (b === null && has('getLaunchOptions')) { try { b = readBuild(await tool().getLaunchOptions()); } catch (e) { b = null; } } return b === null ? null : Math.floor(b / 1000); })());
const can = async (name, min) => { const v = await clientVersion(); return v !== null && v >= min && has(name); };
const STORE = 9460; let mode = null; // 'native', 'legacy' or 'memory'

export const platform = {
  name: 'xhs',
  footer: '小红书小工具 · 悉尼港开车',
  // Container storage only. The browser's own storage is allowed solely on clients known to be older than 9.46.
  async load() {
    const v = await clientVersion(); if (v !== null && v < STORE) { mode = 'legacy'; try { return { ok: true, data: JSON.parse(window.localStorage.getItem(KEY) || 'null') }; } catch (e) { mode = 'memory'; return { ok: false, data: null }; } }
    if (!(await can('getStorage', STORE)) || !has('setStorage')) { mode = 'memory'; return { ok: false, data: null }; }
    try { const r = await tool().getStorage({ key: KEY }), d = r && r.data; mode = 'native'; return { ok: true, data: d === null || d === undefined || d === '' ? null : JSON.parse(d) }; }
    catch (e) { mode = 'memory'; return { ok: false, data: null }; } // could not read: do not write over what may be there
  },
  async save(data) {
    try { const text = JSON.stringify(data); if (mode === 'native') { const r = await tool().setStorage({ key: KEY, data: text }); return !!r && r.errMsg === 'setStorage:ok'; } if (mode === 'legacy') { window.localStorage.setItem(KEY, text); return true; } } catch (e) { /* said below */ } return false;
  },
  // Keep clear of the host's own buttons and the notch.
  async layout() {
    const shown = (r) => r && r.width > 0 && r.height > 0; if (!(await can('getWindowInfo', 9490))) return null;
    try { const i = await tool().getWindowInfo(), m = i.menuButtons || {}, safe = i.safeArea || {}, list = shown(m.capsule) ? [m.capsule] : [m.back, m.me, m.share].filter(shown); return { top: list.reduce((t, r) => Math.max(t, r.bottom), safe.top || 0), bottom: Math.max(0, (i.windowHeight || 0) - (safe.bottom || i.windowHeight || 0)) }; } catch (e) { return null; }
  },
  canVibrate: true,
  vibrate(kind) { can('vibrateShort', 9500).then((ok) => { if (ok) return tool().vibrateShort({ type: kind }); }).catch(() => {}); },
  awake(on) { on = !!on; if (on === !!this.lit) return; this.lit = on; can('setKeepScreenOn', 9550).then((ok) => { if (ok) return tool().setKeepScreenOn({ keepScreenOn: on }); }).catch(() => {}); },
  actions() {
    const image = (card) => card.toDataURL('image/jpeg', 0.9);
    const path = async (card) => { if (!has('writeTempFile')) return null; try { const r = await tool().writeTempFile({ data: image(card) }); return (r && r.filePath) || null; } catch (e) { return null; } };
    const note = async (card, text) => { if (!has('postNote')) return '在小红书 App 里打开，就能直接晒成绩。现在先截个图吧。'; try { const url = (await path(card)) || image(card); await tool().postNote({ title: text.title, content: text.body, pageType: 'photo_publish', mediaInfo: { image_resources: [{ url }] } }); } catch (e) { return /cancel/i.test((e && e.errMsg) || '') ? '' : '发布页没打开，再点一次，或者先截图。'; } };
    const comment = async (card, text) => { if (!(await can('interactionOpenApi', 9490))) return '当前小红书版本还不能从这里发评论。'; const p = await path(card); try { await tool().interactionOpenApi({ payload: { action: 'post_comment', content: text.comment, ...(p ? { media_bean: [{ media_type: 'image', cover_image_url: p }] } : {}) }, saveToAlbum: false }); } catch (e) { return '评论区没打开，再点一次试试。'; } };
    return [['晒成绩', note], ['发到评论区', comment]];
  },
  film: null,
};
