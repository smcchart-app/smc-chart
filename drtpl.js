/* ============================================================================
   drtpl.js — v112 · نماذج رسم بأسماء (Drawing templates) زي تريدنج فيو
   - «حفظ نموذج الرسم كـ…»: بيحفظ الرسمة المحددة (النوع + العنوان/النص + الألوان +
     السمك + النمط + الشفافية + الامتداد + عرض القناة + حجم/سُمك/موضع النص) باسم من اختياره.
   - الدوس على قالب في القايمة **بيطبّقه فورًا** على الرسمة المحددة (كل الخصائص).
   - مفيش رسمة محددة؟ القالب يبقى ستايل الأداة الجاية (يتحمّل أول ما ترسم).
   - ⭐ يخليه الافتراضي لنوعه · 🗑 يمسحه.
   - محفوظ في localStorage (smcc:drT) وبيتزامن مع الحساب (bucket=settings)،
     وبيتقري من الستور في كل مرة فالتحديث من المزامنة بيظهر على طول.
   ========================================================================== */
(function () {
  if (typeof S === 'undefined' || typeof Pane !== 'function') return;

  const KEY = 'drT';
  const TYPES = { trend: 'خط ترند', ray: 'شعاع', arrow: 'سهم', hline: 'خط أفقي', vline: 'خط رأسي', channel: 'قناة موازية', fork: 'Pitchfork', fib: 'فيبوناتشي', fibext: 'فيبوناتشي امتداد', rect: 'مستطيل', pos: 'صفقة', text: 'نص' };
  /* كل خصيصة بتتحفظ في القالب */
  const STYLE = ['color', 'la', 'w', 'ds', 'dash', 'fa', 'fc', 'exl', 'exr', 'np', 'pl', 'mid', 'cw', 'fs', 'fw', 'tpos', 'tal', 'lpos', 'nobg', 'label'];
  const uid = () => 't' + Math.random().toString(36).slice(2, 8);

  /* القايمة بتتقري من الستور في كل مرة: مزامنة/تاب تاني/إعادة فتح = نفس الحاجة */
  function all() { const a = store.get(KEY, []); return Array.isArray(a) ? a.filter((t) => t && t.name && t.type) : []; }
  function save(arr) { store.set(KEY, arr); render(); }
  const byId = (id) => all().find((t) => t.id === id) || null;
  const defaultFor = (type) => all().find((t) => t.dflt && t.type === type) || null;

  let armed = null;   /* id القالب المختار للأداة الجاية */

  function fromDrawing(d) {
    const t = { id: uid(), name: '', type: d.type, s: {} };
    STYLE.forEach((k) => { if (d[k] !== undefined && d[k] !== null) t.s[k] = d[k]; });
    if (d.type === 'text') { t.s.txt = d.text || ''; t.s.fs = d.fs == null ? S.drD.fs : d.fs; t.s.fw = d.fw == null ? S.drD.fw : d.fw; }
    if (d.type === 'channel') t.s.cw = d.cw != null ? d.cw : (d.pts[2] ? d.pts[2].p - d.pts[0].p : null);
    return t;
  }

  /* بيطبّق كل خصيصة في القالب على الرسمة (مع مراعاة النوع) */
  /* المفاتيح اللي بترجع للافتراضي لو القالب مش حاططها (ستايل بس — مش النص ولا عرض القناة) */
  const RESET = ['color', 'la', 'w', 'ds', 'dash', 'fa', 'fc', 'exl', 'exr', 'np', 'pl', 'mid', 'fs', 'fw', 'tpos', 'tal', 'lpos', 'nobg'];
  function apply(d, t) {
    if (!d || !t || !t.s) return d;
    RESET.forEach((k) => { if (t.s[k] === undefined) { try { delete d[k]; } catch (e) { d[k] = undefined; } } });
    Object.keys(t.s).forEach((k) => {
      if (k === 'txt') return;
      if (k === 'label' && d.type === 'text') return;
      if (k === 'cw' && d.type !== 'channel') return;
      d[k] = t.s[k];
    });
    return d;
  }

  function armedTpl() { const t = armed && byId(armed); return t && t.type ? t : null; }

  /* بيتنادى من Pane.styleNew قبل ما الرسمة تتسجل */
  function applyDefault(d) {
    if (!d) return;
    const t = armedTpl();
    if (t && t.type === d.type) { apply(d, t); armed = null; render(); return; }
    const def = defaultFor(d.type);
    if (def) apply(d, def);
  }

  function armedText() { const t = armedTpl(); return (t && t.type === 'text' && t.s && t.s.txt) ? t.s.txt : ''; }

  /* ------------------------------- واجهة ------------------------------- */
  function sectionHTML(d) {
    const L = all();
    const rows = L.map((t) => `<div class="tg drt"><button class="tb drtA" data-drta="${t.id}" style="flex:1;text-align:start">${t.name}<span class="drtT">${TYPES[t.type] || t.type}</span></button><button class="tb" data-drtf="${t.id}" title="خليه الافتراضي" style="color:${t.dflt ? '#f7c948' : '#787b86'}">★</button><button class="tb" data-drtd="${t.id}" title="مسح القالب" style="color:#ff9e9c">🗑</button></div>`).join('');
    return `<div class="muted">قالب الرسم</div>
      <div class="tg"><button class="tb" id="drTSave" style="flex:1;text-align:start">＋ حفظ نموذج الرسم كـ…</button></div>
      <div class="tg"><button class="tb" id="drTDefApply" style="flex:1;text-align:start">تطبيق قالب الرسم الافتراضي</button></div>
      ${L.length ? `<div id="drTList">${rows}</div>` : '<div class="muted" style="padding:6px 10px">مفيش نماذج محفوظة بعد — احفظ واحد بالاسم وارجع استخدمه في أي وقت.</div>'}`;
  }

  /* بترجع true لو الزرار بتاع القوالب اتعالج */
  function onClick(btn, pane, d) {
    if (!btn) return false;
    const id = btn.getAttribute('data-drta'), del = btn.getAttribute('data-drtd'), fav = btn.getAttribute('data-drtf');

    if (btn.id === 'drTSave') {
      if (!d) { toast('اختار رسمة الأول، وبعدها احفظها كقالب'); return true; }
      const name = d.label || d.text || TYPES[d.type] || d.type;
      if (window.DTXT) window.DTXT.ask('اسم النموذج', name, (v) => {
        const t = fromDrawing(d); t.name = v;
        const L = all(); L.push(t); save(L);
        toast('اتحفظ النموذج: ' + v);
        if (pane && pane.sel) { closeModal(); openDrawOpts(pane); }
      });
      return true;
    }

    if (btn.id === 'drTDefApply') {
      const t = (pane && pane.sel) ? defaultFor(pane.sel.type) : null;
      if (!t) { toast('مفيش قالب افتراضي للنوع ده — اضغط ★ على القالب اللي عايزه'); return true; }
      apply(pane.sel, t); pane.saveDr(); pane.sig = null;
      closeModal(); openDrawOpts(pane);
      toast('اتطبّق القالب الافتراضي: ' + t.name);
      return true;
    }

    if (fav) {
      const L = all(); const t = L.find((x) => x.id === fav); if (!t) return true;
      if (t.dflt) { t.dflt = 0; toast('القالب مبقاش افتراضي'); }
      else { L.forEach((x) => { if (x.type === t.type) x.dflt = 0; }); t.dflt = 1; toast('القالب الافتراضي بقى: ' + t.name); }
      save(L);
      if (pane && pane.sel) { closeModal(); openDrawOpts(pane); }
      return true;
    }

    if (del) {
      const t = byId(del); if (!t) return true;
      const L = all().filter((x) => x.id !== del);
      if (t.dflt) { const n = L.find((x) => x.type === t.type); if (n) n.dflt = 1; }
      save(L);
      if (pane && pane.sel) { closeModal(); openDrawOpts(pane); }
      toast('اتمسح القالب');
      return true;
    }

    if (id) {
      const t = byId(id); if (!t) return true;
      if (pane && pane.sel) {
        /* 1) رسمة محددة: طبّق الستايل عليها فورًا */
        apply(pane.sel, t); pane.saveDr(); pane.sig = null;
        closeModal(); openDrawOpts(pane);
        toast('اتطبّق القالب: ' + t.name);
      } else {
        /* 2) مفيش تحديد: القالب يبقى ستايل الأداة الجاية */
        armed = t.id; render();
        try { setTool(t.type); } catch (e) {}
        closeModal();
        toast('قالب «' + t.name + '» — ارسم ' + (TYPES[t.type] || t.type) + ' وهيتحمّل عليه');
      }
      return true;
    }
    return false;
  }

  /* قسم «قوالب» في الشريط الجانبي */
  function buildSection(body) {
    if (!body || body.querySelector('#drTSec')) return;
    const sec = document.createElement('div'); sec.className = 'dsec'; sec.id = 'drTSec';
    sec.innerHTML = '<button class="dst"><b>▸</b><span class="f">قوالب الرسم</span><span class="shl">قوالب</span></button><div class="dgrid" id="drTGrid"></div>';
    const head = sec.querySelector('.dst'), grid = sec.querySelector('#drTGrid');
    head.onclick = () => { const o = !sec.classList.contains('o'); sec.classList.toggle('o', o); head.firstChild.textContent = o ? '▾' : '▸'; const n = document.getElementById('tools'); if (n) n.classList.toggle('open', !!document.querySelector('#tools .dsec.o')); };
    body.appendChild(sec);
    grid.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const id = b.getAttribute('data-arm'); if (!id) return;
      const t = byId(id); if (!t) return;
      const p = S.act;
      if (p && p.sel) { apply(p.sel, t); p.saveDr(); p.sig = null; syncSel(); toast('اتطبّق القالب: ' + t.name); return; }
      armed = id; render();
      try { setTool(t.type); } catch (er) {}
      toast('قالب «' + t.name + '» — ارسم ' + (TYPES[t.type] || t.type) + ' وهيتحمّل عليه');
    });
    render();
  }

  function render() {
    const grid = document.getElementById('drTGrid'); if (!grid) return;
    const L = all();
    grid.innerHTML = L.length
      ? L.map((t) => `<button data-arm="${t.id}" title="${TYPES[t.type] || t.type}"><span>${t.dflt ? '⭐' : '▣'}</span><i>${t.name}</i></button>`).join('')
      : '<i style="font-style:normal;font-size:11px;color:#8b93a7;padding:4px">مفيش نماذج — احفظ واحد من ⚙ خصائص الرسمة</i>';
  }

  /* ------- قايمة منسدلة من الشريط العائم ------- */
  function closePopup() { const el = document.getElementById('drTPop'); if (el) el.remove(); document.removeEventListener('pointerdown', outside, true); }
  function outside(e) { const el = document.getElementById('drTPop'); if (el && !el.contains(e.target) && !(e.target.closest && e.target.closest('#dbTpl'))) closePopup(); }

  function popup(anchorBtn, pane) {
    const open = document.getElementById('drTPop');
    if (open) { closePopup(); return; }
    const wrap = (pane && pane.wrap) || document.querySelector('.pane .wrap'); if (!wrap) return;
    const L = all();
    const el = document.createElement('div'); el.id = 'drTPop';
    el.innerHTML = `<div class="tp-h">قوالب الرسم</div>` + (L.length
      ? L.map((t) => `<div class="tp-r"><button class="tp-a" data-tp="${t.id}">${t.name}<span>${TYPES[t.type] || t.type}</span></button><button class="tp-i" data-tps="${t.id}" title="افتراضي" style="color:${t.dflt ? '#f7c948' : '#787b86'}">★</button><button class="tp-i" data-tpd="${t.id}" title="مسح" style="color:#ff9e9c">🗑</button></div>`).join('')
      : `<div class="tp-e">مفيش نماذج محفوظة — احفظ واحد من خصائص الرسمة (⚙)</div>`);
    wrap.appendChild(el);
    const r = anchorBtn.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    const bw = el.offsetWidth || 220, bh = el.offsetHeight || 160;
    el.style.left = Math.max(6, Math.min(r.left - wr.left, wrap.clientWidth - bw - 6)) + 'px';
    let top = r.bottom - wr.top + 6;
    if (top + bh > wrap.clientHeight - 6) top = Math.max(6, r.top - wr.top - bh - 6);
    el.style.top = top + 'px';
    ['pointerdown', 'touchstart', 'click'].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation()));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const id = b.getAttribute('data-tp'), st = b.getAttribute('data-tps'), dl = b.getAttribute('data-tpd');
      if (dl) { save(all().filter((x) => x.id !== dl)); closePopup(); toast('اتمسح القالب'); return; }
      if (st) {
        const L2 = all(); const t = L2.find((x) => x.id === st);
        if (t) { if (t.dflt) { t.dflt = 0; toast('القالب مبقاش افتراضي'); } else { L2.forEach((x) => { if (x.type === t.type) x.dflt = 0; }); t.dflt = 1; toast('القالب الافتراضي بقى: ' + t.name); } save(L2); closePopup(); }
        return;
      }
      if (id) {
        const t = byId(id); if (!t) return;
        if (pane && pane.sel) { apply(pane.sel, t); pane.saveDr(); pane.sig = null; try { syncSel(); } catch (e) {} toast('اتطبّق القالب: ' + t.name); }
        else { armed = id; render(); try { setTool(t.type); } catch (e) {} toast('قالب «' + t.name + '» — ارسم ' + (TYPES[t.type] || t.type) + ' وهيتحمّل عليه'); }
        closePopup();
      }
    });
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  }

  window.DRTPL = {
    popup, closePopup,
    list: all, byId, defaultFor, applyDefault, armedText, apply, sectionHTML, onClick, buildSection, render,
    arm: (id) => { armed = id; render(); },
    remove: (id) => { save(all().filter((t) => t.id !== id)); },
    setDefault(id) { const L = all(); const t = L.find((x) => x.id === id); if (!t) return; L.forEach((x) => { if (x.type === t.type) x.dflt = 0; }); t.dflt = 1; save(L); },
  };

  render();
  const _bt = window.buildTools;
  if (typeof _bt === 'function') { window.buildTools = function () { const r = _bt.apply(this, arguments); try { buildSection(document.getElementById('drawBody')); } catch (e) {} return r; }; }
  document.addEventListener('DOMContentLoaded', () => { try { buildSection(document.getElementById('drawBody')); render(); } catch (e) {} });
  try { buildSection(document.getElementById('drawBody')); render(); } catch (e) {}
})();
