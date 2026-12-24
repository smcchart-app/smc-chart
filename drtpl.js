/* ============================================================================
   drtpl.js — v108 · نماذج رسم بأسماء (Drawing templates) زي تريدنج فيو
   - «حفظ نموذج الرسم كـ…»: بيحفظ الرسمة المحددة (النوع + العنوان/النص + الألوان +
     السمك + النمط + الشفافية + الامتداد + عرض القناة) باسم من اختياره.
   - قايمة النماذج تحت، كل واحد جنبه 🗑 و⭐ (يبقى الافتراضي).
   - «تطبيق قالب الرسم الافتراضي»: أي رسمة جديدة من نفس النوع تاخد الستايل تلقائي.
   - اختيار قالب بالاسم أول ما يفتح أداة: القالب بيتحمّل على الرسمة الجديدة، ولو فيه
     نص مكتوب (زي F.V.G) بيتكتب في المحرر جاهز.
   - محفوظة على الجهاز (smcc:drT) وبتتزامن مع الحساب زي باقي الرسومات (bucket=settings).
   ========================================================================== */
(function () {
  if (typeof S === 'undefined' || typeof Pane !== 'function') return;

  const KEY = 'drT';
  const TYPES = { trend: 'خط ترند', ray: 'شعاع', arrow: 'سهم', hline: 'خط أفقي', vline: 'خط رأسي', channel: 'قناة موازية', fork: 'Pitchfork', fib: 'فيبوناتشي', fibext: 'فيبوناتشي امتداد', rect: 'مستطيل', pos: 'صفقة', text: 'نص' };
  const STYLE = ['color', 'la', 'w', 'ds', 'fa', 'fc', 'exl', 'exr', 'np', 'pl', 'mid', 'cw', 'fs', 'fw', 'tpos', 'tal', 'lpos', 'nobg', 'label', 'txt'];
  const uid = () => 't' + Math.random().toString(36).slice(2, 8);

  const load = () => { const a = store.get(KEY, []); return Array.isArray(a) ? a.filter((t) => t && t.name) : []; };
  let list = load();
  const save = () => { store.set(KEY, list); list = load(); render(); };

  let armed = null;   /* id القالب المختار لأول رسمة جاية */

  function fromDrawing(d) {
    const t = { id: uid(), name: '', type: d.type, s: {} };
    STYLE.forEach((k) => { if (d[k] !== undefined && d[k] !== null) t.s[k] = d[k]; });
    if (d.type === 'text') { t.s.txt = d.text || ''; t.s.fs = d.fs == null ? S.drD.fs : d.fs; t.s.fw = d.fw == null ? S.drD.fw : d.fw; }
    if (d.type === 'channel') t.s.cw = d.cw != null ? d.cw : (d.pts[2] ? d.pts[2].p - d.pts[0].p : null);
    return t;
  }

  function apply(d, t) {
    if (!d || !t || !t.s) return d;
    Object.keys(t.s).forEach((k) => {
      if (k === 'txt') return;               /* النص بيتحط في المحرر، مش على الرسمة */
      if (k === 'label' && d.type === 'text') return;
      if (k === 'cw' && d.type !== 'channel') return;
      d[k] = t.s[k];
    });
    return d;
  }

  const defaultFor = (type) => list.find((t) => t.dflt && t.type === type) || null;
  const byId = (id) => list.find((t) => t.id === id) || null;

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
    const rows = list.map((t) => `<div class="tg drt"><button class="tb drtA" data-drta="${t.id}" style="flex:1;text-align:start">${t.name}<span class="drtT">${TYPES[t.type] || t.type}</span></button><button class="tb" data-drtf="${t.id}" title="خليه الافتراضي" style="color:${t.dflt ? '#f7c948' : '#787b86'}">★</button><button class="tb" data-drtd="${t.id}" title="مسح القالب" style="color:#ff9e9c">🗑</button></div>`).join('');
    return `<div class="muted">قالب الرسم</div>
      <div class="tg"><button class="tb" id="drTSave" style="flex:1;text-align:start">＋ حفظ نموذج الرسم كـ…</button></div>
      <div class="tg"><button class="tb" id="drTDefApply" style="flex:1;text-align:start">تطبيق قالب الرسم الافتراضي</button></div>
      ${list.length ? `<div id="drTList">${rows}</div>` : '<div class="muted" style="padding:6px 10px">مفيش نماذج محفوظة بعد — احفظ واحد بالاسم وارجع استخدمه في أي وقت.</div>'}`;
  }

  function onClick(btn, pane, d) {
    const id = btn.getAttribute('data-drta'), del = btn.getAttribute('data-drtd');
    if (btn.id === 'drTSave') {
      const name = (d && (d.label || d.text)) || (TYPES[d.type] || d.type);
      if (window.DTXT) window.DTXT.ask('اسم النموذج', name, (v) => { const t = fromDrawing(d); t.name = v; list.push(t); save(); toast('اتحفظ النموذج: ' + v); closeModal(); openDrawOpts(pane); });
      return true;
    }
    if (btn.id === 'drTDefApply') {
      const t = defaultFor(d.type);
      if (!t) { toast('مفيش قالب افتراضي لنوع الرسمة ده — اضغط ⭐ على القالب اللي عايزه'); return true; }
      apply(d, t); pane.saveDr(); pane.sig = null; closeModal(); openDrawOpts(pane); toast('اتطبّق القالب الافتراضي: ' + t.name);
      return true;
    }
    if (id) {
      const t = byId(id);
      if (t) { apply(d, t); pane.saveDr(); pane.sig = null; closeModal(); openDrawOpts(pane); toast('اتطبّق القالب: ' + t.name); }
      return true;
    }
    const fav = btn.getAttribute('data-drtf');
    if (fav) {
      const t = byId(fav); if (!t) return true;
      if (t.dflt) { t.dflt = 0; toast('القالب مبقاش افتراضي'); }
      else { list.forEach((x) => { if (x.type === t.type) x.dflt = 0; }); t.dflt = 1; toast('القالب الافتراضي بقى: ' + t.name); }
      save(); closeModal(); openDrawOpts(pane);
      return true;
    }
    if (del) {
      const t = byId(del);
      if (!t) return true;
      const mk = t.dflt;
      list = list.filter((x) => x.id !== del); if (mk) { const n = list.find((x) => x.type === t.type); if (n) n.dflt = 1; }
      save(); closeModal(); openDrawOpts(pane); toast('اتمسح القالب');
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
      const id = b.getAttribute('data-arm');
      if (!id) return;
      const t = byId(id); if (!t) return;
      armed = id; try { setTool(t.type); } catch (er) {}
      toast('قالب «' + t.name + '» — ارسم ' + (TYPES[t.type] || t.type) + ' وهيتطبق عليه');
    });
  }

  function render() {
    const grid = document.getElementById('drTGrid'); if (!grid) return;
    grid.innerHTML = list.length
      ? list.map((t) => `<button data-arm="${t.id}" title="${TYPES[t.type] || t.type}"><span>${t.dflt ? '⭐' : '▣'}</span><i>${t.name}</i></button>`).join('')
      : '<i style="font-style:normal;font-size:11px;color:#8b93a7;padding:4px">مفيش نماذج — احفظ واحد من ⚙ خصائص الرسمة</i>';
  }

  window.DRTPL = {
    list: () => list.slice(), byId, defaultFor, applyDefault, armedText, apply,
    sectionHTML, onClick, buildSection, render,
    arm: (id) => { armed = id; render(); },
    remove: (id) => { list = list.filter((t) => t.id !== id); save(); },
    /* يخلي قالب معيّن هو الافتراضي لنوعه */
    setDefault(id) { const t = byId(id); if (!t) return; list.forEach((x) => { if (x.type === t.type) x.dflt = 0; }); t.dflt = 1; save(); },
  };

  render();
  const _bt = window.buildTools;
  if (typeof _bt === 'function') { window.buildTools = function () { const r = _bt.apply(this, arguments); try { buildSection(document.getElementById('drawBody')); } catch (e) {} return r; }; }
  document.addEventListener('DOMContentLoaded', () => { try { buildSection(document.getElementById('drawBody')); render(); } catch (e) {} });
  try { buildSection(document.getElementById('drawBody')); render(); } catch (e) {}
})();
