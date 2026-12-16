// The few library functions newer than Chrome 61 that the bundle relies on.
if (typeof globalThis === 'undefined') window.globalThis = window;
const add = (proto, name, value) => { if (!proto[name]) Object.defineProperty(proto, name, { value, configurable: true, writable: true }); };
add(Array.prototype, 'flat', function (depth) { const d = depth === undefined ? 1 : depth, out = []; for (const x of this) { if (Array.isArray(x) && d > 0) out.push(...Array.prototype.flat.call(x, d - 1)); else out.push(x); } return out; });
add(Array.prototype, 'flatMap', function (f, self) { return Array.prototype.flat.call(this.map(f, self), 1); });
add(Array.prototype, 'at', function (i) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; });
if (!Object.fromEntries) Object.fromEntries = (list) => { const o = {}; for (const [k, v] of list) o[k] = v; return o; };
if (!window.queueMicrotask) window.queueMicrotask = (f) => { Promise.resolve().then(f); };
if (window.Element) for (const name of ['replaceChildren']) if (!Element.prototype[name]) Element.prototype[name] = function (...kids) { while (this.firstChild) this.removeChild(this.firstChild); this.append(...kids); };
