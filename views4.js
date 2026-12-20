'use strict';
/* المظهر (ألوان/خط/حجم) والمصحف: قراء، تفسير، علامات، وضع التسميع */

// ---------- المظهر ----------
const LOOK = {
  key: k => 'look_' + k,
  get theme() { return store.get(LOOK.key('theme'), '') || (S.cfg && S.cfg.theme) || (App.pub && App.pub.theme) || 'emerald'; },
  get font() { return store.get(LOOK.key('font'), ''); },
  get size() { return store.get(LOOK.key('size'), 'm'); },
};
function applyLook() {
  const h = document.documentElement;
  const t = THEMES.find(x => x[0] === LOOK.theme) || THEMES[0];
  h.dataset.theme = t[0];
  if (LOOK.font) h.dataset.font = LOOK.font; else delete h.dataset.font;
  h.dataset.size = LOOK.size;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t[2]);
}
ACT.appearance = () => {
  const draw = () => {
    const box = $('#look-box'); if (!box) return;
    box.innerHTML = val(html`
      <div class="field"><label class="f">لون التطبيق</label><div class="swatches">${THEMES.map(t => html`<button type="button" class="swatch ${LOOK.theme === t[0] ? 'on' : ''}" data-act="look-set" data-k="theme" data-v="${t[0]}"><i style="background:${t[2]}"></i>${t[1]}</button>`)}</div></div>
      <div class="field"><label class="f">نوع الخط</label><div class="optrow">${FONTS.map(f => html`<button type="button" class="${LOOK.font === f[0] ? 'on' : ''}" data-act="look-set" data-k="font" data-v="${f[0]}">${f[1]}</button>`)}</div></div>
      <div class="field"><label class="f">حجم الخط</label><div class="optrow">${SIZES.map(f => html`<button type="button" class="${LOOK.size === f[0] ? 'on' : ''}" data-act="look-set" data-k="size" data-v="${f[0]}">${f[1]}</button>`)}</div></div>
      <p class="hint">هذه الاختيارات تُحفظ على هذا الجهاز لك وحدك. ${S.me && S.me.role === 'admin' ? 'ولتغيير اللون الافتراضي لجميع المستخدمين ادخل الإعدادات.' : ''}</p>`);
  };
  openModal({ title: 'المظهر والخط', body: html`<div id="look-box"></div>`, onOpen: draw });
  App._drawLook = draw;
};
ACT['look-set'] = el => { store.set(LOOK.key(el.dataset.k), el.dataset.v); applyLook(); if (App._drawLook) App._drawLook(); };

// ---------- المصحف ----------
const M = {
  cache: new Map(), tcache: new Map(), page: 1, ayahs: [], i: -1, rep: 0, playing: false, fallback: false, autoplay: false, focus: null,
  audio: null, pending: null,
  k: n => 'mushaf_' + (S.me ? S.me.role + S.me.id : 'x') + '_' + n,
  g(n, d) { return store.get(M.k(n), d); }, s(n, v) { store.set(M.k(n), v); },
  get reciter() { return RECITERS.find(r => r.id === M.g('reciter', 'afasy')) || RECITERS[0]; },
  get tafsir() { return TAFSIRS.find(t => t.slug === M.g('tafsir', TAFSIRS[0].slug)) || TAFSIRS[0]; },
  get fs() { return parseFloat(M.g('fs', '1.9')) || 1.9; },
  get mode() { return M.g('mode', ''); },
  get hide() { return M.g('hide', '0') === '1'; },
  get repeat() { return parseInt(M.g('repeat', '1'), 10) || 1; },
  get rate() { return parseFloat(M.g('rate', '1')) || 1; },
  get marks() { try { return JSON.parse(M.g('marks', '[]')) || []; } catch (e) { return []; } },
};
const AR_DIG = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const pad = (n, w) => String(n).padStart(w, '0');
const mkey = (s, a) => s + ':' + a;

