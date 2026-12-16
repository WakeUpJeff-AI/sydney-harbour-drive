// Everything that depends on where the game runs. This file is the ordinary web page;
// platform.xhs.js is the Xiaohongshu mini tool and replaces it in that build.
const KEY = 'sydney-harbour-drive-v1';
const touch = () => matchMedia('(pointer: coarse)').matches;
const file = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(new File([b], '悉尼港开车-成绩卡.jpg', { type: 'image/jpeg' })) : no(new Error('no image'))), 'image/jpeg', 0.92));

export const platform = {
  name: 'web',
  footer: 'GitHub 搜 WakeUpJeff-AI/sydney-harbour-drive，浏览器里就能玩',
  // Saves. `ok` is false when nothing can be kept, so the page can say so.
  async load() { try { return { ok: true, data: JSON.parse(localStorage.getItem(KEY) || 'null') }; } catch { return { ok: false, data: null }; } },
  async save(data) { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; } },
  async layout() { return null; }, // safe areas come from CSS here
  canVibrate: typeof navigator.vibrate === 'function' && touch(),
  vibrate(kind) { try { navigator.vibrate?.({ light: 8, medium: 18, heavy: [30, 30, 60] }[kind]); } catch { /* not allowed before the first tap */ } },
  awake(on) { if (!navigator.wakeLock) return; if (on) { if (!this.lock) navigator.wakeLock.request('screen').then((l) => { this.lock = l; l.addEventListener('release', () => { this.lock = null; }); }).catch(() => {}); } else { this.lock?.release().catch(() => {}); this.lock = null; } },
  // Buttons under the score card: [label, action]. An action returns a message for the player, or nothing.
  actions() {
    const save = async (card) => { const f = await file(card), a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); return '已保存。没看到的话，长按上面的图也能存。'; };
    const share = async (card, text) => { const f = await file(card); try { await navigator.share({ files: [f], title: text.title, text: text.comment }); } catch (e) { if (e.name !== 'AbortError') return save(card); } };
    let can = false; try { can = touch() && !!navigator.canShare?.({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] }); } catch { /* old browser */ }
    return can ? [['分享成绩卡', share]] : [['保存成绩卡', save]];
  },
  // ?film in the address hands the page to the capture tool. The Xiaohongshu build has no such door.
  film: () => (/[?&]film\b/.test(location.search) ? import('./film.js') : null),
};
