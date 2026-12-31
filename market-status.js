/* v74 — شريط حالة السوق: الرمز، مصدر السعر، عمر آخر تحديث، والحالات (مباشر/متأخر/قديم/بدون اتصال/خطأ).
   موديول مستقل بيشتغل حوالين Pane بالـmonkey-patch + مراجعة دورية لحالة الشارتات، من غير أي تغيير في smc.js أو «استراتيجيتي». */
(function () {
  'use strict';
  var META = Object.create(null);
  var STALE_MS = 180000;
  var timer = null;

  function keyOf(sym) { return sym ? sym.k + ':' + sym.s : ''; }
  function sourceOf(sym) { if (!sym) return ''; if (sym.k !== 'c') return 'Yahoo Finance'; try { var x = (typeof venueOf === 'function') ? venueOf(sym) : 'binance'; return (typeof VEN !== 'undefined' && VEN[x]) ? VEN[x] : 'Binance'; } catch (e) { return 'Binance'; } }
  function isOnline() { return (typeof navigator === 'undefined') ? true : navigator.onLine !== false; }

  function ageLabel(ts, now) {
    now = now || Date.now();
    if (!ts || !isFinite(ts) || ts <= 0) return 'لم يصل تحديث بعد';
    var s = Math.max(0, Math.floor((now - ts) / 1000));
    if (s < 10) return 'الآن';
    if (s < 60) return 'منذ ' + s + ' ثانية';
    var m = Math.floor(s / 60);
    if (m < 60) return 'منذ ' + m + ' دقيقة';
    var h = Math.floor(m / 60);
    if (h < 24) return 'منذ ' + h + ' ساعة';
    return 'منذ ' + Math.floor(h / 24) + ' يوم';
  }

  function classify(meta, online, now) {
    now = now || Date.now();
    var has = !!(meta && isFinite(meta.updatedAt) && meta.updatedAt > 0);
    if (!online) return 'offline';
    if (meta && meta.state === 'error') return 'error';
    if (!has) return 'loading';
    if (now - meta.updatedAt > STALE_MS) return 'stale';
    if (meta.delayed) return 'delayed';
    return 'live';
  }

  function setMeta(k, patch) {
    if (!k) return;
    var m = META[k] || (META[k] = {});
    for (var p in patch) if (Object.prototype.hasOwnProperty.call(patch, p)) m[p] = patch[p];
  }

  function panes() { try { return (typeof S !== 'undefined' && S.panes) ? S.panes : []; } catch (e) { return []; } }
  function activePane() { try { return (typeof S !== 'undefined' && S.act) ? S.act : null; } catch (e) { return null; } }

  /* v74: مراجعة دورية — بتغطي التحميل اللي بيحصل قبل ما الموديول يتركّب (أول فتحة)،
     وفشل تحديث الأسهم، وفشل التحميل الأصلي، من غير ما تحتاج أي تعديل في app.js */
  function reconcile() {
    var now = Date.now();
    panes().forEach(function (p) {
      if (!p || !p.sym) return;
      var k = keyOf(p.sym), m = META[k] || {};
      var hasData = !!(p.data && p.data.length);
      if (p.dead) { if (m.state !== 'error') setMeta(k, { state: 'error', source: sourceOf(p.sym) }); return; }
      if (p.pollFail && (!m.updatedAt || now - p.pollFail < 180000)) { if (m.state !== 'error') setMeta(k, { state: 'error' }); return; }
      if (!m.updatedAt && hasData) setMeta(k, { state: 'ok', updatedAt: now, source: sourceOf(p.sym), delayed: p.sym.k !== 'c' });
      else if (m.state === 'error' && hasData && !p.pollFail) setMeta(k, { state: 'ok', updatedAt: m.updatedAt || now });
    });
  }

  var lastTxt = '';
  function render() {
    var bar = document.getElementById('marketStatus');
    if (!bar) return;
    var pane = activePane(), sym = pane && pane.sym;
    if (!sym) { bar.hidden = true; return; }
    bar.hidden = false;
    var k = keyOf(sym), meta = META[k] || {};
    var state = classify(meta, isOnline());
    var src = meta.source || sourceOf(sym);
    var age = meta.updatedAt ? ageLabel(meta.updatedAt) : '';
    /* v155: جوه الإعادة بنقول «إعادة · التاريخ/الوقت» بدل «مباشر · الآن» */
    var rp = pane && pane.rp && pane.rp.state === 'run';
    if (rp) {
      var cd = pane.data && pane.data[pane.rp.idx] ? pane.data[pane.rp.idx] : (pane.data && pane.data.length ? pane.data[pane.data.length - 1] : null);
      var when = '';
      try { when = cd ? new Date(cd.time * 1000).toLocaleString('ar-EG', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''; } catch (e) {}
      state = 'replay';
      src = 'إعادة تشغيل';
    }
    var msg;
    if (state === 'replay') msg = 'إعادة · ' + (when || 'شمعة محفوظة');
    else if (state === 'loading') msg = 'جارٍ تحميل البيانات…';
    else if (state === 'live') msg = 'مباشر · ' + age;
    else if (state === 'delayed') msg = 'بيانات متأخرة · ' + age;
    else if (state === 'stale') msg = 'بيانات قديمة · آخر تحديث ' + age;
    else if (state === 'offline') msg = meta.updatedAt ? 'لا يوجد اتصال · آخر تحديث ' + age : 'لا يوجد اتصال بالإنترنت';
    else msg = meta.updatedAt ? 'تعذّر التحديث · آخر تحديث ' + age : 'تعذّر تحميل البيانات';

    var txt = sym.s + '|' + state + '|' + src + '|' + msg;
    if (txt === lastTxt) return;
    lastTxt = txt;

    bar.setAttribute('data-state', state);
    var elSym = document.getElementById('marketSym');
    var elSrc = document.getElementById('marketSource');
    var elFr = document.getElementById('marketFreshness');
    var btn = document.getElementById('retryData');
    if (elSym) elSym.textContent = sym.s;
    if (elSrc) elSrc.textContent = src + (meta.delayed ? ' · غير لحظي' : '');
    if (elFr) elFr.textContent = msg;
    if (btn) btn.hidden = !(state === 'error' || state === 'offline' || state === 'stale');
  }

  function hook() {
    if (typeof Pane !== 'function' || Pane.prototype.__msHooked) { reconcile(); render(); return; }
    Pane.prototype.__msHooked = true;

    var _load = Pane.prototype.load;
    Pane.prototype.load = function () {
      var self = this, k = keyOf(self.sym);
      setMeta(k, { state: 'loading', source: sourceOf(self.sym), delayed: self.sym && self.sym.k !== 'c' });
      render();
      var p = _load.apply(self, arguments);
      if (p && typeof p.then === 'function') {
        return p.then(function (r) {
          if (self.dead || !self.data || !self.data.length) setMeta(k, { state: 'error' });
          else setMeta(k, { state: 'ok', updatedAt: Date.now(), source: sourceOf(self.sym), delayed: self.sym && self.sym.k !== 'c' });
          render(); return r;
        }, function (e) { setMeta(k, { state: 'error' }); render(); throw e; });
      }
      return p;
    };

    var _tick = Pane.prototype.tick;
    Pane.prototype.tick = function () {
      var r = _tick.apply(this, arguments);
      setMeta(keyOf(this.sym), { state: 'ok', updatedAt: Date.now(), source: sourceOf(this.sym), delayed: this.sym && this.sym.k !== 'c' });
      render(); return r;
    };

    var _poll = Pane.prototype.pollStock;
    if (typeof _poll === 'function') {
      Pane.prototype.pollStock = function () {
        var self = this, k = keyOf(self.sym);
        var p = _poll.apply(self, arguments);
        if (p && typeof p.then === 'function') return p.then(function (r) {
          if (self.pollFail) setMeta(k, { state: 'error' });
          else if (!self.dead && self.raw && self.raw.length) setMeta(k, { state: 'ok', updatedAt: Date.now() });
          render(); return r;
        });
        return p;
      };
    }

    var _act = Pane.prototype.setActive;
    if (typeof _act === 'function') {
      Pane.prototype.setActive = function () { var r = _act.apply(this, arguments); render(); return r; };
    }
  }

  function boot() {
    var btn = document.getElementById('retryData');
    if (btn) btn.addEventListener('click', function () {
      var pane = activePane(); if (!pane || !pane.load) return;
      btn.hidden = true; lastTxt = '';
      pane.load();
    });
    window.addEventListener('smcc:replay', function () { lastTxt = ''; render(); });
  window.addEventListener('online', function () { lastTxt = ''; reconcile(); render(); });
    window.addEventListener('offline', function () { lastTxt = ''; render(); });
    hook();
    reconcile(); render();
    if (!timer) timer = setInterval(function () { reconcile(); lastTxt = ''; render(); }, 5000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.MarketStatus = { ageLabel: ageLabel, classify: classify, render: render, reconcile: reconcile, meta: META };
})();
