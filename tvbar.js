/* v143/v144: شريط أدوات الرسم العائم زي تطبيق تريدنج فيو بالظبط (طلب المستخدم 2026-12-30).
   v144: المغناطيس بقى 3 حالات (ضعيف / قوي / ملغي) وبيتحفظ الاختيار.
   شريط واحد فوق الشارت: خط اتجاه · فرشاة · مغناطيس · خط أفقي · شعاع · قناة موازية · شعاع أفقي · مستطيل · ⋯
   نفس ترتيب أيقونات تريدنج فيو في اللقطة اللي بعتها، والمغناطيس مفتاح جوه الشريط نفسه. */
(function () {
  if (document.getElementById('tvbar')) return;
  const IC = {
    trend: '<path d="M4.6 17.6L18.6 7.2"/><circle cx="4.6" cy="17.6" r="2.3"/><circle cx="18.6" cy="7.2" r="2.3"/><path d="M8.6 20.4L11.8 18"/>',
    brush: '<path d="M4 17.2l3-5.4 2.9 2.6 3.2-6 3.4 3"/><circle cx="19.4" cy="9.6" r="2"/>',
    hline: '<circle cx="5" cy="12" r="2.3"/><path d="M7.4 12H21"/>',
    ray: '<circle cx="4.6" cy="17.4" r="2.3"/><path d="M6.6 16L19.6 5.6"/><rect x="13.4" y="15" width="6.4" height="5.2" rx="1.8"/>',
    channel: '<path d="M3 8.6h18M3 12.6h18M3 16.6h18"/><circle cx="4" cy="19.8" r="2.1"/>',
    hray: '<circle cx="4.6" cy="12" r="2.3"/><path d="M7 12h13.6"/><path d="M17.4 9.2L20.6 12l-3.2 2.8"/>',
    rect: '<rect x="4.8" y="6.4" width="14.4" height="11.2" rx="1.6"/><circle cx="4.8" cy="6.4" r="2.1"/><circle cx="19.2" cy="6.4" r="2.1"/><circle cx="4.8" cy="17.6" r="2.1"/><circle cx="19.2" cy="17.6" r="2.1"/>',
    magnet: '<path d="M6.6 4.4v7.2a5.4 5.4 0 0010.8 0V4.4"/><path d="M6.6 4.4h3.6v7.2a1.8 1.8 0 003.6 0V4.4h3.6"/>',
    more: '<circle cx="6" cy="7" r="1.5"/><circle cx="12" cy="7" r="1.5"/><circle cx="18" cy="7" r="1.5"/><circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/><circle cx="6" cy="17" r="1.5"/><circle cx="12" cy="17" r="1.5"/><circle cx="18" cy="17" r="1.5"/>',
  };
  const bar = document.createElement('div');
  bar.id = 'tvbar'; bar.dir = 'ltr'; bar.hidden = true;
  /* ترتيب الأيقونات زي تريدنج فيو: أول ٨ أدوات + ⋯ */
  const BTNS = [['trend', 'خط اتجاه'], ['brush', 'فرشاة'], ['__mag', 'المغناطيس: ضعيف / قوي / ملغي'], ['hline', 'خط أفقي'], ['ray', 'شعاع'], ['channel', 'قناة موازية'], ['hray', 'شعاع أفقي'], ['rect', 'مستطيل'], ['__more', 'كل الأدوات']];
  bar.innerHTML = BTNS.map(([k, t]) => `<button class="tvb" type="button" ${k[0] === '_' ? `id="tv${k.slice(2)}"` : `data-tool="${k}"`} title="${t}" aria-label="${t}"><svg viewBox="0 0 24 24">${IC[k[0] === '_' ? (k === '__mag' ? 'magnet' : 'more') : k]}</svg></button>`).join('');
  document.body.appendChild(bar);
  ['pointerdown', 'touchstart', 'click', 'dblclick'].forEach((ev) => bar.addEventListener(ev, (e) => e.stopPropagation()));

  /* ---- المغناطيس: 3 حالات زي تريدنج فيو (ضعيف / قوي / ملغي) — v144 ---- */
  const magBtn = bar.querySelector('#tvmag');
  magBtn.insertAdjacentHTML('beforeend', '<b class="tvb-badge"></b>');
  const magBadge = magBtn.querySelector('.tvb-badge');
  const paintMag = () => {
    const m = magMode();
    magBtn.classList.toggle('on', m === 'strong');
    magBtn.classList.toggle('magon', m === 'strong');
    magBtn.classList.toggle('magweak', m === 'weak');
    magBtn.classList.toggle('magoff', m === 'off');
    magBadge.textContent = m === 'weak' ? 'ض' : m === 'strong' ? 'ق' : '';
    magBtn.title = 'المغناطيس: ' + MAG_LBL[m] + ' — دوس تبدّل بين ضعيف / قوي / ملغي';
    magBtn.setAttribute('aria-label', 'المغناطيس: ' + MAG_LBL[m]);
  };
  magBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); magCycle(); paintMag(); };
  window.addEventListener('magchange', paintMag);
  paintMag();

  /* ---- اختيار الأداة ---- */
  bar.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.tvb[data-tool]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const p = S.act; if (p && p.rp && p.rp.state === 'pick') return;
    const t = b.dataset.tool;
    if (S.tool === t) { setTool('select'); } else { setTool(t); }
    paint();
  });
  function paint() {
    bar.querySelectorAll('.tvb[data-tool]').forEach((b) => b.classList.toggle('on', S.tool === b.dataset.tool));
    paintMag();
  }
  { const _st = window.setTool; window.setTool = function () { const r = _st.apply(this, arguments); try { paint(); } catch (e) {} return r; }; }

  /* ---- ⋯ كل الأدوات ---- */
  const more = document.createElement('div'); more.id = 'tvmorePanel'; more.hidden = true; more.dir = 'rtl';
  document.body.appendChild(more);
  const T = Object.fromEntries(TOOLS);
  more.innerHTML = '<div class="tvm-h">كل أدوات الرسم</div><div class="tvm-g"></div>';
  const grid = more.querySelector('.tvm-g');
  TOOLS.forEach(([k, t]) => {
    if (k === 'select') return;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.tool = k;
    b.innerHTML = `<svg viewBox="0 0 24 24">${SVG[k] || ''}</svg><i>${t}</i>`;
    b.onclick = () => { more.hidden = true; setTool(k); paint(); };
    grid.appendChild(b);
  });
  const extra = document.createElement('div'); extra.className = 'tvm-x';
  extra.innerHTML = '<button type="button" id="tvmFav">شريط المفضلة</button><button type="button" id="tvmUndo">↶ تراجع</button><button type="button" id="tvmDel">🗑 حذف المحدد</button>';
  more.appendChild(extra);
  ['pointerdown', 'touchstart', 'click'].forEach((ev) => more.addEventListener(ev, (e) => e.stopPropagation()));
  more.querySelector('#tvmUndo').onclick = () => { more.hidden = true; S.act && S.act.undoRedo(-1); };
  more.querySelector('#tvmDel').onclick = () => { more.hidden = true; S.act && S.act.delSel(); };
  more.querySelector('#tvmFav').onclick = () => { more.hidden = true; const tg = document.getElementById('favTog'); if (tg) tg.click(); else toast('شريط المفضلة مش متاح'); };
  bar.querySelector('#tvmore').onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!more.hidden) { more.hidden = true; return; }
    const r = bar.getBoundingClientRect();
    more.hidden = false;
    const h = more.offsetHeight || 300, w = more.offsetWidth || 300;
    more.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.right - w)) + 'px';
    more.style.top = (r.bottom + 6 + h > window.innerHeight - 60 ? Math.max(60, r.top - h - 6) : r.bottom + 6) + 'px';
  };
  document.addEventListener('click', (e) => { if (!more.hidden && !more.contains(e.target) && !e.target.closest('#tvmorePanel')) more.hidden = true; }, true);

  /* ---- المكان: فوق الشارت في البانل النشط ---- */
  function place() {
    const p = S && S.act; const wrap = p && p.el && p.el.querySelector('.wrap');
    if (!wrap) { bar.hidden = true; return; }
    if (bar.parentNode !== wrap) wrap.appendChild(bar);
    const W = wrap.clientWidth || 0;
    if (W < 160) { bar.hidden = true; return; }
    bar.hidden = false;
  }
  const _act = Pane.prototype.setActive;
  Pane.prototype.setActive = function () { const r = _act.apply(this, arguments); try { place(); } catch (e) {} return r; };
  const _render = Pane.prototype.render;
  Pane.prototype.render = function () { const r = _render.apply(this, arguments); try { if (!bar.hidden) place(); } catch (e) {} return r; };
  window.addEventListener('resize', () => setTimeout(place, 60));
  window.addEventListener('orientationchange', () => setTimeout(place, 200));
  [200, 900, 2200].forEach((t) => setTimeout(place, t));
  place(); paint();
})();
