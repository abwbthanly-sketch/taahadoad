'use strict';
/* ===== التسميع الصوتي (على طريقة ترتيل) =====
   يستمع التطبيق إلى القراءة عبر التعرف على الكلام في المتصفح (Chrome)،
   ثم يطابق الكلمات المسموعة مع نص الآيات كلمةً كلمة: الصحيح أخضر، والمتروك أحمر.
   المطابقة دالة بحتة (TM.align) تُختبر دون ميكروفون. */

const TM = {
  // تطبيع عربي: حذف التشكيل والعلامات القرآنية والتطويل، وتوحيد الألف والياء والتاء المربوطة
  norm(s) {
    return String(s || '')
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]/g, '')
      .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
      .replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064A')
      .replace(/[^\u0621-\u063A\u0641-\u064A]/g, '');
  },
  // صيغتان للكلمة العثمانية: الألف الخنجرية تُحذف أو تُحوَّل ألفًا (هذا / هاذا)
  forms(token) {
    const A = TM.norm(token.replace(/\u0670/g, '\u0627')), B = TM.norm(token);
    return [...new Set([A, B])].filter(Boolean);
  },
  lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  },
  // تقارب سلسلتين: الكلمات القصيرة تُطابَق حرفيًا، والأطول يُسمح فيها بخطأ أو خطأين
  similar(f, w) {
    if (f === w) return true;
    const L = Math.max(f.length, w.length);
    if (L < 4) return false;
    return TM.lev(f, w) <= (L >= 8 ? 2 : 1);
  },
  close(e, w) { return e.forms.some(f => TM.similar(f, w)); },
  spoken(heard, E) {
    let t = String(heard || '').split(/\s+/).map(TM.norm).filter(Boolean);
    // نتجاهل الاستعاذة والبسملة في أول الكلام إن لم تكونا من نص النطاق
    const strip = seq => {
      if (!t.length || !TM.similar(seq[0], t[0])) return;
      let i = 0; while (i < seq.length && i < t.length && TM.similar(seq[i], t[i])) i++;
      t = t.slice(i);
    };
    strip(['اعوذ', 'بالله', 'من', 'الشيطان', 'الرجيم']);
    if (!(E && E[0] && E[0].forms.some(f => f.startsWith('بسم')))) strip(['بسم', 'الله', 'الرحمن', 'الرحيم']);
    return t;
  },
  // تحويل الآيات إلى كلمات للعرض والمطابقة
  build(list) {
    const items = [], E = []; let prevS = null;
    for (const x of list) {
      if (x.s !== prevS) { items.push({ k: 'surah', s: x.s, first: x.a === 1 }); prevS = x.s; }
      for (const tok of String(x.t).split(/\s+/).filter(Boolean)) {
        const f = TM.forms(tok);
        if (f.length) { E.push({ forms: f, a: x.a, s: x.s, t: tok }); items.push({ k: 'word', t: tok, e: E.length - 1 }); }
        else items.push({ k: 'mark', t: tok });
      }
      items.push({ k: 'end', a: x.a });
    }
    return { items, E };
  },
  // المحاذاة: st[i] = 0 لم تُقرأ بعد، 1 صحيحة، 2 متروكة؛ p = موضع القارئ الحالي
  align(E, W) {
    const n = E.length, st = new Array(n).fill(0), LOOK = 5; let p = 0, extra = 0;
    for (let k = 0; k < W.length && p < n; k++) {
      const w = W[k]; let hit = -1, take = 1, span = 1;
      for (let j = p; j < Math.min(n, p + LOOK + 1) && hit < 0; j++) {
        if (TM.close(E[j], w)) { hit = j; break; }
        if (k + 1 < W.length && TM.close(E[j], w + W[k + 1])) { hit = j; take = 2; break; }   // كلمتان مسموعتان = كلمة واحدة
        if (j + 1 < n && E[j].forms.some(a => E[j + 1].forms.some(b => TM.similar(a + b, w)))) { hit = j; span = 2; break; }   // كلمة مسموعة = كلمتان
      }
      if (hit < 0) { extra++; continue; }
      for (let i = p; i < hit; i++) st[i] = 2;
      for (let i = hit; i < hit + span; i++) st[i] = 1;
      p = hit + span; k += take - 1;
    }
    return { st, p, extra };
  },
  summary(st) {
    let ok = 0, miss = 0, rest = 0;
    st.forEach(v => v === 1 ? ok++ : v === 2 ? miss++ : rest++);
    const total = st.length, reach = ok + miss;
    return { total, ok, miss, rest, acc: total ? Math.round(100 * ok / total) : 0, accReach: reach ? Math.round(100 * ok / reach) : 0 };
  },
};

