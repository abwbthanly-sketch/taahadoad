'use strict';
/* ربط الأحداث العامة وتشغيل التطبيق (متوافق مع سياسة CSP: بلا أحداث مضمنة) */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el, e);
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]');
  if (el && CHG[el.dataset.change]) CHG[el.dataset.change](el, e);
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-input]');
  if (el && CHG[el.dataset.input]) CHG[el.dataset.input](el, e);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]');
  if (f) { e.preventDefault(); if (FORM[f.dataset.form]) FORM[f.dataset.form](f, e); }
});
// تموّج خفيف عند لمس الأزرار
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('.btn'); if (!b || b.disabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, s = document.createElement('span');
  s.className = 'rip'; s.style.width = s.style.height = d + 'px'; s.style.left = (e.clientX - r.left - d / 2) + 'px'; s.style.top = (e.clientY - r.top - d / 2) + 'px';
  b.appendChild(s); setTimeout(() => s.remove(), 650);
});
window.addEventListener('hashchange', () => { if (S.me) App.render(); });
window.addEventListener('error', e => { if (S.me) console.error(e.message); });
App.boot();
