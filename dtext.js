/* ============================================================================
   dtext.js — v108 · محرر النص داخل الشارت
   - بديل prompt(): صندوق كتابة فوق الشارت نفسه، شغال على الموبايل وفي تطبيق أندرويد
     (الـWebView بيرجّع null من prompt() فمكانش ينفع يكتب نص أصلاً).
   - بيشتغل في حالتين: نص جديد (أداة النص) وتعديل نص موجود.
   - وبسأل عن اسم قالب الرسم من نفس الصندوق (بدل prompt) في drtpl.js.
   ========================================================================== */
(function () {
  if (typeof S === 'undefined' || typeof Pane !== 'function') return;

  const box = document.createElement('div');
  box.id = 'dtx'; box.hidden = true;
  box.innerHTML = '<input id="dtxIn" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="اكتب النص…"><button id="dtxOk" type="button" title="تم">✓</button><button id="dtxNo" type="button" title="إلغاء">✕</button>';
  const inp = box.querySelector('#dtxIn');
  ['pointerdown', 'touchstart', 'click', 'dblclick', 'mousedown'].forEach((ev) => box.addEventListener(ev, (e) => e.stopPropagation()));

  let cur = null;      /* { pane, d, isNew, pt } */
  let askCb = null;    /* مود الاسم: { cb } */

  function mount(wrap) { if (wrap && box.parentNode !== wrap) wrap.appendChild(box); }

  function place(x, y) {
    const wrap = box.parentNode; if (!wrap) return;
    const W = wrap.clientWidth, H = wrap.clientHeight;
    box.style.maxWidth = Math.max(160, W - 16) + 'px';
    const bw = box.offsetWidth || 220, bh = box.offsetHeight || 40;
    box.style.left = Math.max(6, Math.min(x - 20, W - bw - 6)) + 'px';
    let ty = y - bh - 10; if (ty < 6) ty = Math.min(H - bh - 6, y + 14);
    box.style.top = Math.max(6, ty) + 'px';
  }

  function show(pane, x, y, value, placeholder) {
    if (!pane || !pane.wrap) return;
    mount(pane.wrap);
    inp.value = value || '';
    inp.placeholder = placeholder || 'اكتب النص…';
    box.hidden = false;
    place(x, y);
    setTimeout(() => { try { inp.focus({ preventScroll: true }); inp.select(); } catch (e) {} }, 30);
  }

  function hide() { box.hidden = true; cur = null; askCb = null; }

  function commit() {
    if (askCb) { const cb = askCb; const v = inp.value.trim(); hide(); if (v) cb(v); return; }
    const c = cur; if (!c) return;
    const v = inp.value.trim();
    const pane = c.pane, d = c.d;
    hide();
    if (c.isNew) {
      if (!v) { try { endTool(); } catch (e) {} return; }
      pane.add({ type: 'text', pts: [c.pt], text: v, color: S.color, att: c.att || undefined });
      try { const fs = pane.sel && pane.sel.fs; toast(fs != null && fs < 6 ? ('اتضاف النص بحجم ' + fs + 'px — كبّره من A+ في الشريط أو ⚙') : 'اتضاف النص'); } catch (e) {}
    } else {
      if (!d) return;
      if (!v) { try { pane.del(d); } catch (e) {} return; }   /* نص فاضي = حذف النص ده بس */
      d.text = v; pane.saveDr(); pane.sig = null; try { syncSel(); } catch (e) {}
    }
  }

  function cancel() {
    const wasNew = cur && cur.isNew;
    hide();
    if (wasNew) { try { endTool(); } catch (e) {} }
    else if (S.act) { S.act.sig = null; }
  }

  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
  });
  box.querySelector('#dtxOk').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); commit(); });
  box.querySelector('#dtxNo').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); cancel(); });

  window.DTXT = {
    /* نص جديد على نقطة (pt من snap) — att = id رسمة محددة يتربط بيها النص */
    open(pane, pt, att) {
      if (!pane || !pt || pt.t == null) { try { endTool(); } catch (e) {} return; }
      const x = pane.t2x(pt.t), y = pane.p2y(pt.p);
      cur = { pane, d: null, isNew: true, pt, att: att || null };
      const pre = (window.DRTPL && window.DRTPL.armedText) ? window.DRTPL.armedText() : '';
      show(pane, x == null ? 80 : x, y == null ? 80 : y, pre, 'اكتب النص…');
    },
    /* تعديل نص موجود */
    edit(pane, d) {
      if (!pane || !d) return;
      const P = pane.scr(d), a = P[0] || { x: 80, y: 80 };
      cur = { pane, d, isNew: false, pt: null };
      show(pane, a.x == null ? 80 : a.x, a.y == null ? 80 : a.y, d.text || '', 'اكتب النص…');
    },
    /* تعديل عنوان (label) على رسمة — من غير ما يفتح إعدادات كاملة */
    editLabel(pane, d) {
      if (!pane || !d) return;
      const done = (v) => { d.label = v; if (v && !d.lpos) d.lpos = S.drD.lpos; pane.saveDr(); pane.sig = null; try { syncSel(); } catch (e) {} };
      this.ask('عنوان الرسمة', d.label || '', done);
    },
    /* سؤال نصي بسيط (اسم قالب مثلًا) */
    ask(title, value, cb) {
      const p = S.act; if (!p || !p.wrap) return;
      askCb = cb;
      show(p, p.wrap.clientWidth / 2, 90, value || '', title || 'اكتب…');
    },
    close: hide,
  };

  /* أي ضغطة على الشارت وهي شغالة = تنفيذ (زي تريدنج فيو) */
  document.addEventListener('pointerdown', (e) => {
    if (box.hidden) return;
    if (box.contains(e.target)) return;
    const p = S.act;
    if (p && p.wrap && p.wrap.contains(e.target)) commit();
  }, true);
})();