const getSRC = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const TS = { mode: 'text', range: null, sid: null, items: [], E: [], heard: '', base: '', listening: false, rec: null, r: null, t0: 0, hints: 0, hintE: -1, hintUntil: 0, raf: 0, lastP: -1, saved: false, n: 0 };
const tmStaff = () => S.me && S.me.role !== 'student';

function tmStopRec() {
  TS.listening = false;
  const r = TS.rec; TS.rec = null;
  if (r) { r.onend = r.onresult = r.onerror = null; try { r.abort(); } catch (e) { } }
  tmMicUi();
}
function tmMicUi() {
  const b = $('#tm-mic'); if (!b) return;
  b.classList.toggle('on', TS.listening);
  b.setAttribute('aria-label', TS.listening ? 'إيقاف الاستماع' : 'ابدأ الاستماع');
  const s = $('#tm-state'); if (s) s.textContent = TS.listening ? 'أسمعك… اقرأ الآن' : (TS.t0 ? 'متوقف مؤقتًا — اضغط الميكروفون للمتابعة' : 'اضغط الميكروفون وابدأ القراءة');
}
function tmMsg(t) { const m = $('#tm-msg'); if (m) { m.textContent = t || ''; m.hidden = !t; } }

function tmStartRec() {
  const r = new (getSRC())(); TS.rec = r;
  r.lang = 'ar-SA'; r.interimResults = true; r.maxAlternatives = 1;
  r.continuous = !/Android/i.test(navigator.userAgent);   // أندرويد يكرّر النتائج في الوضع المستمر، فنعيد التشغيل بعد كل جملة
  r.onresult = ev => {
    let s = '';
    for (let i = 0; i < ev.results.length; i++) s += ' ' + ev.results[i][0].transcript;
    TS.heard = (TS.base + ' ' + s).trim(); tmSchedule();
  };
  r.onerror = ev => {
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { tmStopRec(); tmMsg('لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات الموقع في المتصفح ثم أعد المحاولة.'); }
    else if (ev.error === 'network') { tmStopRec(); tmMsg('التعرف على الصوت يحتاج اتصالًا بالإنترنت. تأكد من اتصالك وأعد المحاولة.'); }
    else if (ev.error === 'audio-capture') { tmStopRec(); tmMsg('لم يُعثر على ميكروفون في الجهاز.'); }
  };
  r.onend = () => {
    TS.base = TS.heard;
    if (TS.listening && TS.rec === r) setTimeout(() => { if (TS.listening && TS.rec === r) tmStartRec(); }, 150);
    else tmMicUi();
  };
  try { r.start(); } catch (e) { /* قيد التشغيل */ }
}
ACT['tm-mic'] = () => {
  if (!getSRC()) { tmMsg('متصفحك لا يدعم التعرف على الصوت. استعمل Chrome على الأندرويد أو الكمبيوتر.'); return; }
  if (TS.listening) { tmStopRec(); return; }
  tmMsg(''); if (!TS.t0) TS.t0 = Date.now();
  TS.listening = true; TS.base = TS.heard; tmMicUi(); tmStartRec();
};

