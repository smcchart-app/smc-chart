/* ============================================================================
   SMC Chart — accounts UI + sync (client)  ·  v2
   - تسجيل/دخول بالإيميل (و٢FA للأدمن)، تأكيد، استعادة، تصدير، حذف
   - مزامنة لكل سجل: المفضلة، الرسومات (سجل لكل رسمة)، الإعدادات، التنبيهات
   - تعارض: السيرفر بياخد نسخة أعلى. في الرسومات بنحتفظ بالنسختين.
   - الزائر: يفتح الشارت ويغيّر الرمز والفريم، ويرسم لحد ٣ رسومات ومؤشر واحد (v175).
   - بيانات كل مستخدم معزولة محليًا تحت smcc:_u:<id>:* — الخروج بيحفظ نسخة
     المستخدم ويمسح المحلي بعد ما يتأكد إن كل حاجة اترفعت.
   ========================================================================== */
(function () {
  'use strict';

  const PREFIX = 'smcc:';
  const BUCKETS = ['watchlist', 'drawings', 'settings', 'alerts'];
  const EXCLUDE = { watch: 1, alerts: 1 };
  const META = '_sync';          /* smcc:_sync  →  { "bucket|key": version } */
  const UIDKEY = '_uid';         /* آخر مستخدم فتح على الجهاز */
  const UID_DELIM = '_u:';

  let ME = null;
  let ACCOUNTS = false;
  let suppress = 0;
  const dirty = {};
  let pushTimer = null;
  let lastSync = null;
  let versions = {};

  /* ------------------------------------------------------------------ api */
  async function api(path, opts) {
    opts = opts || {};
    const init = Object.assign({ credentials: 'include', method: opts.method || (opts.body ? 'POST' : 'GET') }, opts);
    if (opts.body && typeof opts.body !== 'string') {
      init.body = JSON.stringify(opts.body);
      init.headers = Object.assign({ 'content-type': 'application/json' }, opts.headers || {});
    }
    /* v137: لو الكوكي محظورة (WebView) بنبعت التوكن في الهيدر */
    const tk = token();
    if (tk) init.headers = Object.assign({}, init.headers || {}, { authorization: 'Bearer ' + tk });
    try {
      const r = await fetch('/api' + path, init);
      let j = null; try { j = await r.json(); } catch (e) {}
      return { ok: r.ok, status: r.status, j: j || {} };
    } catch (e) {
      return { ok: false, status: 0, j: { error: 'net', message: 'مفيش اتصال بالسيرفر' } };
    }
  }

  /* v137: توكن الجلسة كبديل للكوكي */
  function token() { try { return localStorage.getItem(PREFIX + 'tok') || ''; } catch (e) { return ''; } }
  function setToken(t) { try { if (t) localStorage.setItem(PREFIX + 'tok', t); else localStorage.removeItem(PREFIX + 'tok'); } catch (e) {} }

  /* -------------------------------------------------------------- local data */
  /* v147: بنقرا من namespace الهوية الحالية بس (store.keys) — مفيش مفتاح مشترك */
  function allKeys() { return store.keys(); }
  const mine = (k) => k !== META && k.charAt(0) !== '_';
  const liveList = (key, fromState) => {
    const v = store.get(key, null);
    if (v != null) return Array.isArray(v) ? v : [];
    try { return (typeof S !== 'undefined' && S && S[fromState]) || []; } catch (e) { return []; }
  };
  const symKeyOf = (s) => (s && s.k && s.s) ? s.k + ':' + s.s : '';
  const uid4 = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36));

  /* يحوّل حالة التطبيق المحلية لسجلات مزامنة */
  function collectRecords(bucket, localOnly) {
    const out = [];
    if (bucket === 'watchlist') {
      liveList('watch', 'watch').forEach((s, i) => {
        const k = symKeyOf(s); if (!k) return;
        out.push({ bucket, sym: k, payload: s, pos: i });
      });
      return out;
    }
    if (bucket === 'alerts') {
      liveList('alerts', 'alerts').forEach((a) => {
        const id = (a && a.id) || ('a' + JSON.stringify(a).slice(0, 40));
        out.push({ bucket, id, payload: a });
      });
      return out;
    }
    if (bucket === 'drawings') {
      allKeys().forEach((k) => {
        if (k.indexOf('dr:') !== 0) return;
        const sym = k.slice(3);
        const arr = store.get(k, []);
        (Array.isArray(arr) ? arr : []).forEach((d) => {
          if (!d || !d.id) return;
          out.push({ bucket, sym, id: String(d.id), payload: d });
        });
      });
      /* v108: الرسمة المحذوفة بتتبعت كـtombstone عشان ما ترجعش من السيرفر بعد المزامنة */
      allKeys().forEach((k) => {
        if (k.indexOf('_drt:') !== 0) return;
        const sym = k.slice(5);
        const arr = store.get(k, []);
        (Array.isArray(arr) ? arr : []).forEach((t) => {
          if (!t || !t.id) return;
          out.push({ bucket, sym, id: String(t.id), deleted: true, payload: null });
        });
      });
      return out;
    }
    allKeys().forEach((k) => {
      if (EXCLUDE[k] || k.indexOf('dr:') === 0 || k.charAt(0) === '_') return;
      if (!mine(k)) return;
      out.push({ bucket, key: k, payload: store.get(k, null) });
    });
    return out;
  }
  const recKey = (r) => r.bucket + '|' + (r.bucket === 'drawings' ? r.sym + '|' + r.id : r.bucket === 'watchlist' ? r.sym : r.bucket === 'alerts' ? r.id : r.key);

  /* ------------------------------------------------------------------ sync */
  function bucketOf(key) {
    if (key === 'watch') return 'watchlist';
    if (key === 'alerts') return 'alerts';
    if (key.indexOf('dr:') === 0) return 'drawings';
    /* v195: كاش الشموع (cnd:) وأي كاش محلي مايتزامنش — كان بيتبعت كإعدادات وبيخلي الدفعة تعدّي 400KB فتضيع الرسومات معاها */
    if (key.indexOf('cnd:') === 0 || key.indexOf('_cache') === 0) return null;
    if (key.charAt(0) === '_' || key.indexOf(UID_DELIM) === 0) return null;
    return 'settings';
  }
  const _set = store.set.bind(store);
  store.set = function (k, v) {
    const r = _set(k, v);
    if (!suppress && ME) { const b = bucketOf(k); if (b) { dirty[b] = 1; schedulePush(); } }
    return r;
  };

  function schedulePush() { clearTimeout(pushTimer); pushTimer = setTimeout(push, 1500); }

  async function push() {
    if (!ME) return true;
    const todo = Object.keys(dirty);
    if (!todo.length) return true;
    todo.forEach((b) => { delete dirty[b]; });
    const records = [];
    todo.forEach((b) => collectRecords(b).filter((r) => {
      /* v195: أي سجل أكبر من ٣٠KB مايتبعتش — بيفشّل الدفعة كلها */
      try { return JSON.stringify(r.payload == null ? null : r.payload).length <= 30000; } catch (e) { return false; }
    }).forEach((r) => {
      const v = versions[recKey(r)];
      records.push(Object.assign({ version: v || 0 }, r));
    }));
    if (!records.length) return true;
    const r = await api('/sync', { method: 'PUT', body: { records } });
    if (!r.ok) {
      /* v194: حد الخطة رسالة مفهومة، ومفيش إعادة محاولة عبثية */
      if (r.j && r.j.error === 'plan_limit') {
        const m = r.j.message || 'وصلت حد خطتك';
        try { toast(m); } catch (e) {}
        setSyncState(m);
        return false;
      }
      todo.forEach((b) => { dirty[b] = 1; });
      setSyncState('تعذر الحفظ — هيعيد المحاولة');
      return false;
    }
    clearTombs(records);
    const conflicts = [];
    (r.j.results || []).forEach((res) => {
      const key = res.bucket + '|' + (res.bucket === 'drawings' ? res.sym + '|' + res.id : res.bucket === 'watchlist' ? res.sym : res.bucket === 'alerts' ? res.id : res.key);
      if (res.ok) { if (key) versions[key] = res.version; }
      else if (res.conflict) conflicts.push(res);
    });
    saveVersions();
    if (conflicts.length) await resolveConflicts(conflicts);
    lastSync = new Date();
    setSyncState('محفوظ على السيرفر ✓');
    return true;
  }

  /* v151: تعارض الرسومات = نعيد الرفع فوق نسخة السيرفر (بدون تكرار)، والإعدادات السيرفر بيكسب */
  /* v151: التعارض ما بيعملش نسخة مكرّرة — بناخد رقم نسخة السيرفر ونعيد الرفع فوقها
     (آخر كتابة تكسب)، ولو المحتوى نفسه أصلاً بنكتفي بتسجيل النسخة من غير أي كتابة. */
  async function resolveConflicts(list) {
    const retry = [];
    for (const c of list) {
      const key = recKey(c);
      if (c.bucket === 'drawings' && c.server) {
        const sym = c.sym;
        const arr = store.get('dr:' + sym, []);
        const local = arr.find((d) => d && String(d.id) === String(c.id));
        const same = !!(local && JSON.stringify(local) === JSON.stringify(c.server.payload));
        versions[key] = c.server.version;
        if (local && !same) retry.push({ bucket: 'drawings', sym, id: String(c.id), payload: local, version: c.server.version });
      } else if (c.bucket === 'settings' && c.server) {
        const k = c.server.key || c.key;
        if (k && c.server.payload !== undefined) { suppress++; store.set(k, c.server.payload); suppress--; }
        if (k) versions['settings|' + k] = c.server.version;
      } else if (c.server) {
        versions[key] = c.server.version;
      }
    }
    saveVersions();
    if (retry.length) {
      const r = await api('/sync', { method: 'PUT', body: { records: retry } });
      if (r.ok) (r.j.results || []).forEach((res) => { if (res && res.ok) versions[recKey(res)] = res.version; });
      saveVersions();
    }
    return retry.length;
  }

  /* v108: بعد ما المحذوفات توصل للسيرفر بنمسحها من الطابور المحلي */
  function clearTombs(records) {
    const bySym = {};
    (records || []).forEach((r) => { if (r.bucket === 'drawings' && r.deleted) (bySym[r.sym] = bySym[r.sym] || new Set()).add(String(r.id)); });
    Object.keys(bySym).forEach((sym) => {
      const k = '_drt:' + sym;
      const left = (store.get(k, []) || []).filter((t) => !bySym[sym].has(String((t && t.id) || '')));
      suppress++; store.set(k, left); suppress--;
    });
  }

  /* v147: نسخ المزامنة بتتخزن في namespace الهوية كمان، مش في مفتاح مشترك */
  function saveVersions() { try { store.set(META, versions); } catch (e) {} }
  function loadVersions() { try { versions = store.get(META, {}) || {}; } catch (e) { versions = {}; } }

  function applyRecord(r) {
    suppress++;
    try {
      if (r.bucket === 'watchlist') {
        const arr = liveList('watch', 'watch');
        const i = arr.findIndex((s) => symKeyOf(s) === r.sym);
        if (r.deleted) { if (i >= 0) arr.splice(i, 1); }
        else if (i >= 0) arr[i] = r.payload; else arr.push(r.payload);
        store.set('watch', arr);
      } else if (r.bucket === 'alerts') {
        const arr = liveList('alerts', 'alerts');
        const i = arr.findIndex((a) => String((a && a.id) || '') === String(r.id));
        if (r.deleted) { if (i >= 0) arr.splice(i, 1); }
        else if (i >= 0) arr[i] = r.payload; else arr.push(r.payload);
        store.set('alerts', arr);
      } else if (r.bucket === 'drawings') {
        const arr = store.get('dr:' + r.sym, []);
        const list = Array.isArray(arr) ? arr : [];
        const i = list.findIndex((d) => d && String(d.id) === String(r.id));
        if (r.deleted) { if (i >= 0) list.splice(i, 1); }
        else if (i >= 0) list[i] = r.payload; else list.push(r.payload);
        store.set('dr:' + r.sym, list);
      } else if (r.bucket === 'settings' && r.payload !== null && r.payload !== undefined && String(r.key || '').indexOf('cnd:') !== 0) {
        store.set(r.key, r.payload);   /* v195: كاش الشموع القديم اللي على السيرفر ماينزلش */
      }
    } finally { suppress--; }
  }

  async function pull(reloadAfter) {
    const r = await api('/sync');
    if (!r.ok) { setSyncState(r.status === 401 ? '' : 'تعذر تحميل بياناتك'); return false; }
    const srv = r.j.buckets || {};
    let changed = false;
    for (const b of BUCKETS) {
      for (const rec of (srv[b] || [])) {
        const key = rec.bucket + '|' + (rec.bucket === 'drawings' ? rec.sym + '|' + rec.id : rec.bucket === 'watchlist' ? rec.sym : rec.bucket === 'alerts' ? rec.id : rec.key);
        versions[key] = rec.version;
        applyRecord(rec); changed = true;
      }
    }
    saveVersions();
    lastSync = new Date();
    setSyncState('متزامن ✓');
    reloadDrawings();               /* v147: الرسومات المسحوبة تظهر من غير reload */
    /* v143: ارفع السجلات المحلية اللي السيرفر ما يعرفهاش — في كل الأحوال، حتى لو السيرفر فاضي.
       قبل كده كانت بتشتغل بس لو السيرفر رجّع حاجة، فالرسومات اللي بتتعمل قبل الدخول كانت تفضل محلية للأبد. */
    const fresh = [];
    for (const b of BUCKETS) collectRecords(b).forEach((r) => { if (!versions[recKey(r)]) fresh.push(Object.assign({ version: 0 }, r)); });
    for (let i = 0; i < fresh.length; i += 200) {
      const up = await api('/sync', { method: 'PUT', body: { records: fresh.slice(i, i + 200) } });
      if (!up.ok) break;
      (up.j.results || []).forEach((res) => {
        if (!res.ok) return;
        const key = res.bucket + '|' + (res.bucket === 'drawings' ? res.sym + '|' + res.id : res.bucket === 'watchlist' ? res.sym : res.bucket === 'alerts' ? res.id : res.key);
        if (key) versions[key] = res.version;
      });
      saveVersions();
    }
    if (reloadAfter) setTimeout(() => location.reload(), 250);
    return true;
  }

  /* --------------------------------------------- v147: الهوية ومفاتيحها */
  /* الهوية مصدرها السيرفر (/api/auth/me) — الدالة دي بس اللي بتغيّر الـnamespace */
  function identity(uid) {
    const cur = SMCC_ID.uid || '', next = uid || '';
    if (cur === next) return false;
    SMCC_ID.uid = next;
    try { localStorage.setItem(PREFIX + UIDKEY, next); } catch (e) {}
    return true;
  }
  /* ترحيل المفاتيح القديمة المشتركة (smcc:dr:* من غير namespace) مرة واحدة.
     رسومات مش مربوطة بهوية معروفة بتتحفظ جانبًا (_legacy:) — مش بتدخل أي حساب. */
  function migrateLegacy() {
    const legacy = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf(PREFIX) !== 0) continue;
        const rest = k.slice(PREFIX.length);
        if (rest.indexOf('_u:') === 0 || rest.indexOf('_g:') === 0 || rest.indexOf('_legacy:') === 0) continue;
        if (rest === UIDKEY || rest === 'tok' || rest === '_acctBarHide') continue;
        legacy.push(rest);
      }
    } catch (e) { return; }
    if (!legacy.length) return;
    const stamp = Date.now();
    legacy.forEach((k) => {
      const isDr = k.indexOf('dr:') === 0 || k.indexOf('_drt:') === 0 || k === 'drD';
      const to = (isDr || SMCC_ID.uid) ? '_legacy:' + stamp + ':' : '_g:';
      try {
        const v = localStorage.getItem(PREFIX + k);
        if (v == null) return;
        localStorage.setItem(PREFIX + to + k, v);
        localStorage.removeItem(PREFIX + k);
      } catch (e) {}
    });
  }
  /* مطالبة واحدة: رسومات الزائر تتنقل لمفاتيح الحساب أول ما يدخل */
  function claimGuest() {
    const ns = smccNS();
    if (ns === '_g:') return 0;
    const g = store.at('_g:');
    let n = 0;
    g.keys().forEach((k) => {
      if (k.indexOf('dr:') !== 0 && k.indexOf('_drt:') !== 0 && k !== 'drD') return;
      g.move(k, ns); n++;
    });
    return n;
  }
  /* v196: دمج رسومات الجلسات القديمة (مفاتيح _u:<uid قديم>) في الحساب الحالي —
     اتحاد بالمُعرِّف، من غير مسح ولا استبدال، والمفاتيح القديمة بتفضل مكانها */
  function mergeOldNamespaces() {
    try {
      const cur = smccNS();
      if (cur === '_g:') return 0;
      const uids = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const m = k && k.match(/^smcc:_u:([^:]+):/);
        if (m && ('_u:' + m[1] + ':') !== cur) uids[m[1]] = 1;
      }
      const srcs = Object.keys(uids);
      if (!srcs.length) return 0;
      let merged = 0;
      const log = {};
      srcs.forEach((uid) => {
        const from = '_u:' + uid + ':';
        const pre = 'smcc:' + from;
        const dks = [];
        for (let j = 0; j < localStorage.length; j++) {
          const kk = localStorage.key(j);
          if (kk && kk.indexOf(pre + 'dr:') === 0) dks.push(kk.slice(pre.length));
        }
        dks.forEach((dk) => {
          let oldV = [];
          try { oldV = JSON.parse(localStorage.getItem(pre + dk) || '[]') || []; } catch (e) { return; }
          if (!Array.isArray(oldV) || !oldV.length) return;
          const curK = 'smcc:' + cur + dk;
          let curV = [];
          try { curV = JSON.parse(localStorage.getItem(curK) || '[]') || []; } catch (e) { curV = []; }
          if (!Array.isArray(curV)) curV = [];
          const ids = {};
          curV.forEach((d) => { if (d && d.id) ids[d.id] = 1; });
          let added = 0;
          const addedIds = [];
          oldV.forEach((d) => { if (d && d.id && !ids[d.id]) { curV.push(d); ids[d.id] = 1; added++; addedIds.push(d.id); } });
          if (added) {
            try { localStorage.setItem(curK, JSON.stringify(curV)); } catch (e) {}
            merged += added;
            try { log[dk] = (log[dk] || []).concat(addedIds); } catch (e) {}
          }
        });
      });
      if (merged) {
        try { window.__smcMergedDrawings = merged; } catch (e) {}
        try { store.set('_mergeLog', { t: Date.now(), added: log }); } catch (e) {}   /* v197: عشان نقدر نتراجع */
        try { api('/merge-log', { method: 'POST', body: JSON.stringify({ count: merged, sources: srcs.length }) }); } catch (e) {}
        try { setTimeout(() => { try { mergeNotice(merged); } catch (e) {} reloadDrawings(); }, 1200); } catch (e) {}
      }
      return merged;
    } catch (e) { return 0; }
  }

  /* v197: رسالة الدمج + زرار تراجع + تنبيه لو الرسومات زيادة عن حد الخطة */
  function mergeNotice(merged) {
    let total = 0;
    try {
      const ns = smccNS(), pre = 'smcc:' + ns;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf(pre + 'dr:') !== 0) continue;
        try { const a = JSON.parse(localStorage.getItem(k) || '[]'); if (Array.isArray(a)) total += a.length; } catch (e) {}
      }
    } catch (e) {}
    const lim = (window.SMCPLAN && window.SMCPLAN.limits && typeof window.SMCPLAN.limits.drawings === 'number') ? window.SMCPLAN.limits.drawings : null;
    const over = lim != null && total > lim ? (total - lim) : 0;
    try {
      const old = document.getElementById('mgN'); if (old) old.remove();
      const box = document.createElement('div');
      box.id = 'mgN';
      box.dir = 'rtl';
      box.style.cssText = 'position:fixed;z-index:99999;left:50%;transform:translateX(-50%);width:min(560px,calc(100% - 16px));box-sizing:border-box;bottom:14px;background:#17325e;color:#e7ecf7;border:1px solid #2f5aa8;border-radius:10px;padding:10px 12px;font:13px/1.7 Tahoma,Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.5);display:flex;gap:8px;align-items:center;flex-wrap:wrap';
      const txt = document.createElement('span');
      txt.style.cssText = 'flex:1;min-width:160px';
      txt.textContent = 'اتدمجت ' + merged + ' رسمة من جلسة قديمة على الجهاز' + (over ? (' — عندك ' + over + ' رسمة زيادة عن حد خطتك، هتفضل على الجهاز ده لحد ما ترقّي') : '');
      const un = document.createElement('button');
      un.type = 'button';
      un.textContent = 'تراجع';
      un.style.cssText = 'flex:none;background:transparent;color:#9ecbff;border:1px solid #3f6fb5;border-radius:8px;padding:6px 12px;font:inherit;cursor:pointer';
      un.onclick = () => { const n = undoMerge(); try { box.remove(); } catch (e) {} try { toast(n ? ('اتشال ' + n + ' رسمة — رجعنا لحالة ما قبل الدمج') : 'مفيش حاجة تتشال'); } catch (e) {} reloadDrawings(); };
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = '✕';
      x.style.cssText = 'flex:none;background:transparent;color:#9aa4b8;border:0;font:inherit;cursor:pointer';
      x.onclick = () => { try { box.remove(); } catch (e) {} };
      box.appendChild(txt); box.appendChild(un); box.appendChild(x);
      document.body.appendChild(box);
      setTimeout(() => { try { box.remove(); } catch (e) {} }, 20000);
    } catch (e) {}
  }
  /* v197: تراجع — بنشيل بس المُعرّفات اللي الدمج ضافها، والمفاتيح القديمة زي ما هي */
  function undoMerge() {
    let removed = 0;
    try {
      const rec = store.get('_mergeLog', null);
      if (!rec || !rec.added) return 0;
      Object.keys(rec.added).forEach((dk) => {
        const ids = rec.added[dk] || [];
        if (!ids.length) return;
        let cur = [];
        try { cur = store.get(dk, []) || []; } catch (e) { cur = []; }
        if (!Array.isArray(cur)) return;
        const set = new Set(ids);
        const next = cur.filter((d) => !(d && set.has(d.id)));
        if (next.length !== cur.length) { removed += cur.length - next.length; store.set(dk, next); }
      });
      store.del('_mergeLog');
    } catch (e) {}
    return removed;
  }
  window.__smcUndoMerge = undoMerge;

  /* v167: لقطة من رسومات الزائر بعد نقلها للحساب — عشان السحب ما يمسحهاش */
  function snapDr() {
    const ns = smccNS(), g = store.at(ns), out = {};
    g.keys().forEach((k) => { if (k.indexOf('dr:') === 0) { const v = g.get(k); if (Array.isArray(v) && v.length) out[k] = JSON.parse(JSON.stringify(v)); } });
    return out;
  }
  function restoreDr(snap) {
    const ns = smccNS(), g = store.at(ns); let added = 0;
    Object.keys(snap || {}).forEach((k) => {
      const cur = g.get(k) || []; const ids = new Set(cur.map((d) => d && d.id)); const merged = cur.slice();
      snap[k].forEach((d) => { if (d && d.id && !ids.has(d.id)) { merged.push(d); added++; } });
      if (merged.length !== cur.length) g.set(k, merged);
    });
    return added;
  }
  /* بعد أي تبديل هوية أو سحب من السيرفر: الشارت يقرا الرسومات من جديد */
  function reloadDrawings() {
    try {
      if (typeof S === 'undefined' || !S || !S.panes) return;
      S.panes.forEach((p) => { try { p.drawings = p.ldDr(p.sym); p.sel = null; p.sig = null; } catch (e) {} });
    } catch (e) {}
  }
  /* reload مرة واحدة بس لكل هوية — عشان ما يحصلش loop */
  function onceReload(tag) {
    try { if (sessionStorage.getItem('smcc:idrl') === tag) return false; sessionStorage.setItem('smcc:idrl', tag); } catch (e) { return false; }
    return true;
  }

  /* ------------------------------------------------------------------ ui */
  const CSS = `
#acctBtn{position:relative}
#acctBtn.logged{color:#6fe0d2}
#acctBtn .dot{position:absolute;top:3px;inset-inline-end:3px;width:6px;height:6px;border-radius:50%;background:#26a69a}
#acctBar{display:flex;align-items:center;gap:8px;padding:6px 10px;background:linear-gradient(90deg,rgba(41,98,255,.16),rgba(41,98,255,.05));border-bottom:1px solid var(--line);font-size:12.5px;color:var(--tx);flex:none}
#acctBar[hidden]{display:none}
#acctBar b{color:#9db9ff}
#acctBar .ab-sp{flex:1}
#acctBar button{background:var(--acc);color:#fff;border:0;border-radius:6px;padding:5px 10px;font-size:12.5px;cursor:pointer}
#acctBar .ab-x{background:transparent;color:var(--mut);padding:2px 6px;font-size:14px}
#acctWrap{display:flex;flex-direction:column;gap:10px;min-width:min(340px,86vw);padding:14px;box-sizing:border-box;max-height:76vh;overflow:auto;background:var(--panel)}
#acctWrap .aw-h{font-size:16px;font-weight:700}
#acctWrap .aw-tabs{display:flex;gap:6px;margin-bottom:2px}
#acctWrap .aw-tabs button{flex:1;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:8px;color:var(--mut);cursor:pointer;font-size:13px}
#acctWrap .aw-tabs button.on{background:rgba(41,98,255,.18);border-color:var(--acc);color:#9db9ff}
#acctWrap label{font-size:12px;color:var(--mut);display:block;margin-bottom:4px}
#acctWrap input{width:100%;box-sizing:border-box;background:#0f131c;border:1px solid var(--line);border-radius:8px;padding:10px;color:var(--tx);font-size:14px}
#acctWrap .aw-btn{width:100%;background:var(--acc);border:0;border-radius:8px;padding:11px;color:#fff;font-size:14px;font-weight:600;cursor:pointer}
#acctWrap .aw-btn[disabled]{opacity:.6}
#acctWrap #awGoogle{display:flex;justify-content:center;max-width:100%;overflow:hidden}
#acctWrap #awGoogle>div{max-width:100%}
#acctWrap #awGoogle iframe{max-width:100%!important}
#acctWrap .aw-alt{background:transparent;border:1px solid var(--line);color:var(--tx)}
#acctWrap .aw-link{background:none;border:0;color:#9db9ff;font-size:12.5px;cursor:pointer;padding:2px 0;text-align:start}
#acctWrap .aw-msg{font-size:12.5px;line-height:1.7;padding:8px 10px;border-radius:8px;display:none}
#acctWrap .aw-msg.err{display:block;background:rgba(239,83,80,.12);color:#ff9e9c}
#acctWrap .aw-msg.ok{display:block;background:rgba(38,166,154,.12);color:#6fe0d2}
#acctWrap .aw-row{display:flex;gap:8px}
#acctWrap .aw-row>*{flex:1}
#acctWrap .aw-meta{font-size:12px;color:var(--mut);line-height:1.8;border-top:1px solid var(--line);padding-top:8px}
#acctWrap .aw-danger{color:#ff9e9c}
#acctWrap .aw-badge{display:inline-block;font-size:11px;padding:2px 7px;border-radius:20px;background:rgba(38,166,154,.16);color:#6fe0d2;margin-inline-start:6px}
#acctWrap .aw-badge.warn{background:rgba(247,201,72,.16);color:#f7c948}
#acctWrap .aw-x{position:sticky;top:0;align-self:flex-end;margin:-6px -6px 0 0;background:transparent;border:0;color:var(--mut);font-size:18px;line-height:1;padding:4px 8px;cursor:pointer;z-index:2}
#acctWrap .aw-x:active{color:var(--tx)}
#acctBtn.pulse{animation:smccPulse 1.4s ease-out 2}
@keyframes smccPulse{0%{box-shadow:0 0 0 0 rgba(41,98,255,.75)}100%{box-shadow:0 0 0 14px rgba(41,98,255,0)}}
`;
  const styleEl = document.createElement('style'); styleEl.textContent = CSS; document.head.appendChild(styleEl);

  function toast2(m) { try { toast(m); } catch (e) {} }
  function setSyncState(t) { const el = document.getElementById('awSync'); if (el && t) el.textContent = t; }
  const el = (tag, attrs, html) => {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) { if (k === 'class') n.className = attrs[k]; else if (k === 'type') n.type = attrs[k]; else n.setAttribute(k, attrs[k]); }
    if (html != null) n.innerHTML = html;
    return n;
  };
  const box = (html) => el('div', { id: 'acctWrap' }, html);
  /* v153: كل نافذة حساب ليها ✕ واضح، والضغط بره بيقفلها (موبايل مفيش فيه Escape) */
  function withClose(node) {
    try {
      const b = el('button', { class: 'aw-x', type: 'button', title: 'إغلاق', 'aria-label': 'إغلاق' }, '✕');
      b.onclick = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } hide(); };
      node.insertBefore(b, node.firstChild);
    } catch (e) {}
    return node;
  }
  function show(node) { withClose(node); modal(''); document.getElementById('modalBox').appendChild(node); document.getElementById('modal').hidden = false; }
  function hide() { try { closeModal(); } catch (e) { const m = document.getElementById('modal'); if (m) m.hidden = true; } }
  function msg(node, text, kind) {
    const m = node.querySelector('.aw-msg');
    if (!m) return;
    m.className = 'aw-msg ' + (kind || '');
    m.textContent = text || '';
  }

  function acctClick(e) {
    if (e) { try { e.preventDefault(); e.stopPropagation(); } catch (er) {} }
    try { if (ME) openAccount(); else openAuth('login'); } catch (er) {}
  }
  try {
    if (!window.__smccAcctClick) {
      window.__smccAcctClick = 1;
      document.addEventListener('click', (e) => {
        const t = e.target && e.target.closest ? e.target.closest('#acctBtn') : null;
        if (t) acctClick(e);
      }, true);
    }
  } catch (e) {}
  function mountChrome() {
    try {
      if (!document.getElementById('acctBtn')) {
        const b = el('button', { id: 'acctBtn', class: 'tb', title: 'حسابي' }, '👤');
        const top = document.getElementById('top');
        const panelBtn = document.getElementById('btnPanel');
        /* v138: btnPanel ممكن يكون اتنقل لقائمة ⋯ — لازم نتأكد إنه ابن #top قبل insertBefore */
        if (top) { if (panelBtn && panelBtn.parentNode === top) top.insertBefore(b, panelBtn); else top.appendChild(b); }
        /* v147: الهاندلر مفوّض على document — الزرار بيتعاد رسمه من topbar.js وكان بيضيع الدوسة الأولى */
      }
    } catch (e) {}
    paintChrome();
  }

  function paintChrome() {
    const b = document.getElementById('acctBtn');
    if (b && !ACCOUNTS) b.hidden = true;
    if (!ACCOUNTS) { const bar0 = document.getElementById('acctBar'); if (bar0) bar0.hidden = true; return; }
    if (b) {
      b.classList.toggle('logged', !!ME);
      b.innerHTML = ME ? '👤<span class="dot"></span>' : '👤';
      b.title = ME ? ME.email : 'دخول / حساب جديد';
    }
    let bar = document.getElementById('acctBar');
    if (!ME && !localStorage.getItem('smcc:_acctBarHide')) {
      if (!bar) {
        bar = el('div', { id: 'acctBar' });
        const slot = document.getElementById('acctSlot'), top = document.getElementById('top');
        if (slot) slot.appendChild(bar); else top.parentNode.insertBefore(bar, top.nextSibling);
        bar.innerHTML = '<span>كزائر: ترسم <b>٣ رسومات</b> وتشغّل <b>مؤشر واحد</b>. <b>سجّل دخول مجانًا</b> وتاخد ١٠ رسومات و٣ مؤشرات، ورسوماتك بتنتقل معاك.</span><span class="ab-sp"></span><button type="button" id="abGo">تسجيل الدخول</button><button type="button" class="ab-x" id="abX" title="إخفاء">✕</button>';
        bar.querySelector('#abGo').onclick = () => openAuth('login');
        bar.querySelector('#abX').onclick = () => { localStorage.setItem('smcc:_acctBarHide', '1'); bar.hidden = true; document.documentElement.classList.remove('smcc-guest'); };
      }
      bar.hidden = false;
      document.documentElement.classList.add('smcc-guest');
    } else { if (bar) bar.hidden = true; document.documentElement.classList.remove('smcc-guest'); }
  }

  /* ------------------------------------------------------------------ modals */
  /* ---- Google sign-in (Google Identity Services) ---- */
  let GSI_P = null;
  function loadGSI() {
    if (GSI_P) return GSI_P;
    GSI_P = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://accounts.google.com/gsi/client';
      sc.async = true; sc.defer = true;
      sc.onload = () => res(true); sc.onerror = () => rej(new Error('gsi_failed'));
      document.head.appendChild(sc);
    });
    return GSI_P;
  }
  async function mountGoogle(host, w) {
    if (!host) return;
    let cid = null;
    try {
      const h = await api('/auth/health');
      cid = h.ok && h.j ? h.j.google : null;
    } catch (e) {}
    if (!cid) return;
    try { await loadGSI(); } catch (e) { return; }
    if (!window.google || !window.google.accounts) return;
    const div = document.createElement('div');
    div.style.cssText = 'display:flex;justify-content:center';
    host.appendChild(div);
    const sep = document.createElement('div');
    sep.className = 'aw-meta';
    sep.style.margin = '2px 0 6px';
    sep.textContent = 'أو';
    host.insertBefore(sep, div);
    window.google.accounts.id.initialize({
      client_id: cid,
      callback: async (resp) => {
        if (!resp || !resp.credential) return;
        msg(w, 'بنتأكد من حساب جوجل…');
        const r = await api('/auth/google', { body: { credential: resp.credential } });
        if (!r.ok) { msg(w, r.j.message || 'الدخول بجوجل مش نافع دلوقتي', 'err'); return; }
        if (r.j.twofa) { openTwoFactor(w, r.j.email, r.j.mail); return; }
        await afterLogin(r.j.user, 'login', null);
        hide();
      },
    });
    const fit = () => {
      const avail = Math.max(180, Math.min(320, Math.floor((host.clientWidth || 300) - 2)));
      div.innerHTML = '';
      window.google.accounts.id.renderButton(div, { theme: 'filled_black', size: 'large', text: 'signin_with', shape: 'pill', locale: 'ar', width: avail });
    };
    fit();
    let rz = null;
    window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(fit, 250); });
  }

  function openAuth(tab) {
    const w = box(`
      <div class="aw-h">حسابك في SMC Chart</div>
      <div class="aw-tabs"><button data-t="login">دخول</button><button data-t="register">حساب جديد</button></div>
      <div id="awPane"></div>
      <div class="aw-msg"></div>
      <div class="aw-meta">الزائر: ٣ رسومات ومؤشر واحد. الحساب المجاني: ١٠ رسومات و٣ مؤشرات ومزامنة بين الأجهزة.</div>`);
    show(w);
    const pane = w.querySelector('#awPane');
    const setTab = (t) => {
      w.querySelectorAll('.aw-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
      pane.innerHTML = t === 'login' ? `
        <label>الإيميل</label><input id="awEmail" type="email" autocomplete="email" inputmode="email" dir="ltr" placeholder="you@example.com">
        <div style="height:8px"></div>
        <label>كلمة السر</label><input id="awPass" type="password" autocomplete="current-password" dir="ltr" placeholder="••••••••">
        <div style="height:12px"></div>
        <button class="aw-btn" id="awGo">دخول</button>
        <div id="awGoogle" style="margin-top:10px"></div>
        <div style="height:6px"></div>
        <button class="aw-link" id="awForgot">نسيت كلمة السر؟</button>` : `
        <label>الإيميل</label><input id="awEmail" type="email" autocomplete="email" inputmode="email" dir="ltr" placeholder="you@example.com">
        <div style="height:8px"></div>
        <label>كلمة السر (٨ حروف على الأقل)</label><input id="awPass" type="password" autocomplete="new-password" dir="ltr" placeholder="••••••••">
        <div style="height:12px"></div>
        <button class="aw-btn" id="awGo">إنشاء الحساب</button>
        <div style="height:6px"></div>
        <button class="aw-link" id="awForgot">عندك حساب بالفعل؟ ادخل</button>`;
      const go = pane.querySelector('#awGo');
      const em = pane.querySelector('#awEmail'), ps = pane.querySelector('#awPass');
      go.onclick = async () => {
        const email = (em.value || '').trim(), password = ps.value || '';
        if (!email || !password) { msg(w, 'اكتب الإيميل وكلمة السر', 'err'); return; }
        go.disabled = true; msg(w, '');
        const r = t === 'login' ? await api('/auth/login', { body: { email, password } }) : await api('/auth/register', { body: { email, password } });
        go.disabled = false;
        if (!r.ok) { msg(w, r.j.message || 'حصل خطأ، جرب تاني', 'err'); return; }
        if (r.j.twofa) { openTwoFactor(w, email, r.j.mail); return; }
        setToken(r.j.token);
        if (!(await sessionStuck())) { msg(w, 'الدخول نجح بس الجهاز رافض يحفظ الجلسة (كوكي محظور) — افتح الموقع في المتصفح أو حدّث التطبيق.', 'err'); return; }
        if (r.j.pending === 'check_mail') { msg(w, 'لو الإيميل ده مش مسجل عندنا، هيوصلك كود. ولو مسجل بالفعل هيوصلك رابط استعادة كلمة السر.', 'ok'); return; }
        hide();                 /* v147: النافذة تقفل فورًا بعد نجاح التسجيل/الدخول */
        await afterLogin(r.j.user, t, r.j.verify_mail, r.j.token);
      };
      ps.onkeydown = (e) => { if (e.key === 'Enter') go.click(); };
      if (t === 'login') mountGoogle(pane.querySelector('#awGoogle'), w);
      em.onkeydown = (e) => { if (e.key === 'Enter') ps.focus(); };
      pane.querySelector('#awForgot').onclick = () => (t === 'login' ? openForgot() : setTab('login'));
    };
    w.querySelectorAll('.aw-tabs button').forEach((b) => (b.onclick = () => setTab(b.dataset.t)));
    setTab(tab === 'register' ? 'register' : 'login');
  }

  function maskMail(e) { const s = String(e || ''), i = s.indexOf('@'); if (i < 1) return s; return s.slice(0, 1) + '•••••' + s.slice(i); }
  function openTwoFactor(parent, email, mailState) {
    const w = box(`
      <div class="aw-h">كود التحقق</div>
      <div class="aw-meta" style="border:0;padding:0">بعتنالك كود ٦ أرقام على <b dir="ltr">${maskMail(email)}</b> (إيميل صاحب الحساب)${mailState === 'sent' ? '' : ' — الإرسال مش متأكد، جرّب «إعادة إرسال الكود»'}.</div>
      <input id="awCode" inputmode="numeric" maxlength="6" dir="ltr" placeholder="000000" style="text-align:center;letter-spacing:6px;font-size:20px">
      <button class="aw-btn" id="awGo2">تأكيد الدخول</button>
      <div style="height:8px"></div>
      <button class="aw-btn" id="awResend" style="background:#2a2e39">إعادة إرسال الكود</button>
      <div class="aw-msg"></div>`);
    show(w);
    const rs = w.querySelector('#awResend');
    if (rs) rs.onclick = async () => {
      rs.disabled = true; rs.textContent = 'بنبعت…';
      const rr = await api('/auth/login/2fa/resend', { body: { email } });
      rs.disabled = false; rs.textContent = 'إعادة إرسال الكود';
      msg(w, rr.ok ? 'بعتنالك كود جديد على نفس الإيميل' : (rr.j.message || 'تعذر الإرسال — جرب تاني'), rr.ok ? 'ok' : 'err');
    };
    const go = w.querySelector('#awGo2');
    go.onclick = async () => {
      const code = (w.querySelector('#awCode').value || '').trim();
      if (code.length < 6) { msg(w, 'اكتب الكود كامل', 'err'); return; }
      go.disabled = true;
      const r = await api('/auth/login/2fa', { body: { email, code } });
      go.disabled = false;
      if (!r.ok) { msg(w, r.j.message || 'الكود غلط', 'err'); return; }
      setToken(r.j.token);
      if (!(await sessionStuck())) { msg(w, 'الدخول نجح بس الجهاز رافض يحفظ الجلسة (كوكي محظور) — افتح الموقع في المتصفح أو حدّث التطبيق.', 'err'); return; }
      hide();
      await afterLogin(r.j.user, 'login', null, r.j.token);
    };
  }

  /* v136: بعد أي دخول نتأكد إن السيرفر شايف الجلسة — بدل ما النافذة تلف وتظهر تاني */
  async function sessionStuck() {
    try {
      for (let i = 0; i < 4; i++) {
        const m = await api('/auth/me');
        if (m.ok && m.j && m.j.user) return true;
        await new Promise((r) => setTimeout(r, 700));
      }
    } catch (e) {}
    return false;
  }

  async function afterLogin(user, tab, verifyMail, tok) {
    ME = user;
    if (tok) setToken(tok);
    identity(user.id);          /* v147: المفاتيح بقت تحت الحساب ده */
    const _moved = claimGuest();   /* v147: رسومات الزائر تتنقل مرة واحدة للحساب */
    const _merged = mergeOldNamespaces();   /* v196: رسومات الجلسات القديمة على نفس الجهاز */
    const _snap = _moved ? snapDr() : null;   /* v167: نحتفظ بيها قبل السحب */
    try { sessionStorage.removeItem('smcc:idrl'); } catch (e) {}
    loadVersions();
    paintChrome();
    toast2(tab === 'register' ? 'الحساب اتعمل ✓' : 'أهلاً بيك 👋');
    /* v151: السحب الأول — بيعبّي خريطة النسخ من السيرفر، وبعدها بيرفع السجلات المحلية
       اللي السيرفر ما يعرفهاش. الرفع قبل السحب كان بيبعت version:0 فالسيرفر يعتبرها تعارض. */
    try { await pull(true); } catch (e) {}
    if (_snap) {
      try {
        const added = restoreDr(_snap);
        if (added > 0) { await push(); toast2('رسوماتك اللي عملتها كزائر انتقلت لحسابك (' + added + ')'); reloadDrawings(); }
      } catch (e) {}
    }
    if (tab === 'register') {
      setTimeout(() => {
        openAccount(verifyMail === 'sent'
          ? 'بعتنالك رسالة تأكيد على إيميلك — افتحها واضغط الزرار.'
          : 'الحساب اشتغل. رسالة التأكيد مش اتبعتت دلوقتي (إعداد الإيميل). تقدر تجرب «إعادة إرسال» بعدين.');
      }, 700);
    }
  }

  function openForgot() {
    const w = box(`
      <div class="aw-h">استعادة كلمة السر</div>
      <label>الإيميل اللي سجلت بيه</label><input id="awEmail" type="email" dir="ltr" autocomplete="email" placeholder="you@example.com">
      <div style="height:12px"></div>
      <button class="aw-btn" id="awGo">ابعت رابط الاستعادة</button>
      <div class="aw-msg"></div>
      <button class="aw-link" id="awBack">رجوع للدخول</button>`);
    show(w);
    const go = w.querySelector('#awGo'), em = w.querySelector('#awEmail');
    go.onclick = async () => {
      const email = (em.value || '').trim();
      if (!email) { msg(w, 'اكتب إيميلك', 'err'); return; }
      go.disabled = true;
      await api('/auth/forgot', { body: { email } });
      go.disabled = false;
      msg(w, 'لو الإيميل ده معمول له حساب، هيوصلك رابط لتغيير كلمة السر. شوف صندوق الوارد (والسبام).', 'ok');
    };
    w.querySelector('#awBack').onclick = () => openAuth('login');
  }

  function openReset(token) {
    const w = box(`
      <div class="aw-h">كلمة سر جديدة</div>
      <label>كلمة السر الجديدة (٨ حروف على الأقل)</label><input id="awPass" type="password" dir="ltr" autocomplete="new-password">
      <div style="height:8px"></div>
      <label>تأكيد كلمة السر</label><input id="awPass2" type="password" dir="ltr" autocomplete="new-password">
      <div style="height:12px"></div>
      <button class="aw-btn" id="awGo">حفظ</button>
      <div class="aw-msg"></div>`);
    show(w);
    const go = w.querySelector('#awGo');
    go.onclick = async () => {
      const p1 = w.querySelector('#awPass').value, p2 = w.querySelector('#awPass2').value;
      if (p1.length < 8) { msg(w, 'كلمة السر لازم ٨ حروف على الأقل', 'err'); return; }
      if (p1 !== p2) { msg(w, 'كلمتين السر مش زي بعض', 'err'); return; }
      go.disabled = true;
      const r = await api('/auth/reset', { body: { token, password: p1 } });
      go.disabled = false;
      if (!r.ok) { msg(w, r.j.message || 'الرابط انتهت صلاحيته', 'err'); return; }
      msg(w, 'كلمة السر اتغيرت ✓', 'ok');
      setTimeout(() => openAuth('login'), 900);
    };
  }

  function openAccount(note) {
    const created = ME && ME.created_at ? new Date(ME.created_at).toLocaleDateString('ar-EG') : '';
    const w = box(`
      <div class="aw-h">حسابي</div>
      <div class="aw-meta" style="border:0;padding:0">
        <div><b style="color:var(--tx)">${ME ? ME.email : ''}</b>
          ${ME && ME.verified ? '<span class="aw-badge">مؤكد</span>' : '<span class="aw-badge warn">مش مؤكد</span>'}
          ${ME && ME.is_admin ? '<span class="aw-badge">أدمن</span>' : ''}</div>
        ${ME && ME.is_admin ? '<a class="aw-btn aw-alt" id="awAdmin" href="/admin.html" style="display:block;text-align:center;text-decoration:none;box-sizing:border-box;margin:2px 0 4px">لوحة الإدارة</a>' : ''}
        <div>من ${created}</div>
        <div id="awSync">${lastSync ? 'متزامن ✓' : 'لسه مزامنة'}</div>
      </div>
      <div class="aw-msg ${note ? 'ok' : ''}">${note || ''}</div>
      <div class="aw-row">
        <button class="aw-btn aw-alt" id="awSyncNow">مزامنة الآن</button>
        <button class="aw-btn aw-alt" id="awLogout">خروج</button>
      </div>
      <button class="aw-btn aw-alt" id="awExport">تنزيل بياناتي (JSON)</button>
      ${ME && !ME.verified ? '<button class="aw-btn aw-alt" id="awResend">إعادة إرسال رسالة التأكيد</button>' : ''}
      <details style="font-size:12.5px;color:var(--mut)">
        <summary style="cursor:pointer;padding:4px 0">تغيير كلمة السر</summary>
        <div style="display:flex;flex-direction:column;gap:6px;padding-top:6px">
          <input id="awCur" type="password" dir="ltr" placeholder="كلمة السر الحالية">
          <input id="awNew" type="password" dir="ltr" placeholder="كلمة السر الجديدة">
          <button class="aw-btn aw-alt" id="awChg">حفظ كلمة السر</button>
        </div>
      </details>
      <details style="font-size:12.5px;color:var(--mut)">
        <summary style="cursor:pointer;padding:4px 0" class="aw-danger">حذف الحساب وكل بياناتي</summary>
        <div style="display:flex;flex-direction:column;gap:6px;padding-top:6px">
          <div>ده بيمسح الإيميل والرسومات والمفضلة والإعدادات والتنبيهات نهائيًا من السيرفر.</div>
          <input id="awDelPass" type="password" dir="ltr" placeholder="كلمة السر للتأكيد">
          <button class="aw-btn aw-alt aw-danger" id="awDel">حذف نهائي</button>
        </div>
      </details>`);
    show(w);

    w.querySelector('#awLogout').onclick = async () => {
      const ok = await push();               /* ممنوع نمسح المحلي قبل ما نتأكد إن كل حاجة اترفعت */
      if (!ok && !confirm('فيه تغييرات لسه مااترفعتش. تسجيل الخروج برضه؟ (هتتحفظ نسخة على الجهاز)')) return;
      await api('/auth/logout', { method: 'POST' });
      setToken('');
      identity('');                       /* v147: بيانات الحساب بتفضل في مفاتيحه */
      try { localStorage.removeItem(PREFIX + UIDKEY); } catch (e) {}
      ME = null; hide(); paintChrome();
      toast2('خرجت من الحساب');
      setTimeout(() => location.reload(), 300);
    };
    w.querySelector('#awSyncNow').onclick = async () => {
      const b = w.querySelector('#awSyncNow'); b.disabled = true;
      for (const k of BUCKETS) dirty[k] = 1;
      await push(); await pull(false); b.disabled = false;
      setSyncState('متزامن ✓');
    };
    w.querySelector('#awExport').onclick = () => { window.open('/api/auth/export', '_blank'); };
    const rs = w.querySelector('#awResend');
    if (rs) rs.onclick = async () => {
      rs.disabled = true;
      const r = await api('/auth/resend', { method: 'POST' });
      rs.disabled = false;
      msg(w, r.ok ? 'بعتنالك رسالة تأكيد تانية — شوف الإيميل.' : (r.j.message || 'تعذر الإرسال'), r.ok ? 'ok' : 'err');
    };
    const chg = w.querySelector('#awChg');
    if (chg) chg.onclick = async () => {
      const cur = w.querySelector('#awCur').value, nw = w.querySelector('#awNew').value;
      if (nw.length < 8) { msg(w, 'كلمة السر الجديدة لازم ٨ حروف', 'err'); return; }
      const r = await api('/auth/password', { body: { current: cur, password: nw } });
      msg(w, r.ok ? 'كلمة السر اتغيرت ✓' : (r.j.message || 'تعذر التغيير'), r.ok ? 'ok' : 'err');
    };
    const del = w.querySelector('#awDel');
    if (del) del.onclick = async () => {
      if (!confirm('متأكد؟ الحساب وكل بياناتك هتتمسح نهائيًا.')) return;
      const password = w.querySelector('#awDelPass').value;
      const r = await api('/auth/account', { method: 'DELETE', body: { password } });
      if (!r.ok) { msg(w, r.j.message || 'تعذر الحذف', 'err'); return; }
      try { const ns = smccNS(); const a = store.at(ns); a.keys().forEach((k) => a.del(k)); } catch (e) {}
      identity('');
      try { localStorage.removeItem(PREFIX + UIDKEY); } catch (e) {}
      ME = null; hide(); paintChrome();
      toast2('الحساب اتمسح');
    };
  }

  /* ------------------------------------------------------------------ gates */
  /* v175: القفل القديم للزائر اتشال — الزائر بيرسم لحد حدّ الـ٣ (plans.json) والحد هو اللي بيوقفه */
  function installGates() {}

  /* ------------------------------------------------------------------ boot */
  async function boot() {
    const probe = await api('/auth/health');
    ACCOUNTS = !!(probe.ok && probe.j && probe.j.db);
    /* v138: الجلسة الأول — أي خطأ في تركيب واجهة الحساب ما يمنعش تسجيل الدخول */
    try { const r0 = await api('/auth/me'); ME = (r0.ok && r0.j.user) || null; } catch (e) { ME = null; }
    /* v147: الهوية اللي على الجهاز لازم تطابق اللي السيرفر بيقولها — غير كده نعيد التحميل مرة واحدة */
    if (ME && ME.id !== SMCC_ID.uid && onceReload('u:' + ME.id)) { identity(ME.id); location.reload(); return; }
    if (!ME && SMCC_ID.uid && onceReload('g')) { identity(''); location.reload(); return; }
    if (ME) identity(ME.id);
    migrateLegacy();
    /* v196: دمج رسومات الجلسات القديمة على نفس الجهاز — لكل من عنده جلسة مفتوحة كمان، مش وقت الدخول بس */
    if (ME) { try { mergeOldNamespaces(); } catch (e) {} }
    try { window.__smccPrefs && window.__smccPrefs(); } catch (e) {}
    try { mountChrome(); } catch (e) {}
    if (!ACCOUNTS) { paintChrome(); return; }
    installGates();
    loadVersions();

    const q = new URLSearchParams(location.search);
    if (q.get('reset')) { openReset(q.get('reset')); }
    if (q.get('verified')) {
      toast2(q.get('verified') === '1' ? 'إيميلك اتأكد ✓' : 'رابط التأكيد انتهت صلاحيته');
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
    }

    const r = await api('/auth/me');
    ME = (r.ok && r.j.user) || null;
    if (!ME && token()) setToken('');
    if (ME) identity(ME.id);
    paintChrome();
    if (ME) {
      await pull(false);
      try { window.__smccPrefs && window.__smccPrefs(); } catch (e) {}
      if (q.get('verified')) { const m = await api('/auth/me'); if (m.ok) { ME = m.j.user; paintChrome(); } }
    }
  }

  window.SMC_AUTH = {
    get user() { return ME; },
    open: openAuth,
    account: openAccount,
    syncNow: () => { for (const k of BUCKETS) dirty[k] = 1; return push().then(() => pull(false)); },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