async function fetchJSON(url) {
  let r; try { r = await fetch(url, { credentials: 'omit' }); } catch (e) { throw new Error('تعذّر الاتصال بالإنترنت. المصحف يحتاج اتصالًا لتحميل النص والتفسير والصوت.'); }
  if (!r.ok) throw new Error('تعذّر تحميل البيانات (' + r.status + ')');
  return r.json();
}
function cleanBasmala(a, s, t) {
  if (a !== 1 || s === 1 || s === 9) return t;
  const parts = t.split(/\s+/);
  const letters = w => (w || '').replace(/[^\u0621-\u064A]/g, '');
  return letters(parts[0]) === 'بسم' && parts.length > 4 ? parts.slice(4).join(' ') : t;
}
async function loadPage(p) {
  if (M.cache.has(p)) return M.cache.get(p);
  const j = await fetchJSON(`https://api.alquran.cloud/v1/page/${p}/quran-uthmani`);
  const list = ((j && j.data && j.data.ayahs) || []).map(x => ({ g: x.number, s: x.surah.number, a: x.numberInSurah, j: x.juz, t: cleanBasmala(x.numberInSurah, x.surah.number, x.text) }));
  if (!list.length) throw new Error('لم يصل نص هذا الوجه، حاول مرة أخرى.');
  M.cache.set(p, list); return list;
}
const clampP = p => Math.max(1, Math.min(604, parseInt(p, 10) || 1));
const surahOfPage = p => { let n = 1; for (let i = 0; i < 114; i++) if (SURAH_PAGE[i] <= p) n = i + 1; return n; };
const juzOfPage = p => p < 22 ? 1 : Math.min(30, Math.floor((p - 2) / 20) + 1);