function tmSchedule() { if (!TS.raf) TS.raf = requestAnimationFrame(() => { TS.raf = 0; tmPaint(); }); }
function tmPaint() {
  const box = $('#tm-text'); if (!box) return;
  const r = TM.align(TS.E, TM.spoken(TS.heard, TS.E)); TS.r = r;
  const mem = TS.mode === 'memory', hintOn = Date.now() < TS.hintUntil;
  let out = '';
  for (const it of TS.items) {
    if (it.k === 'surah') out += `<div class="msurah">سورة ${esc(surahName(it.s))}</div>` + (it.first && it.s !== 1 && it.s !== 9 ? '<div class="mbasmala">بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ</div>' : '');
    else if (it.k === 'end') out += `<span class="no">﴿${AR_DIG(it.a)}﴾</span> `;
    else if (it.k === 'mark') out += `<span class="tmark">${esc(it.t)}</span> `;
    else {
      const v = r.st[it.e], cur = it.e === r.p && TS.listening;
      let c = v === 1 ? 'ok' : v === 2 ? 'miss' : (cur && !mem ? 'cur' : '');
      if (mem && v === 0 && !(hintOn && it.e === TS.hintE)) c += ' hid';
      if (mem && v === 0 && hintOn && it.e === TS.hintE) c += ' hint';
      out += `<span class="tw ${c}" data-e="${it.e}">${esc(it.t)}</span> `;
    }
  }
  box.innerHTML = out;
  const s = TM.summary(r.st);
  const bar = $('#tm-bar'); if (bar) bar.style.width = Math.round(100 * (s.ok + s.miss) / Math.max(1, s.total)) + '%';
  const c = $('#tm-count'); if (c) c.textContent = `${AR_DIG(s.ok)} صحيحة · ${AR_DIG(s.miss)} متروكة · ${AR_DIG(s.rest)} متبقية`;
  const h = $('#tm-heard'); if (h) h.textContent = TS.heard ? 'سمعتُ: ' + TS.heard.split(/\s+/).slice(-12).join(' ') : '';
  if (r.p !== TS.lastP) { TS.lastP = r.p; const oks = box.querySelectorAll('.tw.ok'), cw = box.querySelector('.tw.cur') || oks[oks.length - 1]; if (cw && cw.scrollIntoView) cw.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  if (s.total && s.ok + s.miss === s.total && TS.listening) { tmStopRec(); toast('أتممتَ النطاق كله، ما شاء الله. اضغط «إنهاء» لرؤية النتيجة.'); }
}

ACT['tm-mode'] = el => {
  TS.mode = el.dataset.m;
  $$('[data-act=tm-mode]').forEach(b => b.classList.toggle('on', b.dataset.m === TS.mode));
  const h = $('#tm-hint'); if (h) h.hidden = TS.mode !== 'memory';
  if ($('#tm-text')) tmPaint();
};
ACT['tm-hint'] = () => {
  if (!TS.r) return;
  const e = TS.r.st.indexOf(0); if (e < 0) return;
  TS.hints++; TS.hintE = e; TS.hintUntil = Date.now() + 2600; tmPaint(); setTimeout(tmSchedule, 2700);
};

// ---------------------------------------------------------------- صفحة الإعداد
function tmRangeVals() {
  const g = id => parseInt(($(id) || {}).value, 10);
  return { fs: g('#tm-fs'), fa: g('#tm-fa'), ts: g('#tm-ts'), ta: g('#tm-ta') };
}
CHG['tm-surah'] = el => {
  const fs = +$('#tm-fs').value, ts = +$('#tm-ts').value, mx = n => S.quran[n - 1].ayahs;
  if (el.id === 'tm-fs') { $('#tm-ts').value = fs; $('#tm-fa').value = 1; $('#tm-ta').value = Math.min(mx(fs), 10); }
  else if (ts < fs) { $('#tm-fs').value = ts; $('#tm-fa').value = 1; }
  const f = +$('#tm-fs').value, t = +$('#tm-ts').value;
  $('#tm-fa').max = mx(f); $('#tm-ta').max = mx(t);
  if (el.id === 'tm-ts' && t !== f) $('#tm-ta').value = Math.min(mx(t), 10);
};
function tmSetRange(fs, fa, ts, ta) {
  $('#tm-fs').value = fs; $('#tm-ts').value = ts; $('#tm-fa').value = fa; $('#tm-ta').value = ta;
  $('#tm-fa').max = S.quran[fs - 1].ayahs; $('#tm-ta').max = S.quran[ts - 1].ayahs;
}
ACT['tm-pick'] = el => tmSetRange(+el.dataset.fs, +el.dataset.fa, +el.dataset.ts, +el.dataset.ta);
CHG['tm-student'] = async el => { TS.sid = +el.value || null; await tmHist(); };

async function tmHist() {
  const box = $('#tm-hist'); if (!box) return;
  if (!TS.sid) { box.innerHTML = ''; box.hidden = true; return; }
  try {
    const d = await GET('/api/students/' + TS.sid + '/tasmee');
    box.hidden = false;
    box.innerHTML = val(html`<h3>${icon('clock')} آخر التسميعات</h3>
      ${d.count ? html`<p class="small muted" style="margin-top:0">${fnum(d.count)} جلسة · أفضل نتيجة ${d.best}% · متوسط آخر ١٠ جلسات ${d.avg10}%</p>
      <div class="tm-list">${d.items.slice(0, 8).map(x => html`<div class="tm-row"><span class="chip ${x.accuracy >= 90 ? 'green' : x.accuracy >= 70 ? 'gold' : 'gray'}">${x.accuracy}%</span><span class="grow">${rangeText(x)}</span><span class="muted small">${fmtDs(x.date)}</span></div>`)}</div>`
        : html`<p class="muted" style="margin:0">لا توجد تسميعات محفوظة بعد.</p>`}`);
  } catch (e) { box.hidden = true; }
}

route('/tasmee', async () => {
  tmStopRec(); TS.heard = TS.base = ''; TS.t0 = 0; TS.hints = 0; TS.saved = false;
  if (!S.quran) S.quran = (await GET('/api/quran')).surahs;
  const staff = tmStaff(); let students = [], asg = [];
  if (staff) students = (await GET('/api/students')).students || [];
  else { TS.sid = S.me.id; try { asg = ((await GET('/api/assignments?status=pending')).assignments || []).filter(a => a.from_surah).slice(0, 4); } catch (e) { } }
  if (staff && !students.find(x => x.id === TS.sid)) TS.sid = null;
  const sel = TS.range || { fs: 112, fa: 1, ts: 112, ta: 4 };
  return html`<div class="page-head"><h2>التسميع الصوتي</h2><p class="muted" style="margin:4px 0 0">اقرأ بصوتك، فيتابعك التطبيق كلمةً كلمة: الصحيح أخضر والمتروك أحمر.</p></div>
  <div class="card" id="tm-root">
    ${staff ? html`<div class="field"><label class="f">الطالب</label><select id="tm-student" data-change="tm-student"><option value="">— اختر الطالب —</option>${students.map(x => html`<option value="${x.id}" ${x.id === TS.sid ? 'selected' : ''}>${x.name} — ${x.class_name}</option>`)}</select></div>` : ''}
    ${asg.length ? html`<div class="field"><label class="f">واجباتك المطلوبة</label><div class="row">${asg.map(a => html`<button type="button" class="chip read" data-act="tm-pick" data-fs="${a.from_surah}" data-fa="${a.from_ayah}" data-ts="${a.to_surah}" data-ta="${a.to_ayah}">${rangeText(a)}</button>`)}</div></div>` : ''}
    <div class="grid2 tm-range">
      <div class="field"><label class="f">من سورة</label><select id="tm-fs" data-change="tm-surah">${raw(surahOptions(sel.fs))}</select></div>
      <div class="field"><label class="f">من آية</label><input id="tm-fa" type="number" min="1" max="${S.quran[sel.fs - 1].ayahs}" value="${sel.fa}" inputmode="numeric"></div>
      <div class="field"><label class="f">إلى سورة</label><select id="tm-ts" data-change="tm-surah">${raw(surahOptions(sel.ts))}</select></div>
      <div class="field"><label class="f">إلى آية</label><input id="tm-ta" type="number" min="1" max="${S.quran[sel.ts - 1].ayahs}" value="${sel.ta}" inputmode="numeric"></div>
    </div>
    <div class="field"><label class="f">طريقة التسميع</label><div class="seg"><button type="button" data-act="tm-mode" data-m="text" class="${TS.mode === 'text' ? 'on' : ''}">مع النص</button><button type="button" data-act="tm-mode" data-m="memory" class="${TS.mode === 'memory' ? 'on' : ''}">من الحفظ</button></div>
      <p class="small muted" style="margin:6px 0 0">«مع النص» تقرأ والنص أمامك. «من الحفظ» يُخفى النص وتظهر كل كلمة عندما تقولها.</p></div>
    <div class="err" id="tm-err" hidden role="alert"></div>
    <button class="btn gold" data-act="tm-start">${icon('mic')} ابدأ التسميع</button>
    ${getSRC() ? '' : html`<p class="err" style="margin-top:10px">متصفحك لا يدعم التعرف على الصوت. استعمل Chrome على الأندرويد أو الكمبيوتر.</p>`}
  </div>
  <div class="card" id="tm-hist" hidden></div>
  <p class="small muted">التعرف على الصوت يتم عبر المتصفح ويحتاج إنترنت، وقد تختلف دقته من جهاز لآخر. هذه الأداة للتدريب، وحكم المعلم هو المعتمد.</p>`;
});

ACT['tm-start'] = async el => {
  const err = $('#tm-err'), fail = m => { err.textContent = m; err.hidden = false; };
  err.hidden = true;
  const { fs, fa, ts, ta } = tmRangeVals();
  if ([fs, fa, ts, ta].some(x => !Number.isInteger(x) || x < 1)) return fail('أكمل السورة والآيات.');
  if (fa > S.quran[fs - 1].ayahs || ta > S.quran[ts - 1].ayahs) return fail('رقم الآية أكبر من عدد آيات السورة.');
  if (fs > ts || (fs === ts && fa > ta)) return fail('بداية النطاق بعد نهايته.');
  if (tmStaff() && !TS.sid) return fail('اختر الطالب أولًا.');
  el.disabled = true;
  try {
    const list = await rangeAyahs(fs, fa, ts, ta);
    if (!list.length) throw new Error('لم يصل نص الآيات.');
    if (list.length > 100) throw new Error('اختر نطاقًا أقصر (حتى ١٠٠ آية في الجلسة الواحدة).');
    TS.range = { fs, fa, ts, ta };
    const b = TM.build(list); TS.items = b.items; TS.E = b.E;
    TS.heard = TS.base = ''; TS.t0 = 0; TS.hints = 0; TS.saved = false; TS.lastP = -1; TS.r = null;
    tmSession();
  } catch (e) { fail(e.message || 'تعذر تحميل النص'); } finally { el.disabled = false; }
};

function tmSession() {
  const r = TS.range, root = $('#tm-root'); if (!root) return;
  root.innerHTML = val(html`<div class="row" style="justify-content:space-between"><b>${rangeText({ from_surah: r.fs, from_ayah: r.fa, to_surah: r.ts, to_ayah: r.ta })}</b><button class="btn ghost sm" data-act="tm-new">نطاق آخر</button></div>
    <div class="progress" style="margin:10px 0 4px"><i id="tm-bar" style="width:0%"></i></div><div class="small muted" id="tm-count"></div>
    <div class="err" id="tm-msg" hidden role="alert" style="margin-top:8px"></div>
    <div id="tm-text" class="mtext tm-text" aria-live="polite"></div>
    <div class="small muted tm-heard" id="tm-heard"></div>
    <div class="tm-ctl"><button class="btn sec" id="tm-hint" data-act="tm-hint" ${TS.mode === 'memory' ? '' : 'hidden'}>${icon('eye')} تلميح</button>
      <button type="button" class="tm-mic" id="tm-mic" data-act="tm-mic" aria-label="ابدأ الاستماع">${icon('mic')}</button>
      <button class="btn" data-act="tm-finish">إنهاء وعرض النتيجة</button></div>
    <div class="tm-state small muted" id="tm-state"></div>
    <div class="seg" style="margin-top:12px"><button type="button" data-act="tm-mode" data-m="text" class="${TS.mode === 'text' ? 'on' : ''}">مع النص</button><button type="button" data-act="tm-mode" data-m="memory" class="${TS.mode === 'memory' ? 'on' : ''}">من الحفظ</button></div>`);
  const hb = $('#tm-hist'); if (hb) hb.hidden = true;
  tmMicUi(); tmPaint();
  window.scrollTo(0, 0);
}
ACT['tm-new'] = () => { tmStopRec(); App.render(); };

ACT['tm-finish'] = () => {
  tmStopRec();
  const st = (TS.r || TM.align(TS.E, [])).st, s = TM.summary(st), secs = TS.t0 ? Math.round((Date.now() - TS.t0) / 1000) : 0;
  TS.res = { ...s, secs };
  if (!s.ok && !s.miss) { toast('لم أسمع قراءة بعد. اضغط الميكروفون وابدأ.'); return; }
  const missed = []; st.forEach((v, i) => { if (v === 2 && missed.length < 14) missed.push(TS.E[i]); });
  const mm = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
  $('#tm-root').innerHTML = val(html`<div class="tm-sum">
    <div class="tm-ring">${ring(s.acc, s.acc + '%', 'من النطاق')}</div>
    <div class="grow">
      <h3 style="margin:0 0 6px">${s.acc >= 90 ? 'ما شاء الله، تسميع متقن' : s.acc >= 70 ? 'جيد، وتحتاج إلى مراجعة بسيطة' : 'تحتاج إلى مزيد من المراجعة'}</h3>
      <div class="row"><span class="chip green">${fnum(s.ok)} صحيحة</span><span class="chip red">${fnum(s.miss)} متروكة</span><span class="chip gray">${fnum(s.rest)} لم تُقرأ</span>${TS.hints ? html`<span class="chip gold">${fnum(TS.hints)} تلميح</span>` : ''}<span class="chip gray">${mm}</span></div>
      <p class="small muted" style="margin:8px 0 0">إتقانك فيما قرأتَ: <b>${s.accReach}%</b></p>
    </div></div>
    ${missed.length ? html`<div class="tm-missed"><b>كلمات تحتاج إلى مراجعة</b><div class="row" style="margin-top:6px">${missed.map(m => html`<span class="chip miss">${m.t} <small>(آية ${AR_DIG(m.a)})</small></span>`)}</div></div>` : ''}
    <div class="row" style="margin-top:14px"><button class="btn" data-act="tm-save" id="tm-save">${icon('check')} حفظ النتيجة</button><button class="btn sec" data-act="tm-again">أعد التسميع</button><button class="btn ghost" data-act="tm-new">نطاق آخر</button></div>`);
};
ACT['tm-again'] = () => { TS.heard = TS.base = ''; TS.t0 = 0; TS.hints = 0; TS.saved = false; TS.lastP = -1; TS.r = null; tmSession(); };
ACT['tm-save'] = async el => {
  if (TS.saved || !TS.res) return;
  el.disabled = true;
  try {
    const r = TS.range, s = TS.res;
    await POST('/api/tasmee', { student_id: TS.sid, from_surah: r.fs, from_ayah: r.fa, to_surah: r.ts, to_ayah: r.ta, mode: TS.mode, total_words: s.total, ok_words: s.ok, missed_words: s.miss + s.rest, hints: Math.min(TS.hints, s.total), seconds: s.secs });
    TS.saved = true; el.textContent = 'تم الحفظ'; toast('حُفظت نتيجة التسميع في ملف الطالب');
  } catch (e) { el.disabled = false; toast(e.message || 'تعذر الحفظ', 'err'); }
};

// بطاقة التسميع في ملف الطالب
async function tmProfile() {
  const box = $('#tm-prof'); if (!box || box.dataset.done) return;
  box.dataset.done = '1';
  try {
    const d = await GET('/api/students/' + box.dataset.sid + '/tasmee');
    if (!d.count) { if (S.me.role === 'student') { box.hidden = false; box.innerHTML = val(html`<h3>${icon('mic')} التسميع الصوتي</h3><p class="muted" style="margin:0 0 10px">سمّع واجبك بصوتك ويتابعك التطبيق كلمةً كلمة.</p><a class="btn" href="#/tasmee">ابدأ أول تسميع</a>`); } return; }
    box.hidden = false;
    box.innerHTML = val(html`<h3>${icon('mic')} التسميع الصوتي</h3>
      <div class="row"><span class="chip gray">${fnum(d.count)} جلسة</span><span class="chip green">أفضل نتيجة ${d.best}%</span><span class="chip gold">المتوسط ${d.avg10}%</span></div>
      <div class="tm-list" style="margin-top:10px">${d.items.slice(0, 3).map(x => html`<div class="tm-row"><span class="chip ${x.accuracy >= 90 ? 'green' : x.accuracy >= 70 ? 'gold' : 'gray'}">${x.accuracy}%</span><span class="grow">${rangeText(x)}</span><span class="muted small">${fmtDs(x.date)}</span></div>`)}</div>
      ${S.me.role === 'student' ? html`<p style="margin:10px 0 0"><a class="btn sm" href="#/tasmee">تسميع جديد</a></p>` : ''}`);
  } catch (e) { /* لا شيء */ }
}
const _render5 = App.render.bind(App);
App.render = async function () { if (!/^#\/tasmee/.test(location.hash)) tmStopRec(); await _render5(); tmProfile(); if (/^#\/tasmee/.test(location.hash)) tmHist(); };
const _mountTab5 = mountTab;
mountTab = function () { _mountTab5(); setTimeout(tmProfile, 0); };
