/* فلتر السوق داخل تاب المراقبة نفسه (طلب المستخدم 2026-12-08):
   يختار كريبتو / أسهم مصرية / ذهب / أسهم أمريكية فيشوف رموز السوق في التاب،
   والاختيار بيتزامن مع الماسح فبيمسح السوق المختار كله، مش قائمته بس. */
(function () {
  const KEY = 'watchMkt';
  const FALLBACK = {
    crypto: { n: 'كريبتو', list: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT', 'LINKUSDT', 'LTCUSDT', 'TRXUSDT', 'DOTUSDT'].map((s) => ({ k: 'c', s })) },
    egx: { n: 'أسهم مصرية', list: ['COMI.CA', 'HRHO.CA', 'TMGH.CA', 'EAST.CA', 'SWDY.CA', 'ORAS.CA', 'ABUK.CA', 'FWRY.CA', 'ETEL.CA', 'EFIH.CA', 'PHDC.CA', 'MNHD.CA'].map((s) => ({ k: 's', s })) },
    gold: { n: 'ذهب', list: [{ k: 's', s: 'GC=F' }, { k: 's', s: 'GLD' }] },
    us: { n: 'أسهم أمريكية', list: ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA', 'TSLA', 'META', 'NFLX', 'AMD', 'SPY'].map((s) => ({ k: 's', s })) },
  };
  const MK = () => window.SMC_MARKETS || FALLBACK;
  function enhance() {
    const n = document.getElementById('tab-watch'); if (!n) return;
    let sel = n.querySelector('#wMkt');
    if (!sel) {
      sel = document.createElement('select'); sel.id = 'wMkt'; sel.className = 'in';
      sel.style.cssText = 'width:100%;margin-bottom:6px';
      n.insertBefore(sel, n.firstChild);
      sel.onchange = () => {
        store.set(KEY, sel.value);
        store.set('scanMkt', sel.value);
        const sc = document.querySelector('#tab-scan #scMkt');
        if (sc) { sc.value = sel.value; sc.dispatchEvent(new Event('change')); }
        enhance();
      };
    }
    const cur = store.get(KEY, 'watch');
    sel.innerHTML = '<option value="watch">⭐ قائمتي</option>' + Object.keys(MK()).map((k) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${MK()[k].n}</option>`).join('');
    sel.value = cur;
    n.querySelectorAll('.wfrow,.wfhint').forEach((x) => x.remove());
    n.querySelectorAll('.wrow:not(.wfrow)').forEach((x) => { x.style.display = cur === 'watch' ? '' : 'none'; });
    if (cur === 'watch') return;
    const hint = document.createElement('div'); hint.className = 'wfhint muted';
    hint.style.cssText = 'font-size:10.5px;margin:2px 2px 6px';
    hint.textContent = 'الماسح بيمسح السوق المختار كله، مش قائمتي بس.';
    n.appendChild(hint);
    (MK()[cur].list || []).forEach((s) => {
      const k = symKey(s), r = document.createElement('div'); r.className = 'wrow wfrow'; r.dataset.k = k;
      const px = S.last[k], ch = S.chg[k];
      r.innerHTML = `<span class="nm">${s.s}</span><span class="pr">${px ? fmtP(px) : ''}<div class="ch ${ch >= 0 ? 'up' : 'dn'}">${ch != null ? (ch >= 0 ? '+' : '') + ch.toFixed(2) + '%' : ''}</div></span><span class="x" title="ضيف لقائمتي">＋</span>`;
      r.onclick = (e) => {
        if (e.target.classList.contains('x')) {
          if (!S.watch.find((x) => symKey(x) === symKey(s))) { S.watch.push(s); store.set('watch', S.watch); toast('★ اتضافت لقائمتي: ' + s.s); }
          return;
        }
        S.act.setSymbol(s); if (innerWidth <= 820) document.getElementById('side').classList.add('hide');
      };
      n.appendChild(r);
    });
  }
  const orig = window.renderWatch;
  if (typeof orig === 'function') window.renderWatch = function () { orig.apply(this, arguments); try { enhance(); } catch (e) {} };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(enhance, 300)); else setTimeout(enhance, 300);
})();