function pageHtml(p, list) {
  const marks = new Set(M.marks.map(m => mkey(m.s, m.a)));
  let out = '', last = null;
  list.forEach(x => {
    if (x.a === 1) {
      out += `<div class="msurah">سورة ${esc(surahName(x.s))}</div>` + (x.s !== 1 && x.s !== 9 ? '<div class="mbasmala">بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ</div>' : '');
    }
    out += `<span class="ay ${marks.has(mkey(x.s, x.a)) ? 'bm' : ''}" data-act="m-ay" data-s="${x.s}" data-a="${x.a}" data-i="${list.indexOf(x)}"><span class="tx">${esc(x.t)}</span> <span class="no">﴿${AR_DIG(x.a)}﴾</span></span> `;
    last = x;
  });
  return `<div class="mtext" id="mtext">${out}</div>`;
}
function playerHtml() {
  const rc = M.reciter;
  return html`<div class="mplayer" id="mplayer"><div class="in">
    <button class="btn sec iconbtn" data-act="mp-prev" aria-label="الآية السابقة" title="السابقة">${icon('chevl')}</button>
    <button class="btn iconbtn" data-act="mp-toggle" id="mp-toggle" aria-label="تشغيل" style="min-width:52px">${M.playing ? raw('⏸') : raw('▶')}</button>
    <button class="btn sec iconbtn" data-act="mp-next" aria-label="الآية التالية" title="التالية">${icon('chevr')}</button>
    <select data-change="m-reciter" aria-label="القارئ">${RECITERS.map(r => html`<option value="${r.id}" ${r.id === rc.id ? 'selected' : ''}>${r.name}</option>`)}</select>
    <select data-change="m-repeat" aria-label="تكرار الآية" title="تكرار كل آية">${[1, 2, 3, 5, 10].map(n => html`<option value="${n}" ${n === M.repeat ? 'selected' : ''}>${n === 1 ? 'بلا تكرار' : 'تكرار ×' + n}</option>`)}</select>
    <select data-change="m-rate" aria-label="السرعة">${[0.75, 1, 1.25, 1.5].map(n => html`<option value="${n}" ${n === M.rate ? 'selected' : ''}>سرعة ${n}×</option>`)}</select>
    <div class="now" id="mp-now"></div></div></div>`;
}
function mushafShell(p, list) {
  const first = list[0], s0 = surahOfPage(p), names = [...new Set(list.map(x => x.s))].map(surahName).join(' · ');
  return html`<div class="mushaf-wrap ${M.mode ? 'm-' + M.mode : ''} ${M.hide ? 'hide' : ''}" id="mw" style="--mz:${M.fs}rem">
    <div class="mtool">
      <select data-change="m-surah" aria-label="السورة">${S.quran.map(s => html`<option value="${s.n}" ${s.n === s0 ? 'selected' : ''}>${s.n}. ${s.name}</option>`)}</select>
      <select data-change="m-juz" aria-label="الجزء">${Array.from({ length: 30 }, (_, i) => html`<option value="${i + 1}" ${i + 1 === juzOfPage(p) ? 'selected' : ''}>الجزء ${i + 1}</option>`)}</select>
      <input type="number" min="1" max="604" value="${p}" data-change="m-page" aria-label="رقم الوجه" style="width:84px;min-width:0">
    </div>
    <div class="mtool">
      <button class="btn sm sec" data-act="m-index">${icon('book')} الفهرس والعلامات</button>
      <button class="btn sm sec" data-act="m-fs" data-d="-0.15" aria-label="تصغير الخط">أ-</button><button class="btn sm sec" data-act="m-fs" data-d="0.15" aria-label="تكبير الخط">أ+</button>
      <button class="btn sm sec" data-act="m-mode">${M.mode === 'night' ? '🌙 ليلي' : M.mode === 'paper' ? '📜 ورقي' : '☀ فاتح'}</button>
      <button class="btn sm ${M.hide ? '' : 'sec'}" data-act="m-hide" title="يُخفي النص لتسمّع منه؛ المس الآية لإظهارها">${icon('shield')} وضع التسميع</button>
    </div>
    <div class="mpage"><div class="mhead"><span>الجزء ${AR_DIG(juzOfPage(p))}</span><span>${names}</span><span>الوجه ${AR_DIG(p)}</span></div>${raw(pageHtml(p, list))}</div>
    <div class="mnav"><button class="btn sec" data-act="m-go" data-p="${p + 1}" ${p >= 604 ? 'disabled' : ''}>${icon('chevr')} الوجه التالي</button><span class="muted small num">${AR_DIG(p)} / ${AR_DIG(604)}</span><button class="btn sec" data-act="m-go" data-p="${p - 1}" ${p <= 1 ? 'disabled' : ''}>الوجه السابق ${icon('chevl')}</button></div>
    ${playerHtml()}</div>`;
}
route('/quran', () => mushafRoute(parseInt(M.g('page', '1'), 10) || 1));
route('/quran/:p', ({ p }) => mushafRoute(parseInt(p, 10)));
route('/quran/ayah/:s/:a', async ({ s, a }) => {
  const j = await fetchJSON(`https://api.alquran.cloud/v1/ayah/${+s}:${+a}`);
  const p = j && j.data && j.data.page; M.focus = { s: +s, a: +a };
  location.replace('#/quran/' + (p || SURAH_PAGE[(+s) - 1] || 1)); return null;
});
async function mushafRoute(p) {
  p = clampP(p); M.page = p; M.s('page', p);
  let list;
  try { list = await loadPage(p); }
  catch (e) { return html`${pageHead('المصحف الشريف')}<div class="card"><div class="err">${e.message}</div><p><button class="btn" data-act="reload">إعادة المحاولة</button></p></div>`; }
  M.ayahs = list;
  setTimeout(afterMushaf, 0);
  loadPage(p + 1).catch(() => { });
  return mushafShell(p, list);
}
function afterMushaf() {
  if (M.i >= list_len() || M.i < 0) M.i = -1;
  if (M.autoplay) { M.autoplay = false; playAt(0); return; }
  if (M.focus) { const f = M.focus; M.focus = null; const el = $(`.ay[data-s="${f.s}"][data-a="${f.a}"]`); if (el) { el.classList.add('cur'); el.scrollIntoView({ block: 'center' }); setTimeout(() => el.classList.remove('cur'), 2500); } }
  else if (M.playing && M.i >= 0) mark(M.i);
}
const list_len = () => M.ayahs.length;
const mwOn = () => !!$('#mw');
function mark(i) {
  $$('.ay.cur').forEach(e => e.classList.remove('cur'));
  const el = $(`.ay[data-i="${i}"]`); if (el) { el.classList.add('cur'); const r = el.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 190) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  const x = M.ayahs[i], now = $('#mp-now'); if (x && now) now.textContent = `سورة ${surahName(x.s)} — آية ${x.a}` + (M.repeat > 1 ? ` (المرة ${M.rep + 1} من ${M.repeat})` : '');
}
function srcUrl(x, fb) {
  const r = M.reciter;
  if (fb && r.en) return `https://cdn.islamic.network/quran/audio/${r.en.split('/')[0]}/${r.en.split('/')[1]}/${x.g}.mp3`;
  return `https://everyayah.com/data/${r.ea}/${pad(x.s, 3)}${pad(x.a, 3)}.mp3`;
}
function ensureAudio() {
  if (M.audio) return M.audio;
  const a = M.audio = new Audio(); a.preload = 'auto';
  a.addEventListener('ended', () => {
    if (M.rep + 1 < M.repeat) { M.rep++; mark(M.i); a.currentTime = 0; a.play().catch(() => { }); return; }
    M.rep = 0;
    if (M.i + 1 < M.ayahs.length) playAt(M.i + 1);
    else if (M.page < 604) { M.autoplay = true; location.hash = '#/quran/' + (M.page + 1); }
    else stopAudio();
  });
  a.addEventListener('error', () => {
    const x = M.ayahs[M.i]; if (!M.playing || !x) return;
    if (!M.fallback && M.reciter.en) { M.fallback = true; a.src = srcUrl(x, true); a.playbackRate = M.rate; a.play().catch(() => { }); return; }
    stopAudio(); toast('تعذّر تشغيل صوت هذا القارئ الآن. جرّب قارئًا آخر أو تحقق من الاتصال.', true);
  });
  return a;
}
function setToggle() { const b = $('#mp-toggle'); if (b) b.textContent = M.playing ? '⏸' : '▶'; }
function playAt(i) {
  const x = M.ayahs[i]; if (!x) return;
  const a = ensureAudio(); M.i = i; M.rep = M.i === i ? M.rep : 0; M.playing = true; M.fallback = false;
  a.src = srcUrl(x, false); a.playbackRate = M.rate;
  a.play().then(() => { }, () => { M.playing = false; setToggle(); toast('اضغط تشغيل مرة أخرى للبدء', true); });
  mark(i); setToggle();
}
function stopAudio() { if (M.audio) { M.audio.pause(); } M.playing = false; M.rep = 0; $$('.ay.cur').forEach(e => e.classList.remove('cur')); setToggle(); const n = $('#mp-now'); if (n) n.textContent = ''; }
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/quran')) { stopAudio(); closeSheet(); } });
ACT['mp-toggle'] = () => {
  if (M.playing) { M.audio.pause(); M.playing = false; setToggle(); return; }
  if (M.audio && M.i >= 0 && M.audio.src && M.audio.paused && M.audio.currentTime > 0 && !M.audio.ended) { M.playing = true; M.audio.play().catch(() => { }); setToggle(); mark(M.i); return; }
  M.rep = 0; playAt(Math.max(0, M.i));
};
ACT['mp-next'] = () => { M.rep = 0; if (M.i + 1 < M.ayahs.length) playAt(M.i + 1); else if (M.page < 604) { M.autoplay = true; location.hash = '#/quran/' + (M.page + 1); } };
ACT['mp-prev'] = () => { M.rep = 0; if (M.i > 0) playAt(M.i - 1); else if (M.page > 1) { M.autoplay = false; toast('انتقل للوجه السابق ثم اضغط تشغيل'); location.hash = '#/quran/' + (M.page - 1); } };
CHG['m-reciter'] = el => { M.s('reciter', el.value); if (M.playing) { M.rep = 0; playAt(M.i); } };
CHG['m-repeat'] = el => { M.s('repeat', el.value); M.rep = 0; };
CHG['m-rate'] = el => { M.s('rate', el.value); if (M.audio) M.audio.playbackRate = +el.value; };
CHG['m-surah'] = el => { stopAudio(); location.hash = '#/quran/' + SURAH_PAGE[+el.value - 1]; };
CHG['m-juz'] = el => { stopAudio(); location.hash = '#/quran/' + juzPage(+el.value); };
CHG['m-page'] = el => { stopAudio(); location.hash = '#/quran/' + clampP(el.value); };
ACT['m-go'] = el => { const p = clampP(el.dataset.p); const keep = M.playing; if (!keep) stopAudio(); location.hash = '#/quran/' + p; window.scrollTo(0, 0); };
ACT['m-fs'] = el => { const v = Math.max(1.2, Math.min(3.2, M.fs + parseFloat(el.dataset.d))); M.s('fs', v.toFixed(2)); const w = $('#mw'); if (w) w.style.setProperty('--mz', v + 'rem'); };
ACT['m-mode'] = () => { const nx = { '': 'paper', paper: 'night', night: '' }[M.mode]; M.s('mode', nx); App.render(); };
ACT['m-hide'] = () => { M.s('hide', M.hide ? '0' : '1'); App.render(); };

// ---- نافذة الآية: تفسير وعلامة ونسخ
function closeSheet() { const o = $('.sheet'); if (o) o.remove(); }
ACT['sheet-close'] = closeSheet;
ACT['m-ay'] = el => {
  const s = +el.dataset.s, a = +el.dataset.a, i = +el.dataset.i, x = M.ayahs[i];
  if (!x) return;
  if (M.hide && !el.classList.contains('shown')) { el.classList.add('shown'); }
  closeSheet();
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.dataset.s = s; sh.dataset.a = a; sh.dataset.i = i;
  const has = M.marks.some(m => m.s === s && m.a === a);
  sh.innerHTML = val(html`<header><h3>سورة ${surahName(s)} — الآية ${a}</h3><button class="btn ghost iconbtn" data-act="sheet-close" aria-label="إغلاق">${icon('x')}</button></header>
    <div class="sb"><div class="ayq">${x.t} ﴿${AR_DIG(a)}﴾</div>
    <div class="row" style="margin-bottom:12px"><button class="btn sm" data-act="m-play-here" data-i="${i}">▶ استماع من هنا</button><button class="btn sm sec" data-act="m-mark" data-s="${s}" data-a="${a}" id="sh-mark">${has ? 'إزالة العلامة' : 'حفظ علامة'}</button><button class="btn sm sec" data-act="m-copy" data-i="${i}">${icon('copy')} نسخ</button></div>
    <div class="field"><label class="f">التفسير</label><select data-change="m-tafsir" aria-label="اختيار التفسير">${TAFSIRS.map(t => html`<option value="${t.slug}" ${t.slug === M.tafsir.slug ? 'selected' : ''}>${t.name}</option>`)}</select></div>
    <div class="tafsir" id="tafsir-box" aria-live="polite">${spinner()}</div></div>`);
  document.body.appendChild(sh);
  loadTafsir(s, a);
};
async function loadTafsir(s, a) {
  const box = $('#tafsir-box'); if (!box) return;
  const t = M.tafsir, key = t.slug + '/' + s + '/' + a;
  box.innerHTML = val(spinner());
  try {
    let txt = M.tcache.get(key);
    if (txt == null) {
      const j = await fetchJSON(`https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${t.slug}/${s}/${a}.json`);
      txt = (j && (j.text || j.tafsir || j.content || (typeof j === 'string' ? j : ''))) || '';
      if (typeof txt !== 'string') txt = String(txt);
      M.tcache.set(key, txt);
    }
    const cur = $('.sheet'); if (!cur || +cur.dataset.s !== s || +cur.dataset.a !== a) return;
    box.textContent = txt.trim() || 'لا يوجد تفسير لهذه الآية في هذا الكتاب (قد يكون تفسيرها مع آية مجاورة).';
  } catch (e) { box.innerHTML = val(html`<div class="err">${e.message}</div><p><button class="btn sm" data-act="m-tafsir-retry">إعادة المحاولة</button></p>`); }
}
CHG['m-tafsir'] = el => { M.s('tafsir', el.value); const sh = $('.sheet'); if (sh) loadTafsir(+sh.dataset.s, +sh.dataset.a); };
ACT['m-tafsir-retry'] = () => { const sh = $('.sheet'); if (sh) loadTafsir(+sh.dataset.s, +sh.dataset.a); };
ACT['m-play-here'] = el => { closeSheet(); M.rep = 0; playAt(+el.dataset.i); };
ACT['m-copy'] = el => { const x = M.ayahs[+el.dataset.i]; if (x) copyText(`${x.t} ﴿${x.a}﴾ [${surahName(x.s)}]`); };
ACT['m-mark'] = el => {
  const s = +el.dataset.s, a = +el.dataset.a; let ms = M.marks;
  const i = ms.findIndex(m => m.s === s && m.a === a);
  if (i >= 0) ms.splice(i, 1); else ms.unshift({ s, a, p: M.page });
  M.s('marks', JSON.stringify(ms.slice(0, 200)));
  const sp = $(`.ay[data-s="${s}"][data-a="${a}"]`); if (sp) sp.classList.toggle('bm', i < 0);
  el.textContent = i >= 0 ? 'حفظ علامة' : 'إزالة العلامة'; toast(i >= 0 ? 'أُزيلت العلامة' : 'حُفظت العلامة');
};

// ---- الفهرس
ACT['m-index'] = () => {
  const draw = tab => {
    const box = $('#mi-body'); if (!box) return;
    let body;
    if (tab === 'surah') body = html`<div class="mindex">${S.quran.map(s => html`<button data-act="m-goto" data-p="${SURAH_PAGE[s.n - 1]}"><span class="n">${s.n}</span><span>${s.name}</span></button>`)}</div>`;
    else if (tab === 'juz') body = html`<div class="mindex">${Array.from({ length: 30 }, (_, i) => html`<button data-act="m-goto" data-p="${juzPage(i + 1)}"><span class="n">${i + 1}</span><span>الجزء ${i + 1}</span></button>`)}</div>`;
    else { const ms = M.marks; body = ms.length ? html`<div class="mindex">${ms.map(m => html`<button data-act="m-goto-ay" data-s="${m.s}" data-a="${m.a}" data-p="${m.p}"><span class="n">${m.a}</span><span>${surahName(m.s)}</span></button>`)}</div>` : emptyState('لم تحفظ علامات بعد. المس أي آية ثم «حفظ علامة».', 'book'); }
    box.innerHTML = val(body);
    $$('#mi-tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === tab));
  };
  App._miDraw = draw;
  openModal({ title: 'الفهرس', wide: true, body: html`<div class="seg" id="mi-tabs" style="margin-bottom:12px"><button data-act="mi-tab" data-v="surah" class="on">السور</button><button data-act="mi-tab" data-v="juz">الأجزاء</button><button data-act="mi-tab" data-v="marks">العلامات</button></div><div id="mi-body"></div>`, onOpen: () => draw('surah') });
};
ACT['mi-tab'] = el => App._miDraw && App._miDraw(el.dataset.v);
ACT['m-goto'] = el => { ACT['close-modal'](); stopAudio(); location.hash = '#/quran/' + clampP(el.dataset.p); window.scrollTo(0, 0); };
ACT['m-goto-ay'] = el => { ACT['close-modal'](); stopAudio(); M.focus = { s: +el.dataset.s, a: +el.dataset.a }; const p = clampP(el.dataset.p); if (location.hash === '#/quran/' + p) App.render(); else location.hash = '#/quran/' + p; };

// رابط «افتح في المصحف» لنطاق حفظ/واجب
function mlink(r) { return r && r.from_surah ? html` <a class="chip gold" href="#/quran/ayah/${r.from_surah}/${r.from_ayah}" title="افتح في المصحف">${icon('book')} المصحف</a>` : ''; }
