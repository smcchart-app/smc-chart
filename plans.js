/* v161 — الخطط + مركز التحكم (واجهة). كل القرارات من السيرفر، هنا عرض وتنفيذ بس. */
(function () {
  'use strict';
  var ME = null;
  var LIMITS = { basic: { drawings: 10, indicators: 3, smc_tfs: 3, alerts: 0 }, pro: { drawings: 2000, indicators: 64, smc_tfs: 99, alerts: 200 }, proplus: { drawings: 20000, indicators: 64, smc_tfs: 99, alerts: 2000 } };
  var PLAN_NAME = { basic: 'الأساسية', pro: 'Pro', proplus: 'Pro+' };
  function api(path, opts) {
    return fetch(path, Object.assign({ credentials: 'include', headers: { 'content-type': 'application/json' } }, opts || {})).then(function (r) {
      return r.text().then(function (t) { var j = {}; try { j = JSON.parse(t); } catch (e) {} return { ok: r.ok, status: r.status, body: j }; });
    });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function loadPlans() {
    return fetch('/plans.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.plans) { PLAN_NAME = { basic: j.plans.basic.name, pro: j.plans.pro.name, proplus: j.plans.proplus.name };
        Object.keys(j.plans).forEach(function (k) { LIMITS[k] = { drawings: j.plans[k].drawings, indicators: j.plans[k].indicators, smc_tfs: j.plans[k].smc_tfs, alerts: j.plans[k].alerts }; });
        window.SMCPLANS = j; }
      return j;
    }).catch(function () { return null; });
  }
  function loadMe() {
    return api('/api/plan/me').then(function (r) {
      ME = r.body || { plan: 'basic', limits: LIMITS.basic, role: 'user' };
      if (!ME.limits) ME.limits = LIMITS[ME.plan] || LIMITS.basic;
      window.SMCPLAN = ME;
      paintRows();
      return ME;
    }).catch(function () { return null; });
  }
  var CSS = '<style id="planCss">'
    + '.pc-row{display:flex;align-items:center;gap:10px;padding:14px 12px;border-bottom:1px solid var(--line);cursor:pointer}'
    + '.pc-row b{flex:1;font-size:14px}.pc-row small{color:var(--mut);font-size:11px;display:block;margin-top:2px;font-weight:400}'
    + '.pc-badge{font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(41,98,255,.18);color:#9db9ff;border:1px solid rgba(41,98,255,.4)}'
    + '.pc-badge.pro{background:rgba(38,166,154,.18);color:#7ee3d6;border-color:rgba(38,166,154,.45)}'
    + '.pc-tabs{display:flex;gap:6px;padding:8px;border-bottom:1px solid var(--line)}'
    + '.pc-tabs button{flex:1;min-height:40px;border:1px solid var(--line);background:none;color:var(--tx);border-radius:10px;font:inherit;font-size:12.5px}'
    + '.pc-tabs button.on{background:var(--acc);border-color:var(--acc);color:#fff;font-weight:700}'
    + '.pc-card{background:rgba(255,255,255,.03);border:1px solid var(--line);border-radius:12px;padding:12px;margin:8px 0}'
    + '.pc-line{display:flex;justify-content:space-between;gap:8px;padding:5px 0;font-size:13px;border-bottom:1px dashed rgba(255,255,255,.06)}'
    + '.pc-line:last-child{border:0}.pc-line i{font-style:normal;color:var(--mut)}'
    + '.pc-btn{min-height:42px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--tx);font:inherit;font-size:13px;padding:0 14px}'
    + '.pc-btn.p{background:var(--acc);border-color:var(--acc);color:#fff;font-weight:700}'
    + '.pc-btn.d{color:#ff9e9c;border-color:rgba(239,83,80,.5)}'
    + '.pc-in{width:100%;min-height:42px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--tx);font:inherit;padding:0 10px}'
    + '.pc-row2{display:flex;gap:8px;align-items:center;margin:6px 0}.pc-row2 .pc-in{flex:1}'
    + '.pc-mut{color:var(--mut);font-size:11.5px;line-height:1.7}'
    + '.pc-perms{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}'
    + '.pc-pill{font:inherit;font-size:11px;padding:6px 10px;border-radius:999px;border:1px solid var(--line);background:none;color:var(--mut)}'
    + '.pc-pill.on{background:rgba(41,98,255,.18);border-color:rgba(41,98,255,.5);color:#9db9ff;font-weight:700}'
    + '</style>';
  function injectCss() { if (!document.getElementById('planCss')) { var d = document.createElement('div'); d.innerHTML = CSS; document.head.appendChild(d.firstChild); } }

  /* ---- صفوف في ملف التعريف ---- */
  function paintRows() {
    var plist = document.querySelector('#side .plist') || document.querySelector('.plist');
    if (!plist || !ME) return;
    var host = plist;
    if (!document.getElementById('pcPlanRow')) {
      var r1 = document.createElement('button');
      r1.id = 'pcPlanRow'; r1.className = 'pc-row';
      r1.innerHTML = '<span>💎</span><b>الخطة<small>المزايا والحدود والترقية</small></b><span class="pc-badge" id="pcPlanBadge">—</span>';
      r1.onclick = openPlans;
      var anchor = host.querySelector('[data-a="about"]');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(r1, anchor); else host.appendChild(r1);
    }
    var badge = document.getElementById('pcPlanBadge');
    if (badge) { badge.textContent = PLAN_NAME[ME.plan] || ME.plan; badge.className = 'pc-badge' + (ME.plan !== 'basic' ? ' pro' : ''); }
    var staff = ME.role === 'admin' || ME.role === 'moderator';
    if (staff && !document.getElementById('pcAdminRow')) {
      var r2 = document.createElement('button');
      r2.id = 'pcAdminRow'; r2.className = 'pc-row';
      r2.innerHTML = '<span>🛡️</span><b>مركز التحكم<small>إدارة المستخدمين والمحتوى</small></b><span>›</span>';
      r2.onclick = openCenter;
      var planRow = document.getElementById('pcPlanRow');
      if (planRow && planRow.parentNode) planRow.parentNode.insertBefore(r2, planRow.nextSibling);
    }
    if (!staff && document.getElementById('pcAdminRow')) document.getElementById('pcAdminRow').remove();
  }

  /* ---- صفحة الخطط ---- */
  function openPlans() {
    injectCss();
    var m = document.getElementById('modal');
    if (!m) return;
    var L = ME && ME.limits ? ME.limits : LIMITS.basic;
    var rows = [
      ['عدد الرسومات', L.drawings, '١٠'],
      ['المؤشرات المفعّلة مع بعض', L.indicators, '٣'],
      ['فريمات استراتيجية SMC', L.smc_tfs, '٣'],
      ['التنبيهات', L.alerts, 'مفيش'],
    ];
    m.innerHTML = '<div class="box"><div class="mh"><b>الخطة والترقية</b><span style="flex:1"></span><button class="btn" id="pcX">تم</button></div>'
      + '<div class="mb"><div class="pc-card"><div style="display:flex;align-items:center;gap:8px"><b style="font-size:16px">خطتك: ' + (PLAN_NAME[ME.plan] || ME.plan) + '</b>'
      + (ME.until ? '<span class="pc-mut">حتى ' + new Date(ME.until).toLocaleDateString('ar-EG') + '</span>' : '')
      + '</div><div class="pc-mut">الحدود بتتنفذ من السيرفر — لو وصلت الحد هيظهرلك تنبيه بترقية.</div></div>'
      + '<div class="pc-card">' + rows.map(function (r) { return '<div class="pc-line"><i>' + r[0] + '</i><b>' + r[1] + '</b></div>'; }).join('') + '</div>'
      + '<div class="pc-card"><b>عندك كود تفعيل؟</b><div class="pc-row2"><input class="pc-in" id="pcCode" placeholder="SMC-XXXX-XXXX-XXXX"><button class="pc-btn p" id="pcRedeem">فعّل</button></div><div class="pc-mut" id="pcCodeMsg"></div></div>'
      + '<div class="pc-card"><b>عايز Pro؟</b><div class="pc-mut">اطلب الترقية وهتوصل لصاحب الموقع، وهو بيرد عليك.</div><div class="pc-row2"><button class="pc-btn p" id="pcAsk" style="flex:1">اطلب ترقية Pro</button></div><div class="pc-mut" id="pcAskMsg"></div></div>'
      + '<div class="pc-card"><b>مقارنة سريعة</b><div class="pc-line"><i>الزائر</i><b>٣ رسومات · مؤشر واحد</b></div><div class="pc-line"><i>الأساسية</i><b>مجاني · ١٠ رسومات · ٣ مؤشرات</b></div><div class="pc-line"><i>Pro</i><b>٢٠٠٠ رسمة · ٦٤ مؤشر · تنبيهات</b></div><div class="pc-line"><i>Pro+</i><b>٢٠٠٠٠ رسمة · كل المزايا</b></div></div>'
      + '</div></div>';
    m.hidden = false;
    document.getElementById('pcX').onclick = function () { m.hidden = true; };
    document.getElementById('pcRedeem').onclick = function () {
      var code = (document.getElementById('pcCode').value || '').trim();
      var msg = document.getElementById('pcCodeMsg');
      if (!code) { msg.textContent = 'اكتب الكود'; return; }
      api('/api/plan/redeem', { method: 'POST', body: JSON.stringify({ code: code }) }).then(function (r) {
        if (r.ok) { msg.textContent = 'اتفعّل ✓ خطة ' + (PLAN_NAME[r.body.plan] || r.body.plan); loadMe(); }
        else msg.textContent = (r.body && r.body.message) || 'الكود مش صالح';
      });
    };
    document.getElementById('pcAsk').onclick = function () {
      var msg = document.getElementById('pcAskMsg');
      api('/api/plan/request', { method: 'POST', body: JSON.stringify({ plan: 'pro' }) }).then(function (r) {
        msg.textContent = r.ok ? 'تم إرسال الطلب ✓ صاحب الموقع هيوصله تنبيه.' : ((r.body && r.body.message) || 'تعذر إرسال الطلب');
      });
    };
  }

  /* ---- مركز التحكم ---- */
  function openCenter() {
    injectCss();
    var m = document.getElementById('modal');
    if (!m) return;
    var isAdmin = ME.role === 'admin' || ME.role === 'owner' || ME.is_owner;
    var isOwner = !!ME.is_owner || ME.role === 'owner';
    var P = ME.perms || { users: 1, requests: 1, codes: 0, audit: 0, all: isAdmin };
    var can = function (k) { return !!(P.all || P[k]); };
    m.innerHTML = '<div class="box"><div class="mh"><b>مركز التحكم</b><span style="flex:1"></span><button class="btn" id="pcCX">تم</button></div>'
      + '<div class="pc-tabs">'
      + (can('users') ? '<button data-t="users" class="on">المستخدمون</button>' : '')
      + (can('requests') ? '<button data-t="reqs"' + (can('users') ? '' : ' class="on"') + '>الطلبات</button>' : '')
      + (can('codes') ? '<button data-t="codes">الأكواد</button>' : '')
      + (can('audit') ? '<button data-t="errors">الأخطاء</button>' : '')
      + (can('audit') ? '<button data-t="log">السجل</button>' : '')
      + '</div>'
      + '<div class="mb" id="pcBody"></div></div>';
    m.hidden = false;
    document.getElementById('pcCX').onclick = function () { m.hidden = true; };
    var body = document.getElementById('pcBody');
    var tabs = m.querySelectorAll('.pc-tabs button');
    function tab(t) {
      tabs.forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
      if (t === 'users') usersTab(body, isAdmin, isOwner);
      else if (t === 'reqs') reqsTab(body, can('requests'));
      else if (t === 'codes') codesTab(body, isAdmin, isOwner);
      else if (t === 'errors') errorsTab(body);
      else logTab(body);
    }
    tabs.forEach(function (b) { b.onclick = function () { tab(b.dataset.t); }; });
    tab(tabs.length ? tabs[0].dataset.t : 'users');
  }
  /* v193: آخر أخطاء المتصفح اللي وصلت للسيرفر */
  function errorsTab(body) {
    body.innerHTML = '<div class="pc-mut">بتحمّل…</div>';
    api('/api/admin/errors').then(function (r) {
      if (!r.ok) { body.innerHTML = '<div class="pc-mut">' + (r.status === 403 ? 'مش مسموح لك بالصفحة دي' : 'تعذر التحميل') + '</div>'; return; }
      var L = r.body.errors || [];
      if (!L.length) { body.innerHTML = '<div class="pc-mut">مفيش أخطاء مسجلة 🎉</div>'; return; }
      body.innerHTML = L.map(function (e) {
        var when = String(e.ts || '').replace('T', ' ').slice(0, 16);
        return '<div class="pc-card" style="padding:9px"><b style="font-size:12px;display:block">' + esc(e.kind || 'error') + ' · ' + esc(when) + '</b>'
          + '<div class="pc-mut" style="font-size:11.5px;word-break:break-word">' + esc(String(e.msg || '').slice(0, 220)) + '</div>'
          + '<div class="pc-mut" style="font-size:10.5px;word-break:break-all">' + esc(String(e.src || '').slice(0, 120)) + (e.line ? ':' + e.line : '') + (e.email ? ' · ' + esc(e.email) : '') + '</div></div>';
      }).join('');
    });
  }
  function usersTab(body, isAdmin, isOwner) {
    body.innerHTML = '<div class="pc-row2"><input class="pc-in" id="pcQ" placeholder="ابحث بالإيميل"><button class="pc-btn" id="pcQS">بحث</button></div>'
      + (isOwner ? '<div class="pc-card" style="padding:10px"><b style="font-size:12.5px">تعيين بالإيميل (قبل ما يسجل)</b><div class="pc-row2"><input class="pc-in" id="pcEm" placeholder="email@example.com"><select class="pc-in" id="pcEmRole" style="max-width:110px"><option value="moderator">مشرف</option><option value="admin">أدمن</option><option value="user">مستخدم</option></select></div><div class="pc-row2"><button class="pc-btn p" id="pcEmGo" style="flex:1">عيّن</button></div><div class="pc-mut" id="pcEmMsg"></div></div>' : '')
      + '<div id="pcUL"><div class="pc-mut">بتحمّل…</div></div>';
    function run() {
      var q = (document.getElementById('pcQ').value || '').trim();
      api('/api/admin/users' + (q ? '?q=' + encodeURIComponent(q) : '')).then(function (r) {
        var L = document.getElementById('pcUL');
        if (!r.ok) { L.innerHTML = '<div class="pc-mut">' + (r.status === 403 ? 'مش مسموح لك بالصفحة دي' : 'تعذر التحميل') + '</div>'; return; }
        var us = r.body.users || [];
        L.innerHTML = us.map(function (u) {
          var badge = u.role === 'owner' ? 'المالك' : u.role === 'admin' ? 'أدمن' : u.role === 'moderator' ? 'مشرف' : 'مستخدم';
          var sel = (isOwner && u.role !== 'owner') ? '<select class="pc-in" data-role="' + esc(u.email) + '" style="max-width:110px;min-height:36px">'
            + ['user', 'moderator', 'admin'].map(function (x) { return '<option value="' + x + '"' + (u.role === x ? ' selected' : '') + '>' + (x === 'admin' ? 'أدمن' : x === 'moderator' ? 'مشرف' : 'مستخدم') + '</option>'; }).join('') + '</select>' : '<span class="pc-badge">' + badge + '</span>';
          var pm = u.perms || {};
          var sw = (isOwner && u.role === 'moderator') ? '<div class="pc-perms">' + [['users', 'المستخدمون'], ['requests', 'الطلبات'], ['codes', 'الأكواد'], ['audit', 'السجل']].map(function (k) {
            return '<button class="pc-pill' + (pm[k[0]] ? ' on' : '') + '" data-perm="' + k[0] + '" data-em="' + esc(u.email) + '">' + k[1] + '</button>';
          }).join('') + '</div>' : '';
          var until = u.plan_until ? (' · لحد ' + String(u.plan_until).slice(0, 10)) : '';
          /* v192: حساب الاختبار متعلّم بوضوح — مايتلخبطش مع حسابات حقيقية */
          var isTest = /\+smctest@/i.test(u.email || '');
          if (isTest) until += ' · <span class="pc-badge" style="background:rgba(247,166,0,.18);color:#f7a600;border-color:rgba(247,166,0,.5)">حساب اختبار — متلمسش</span>';
          /* v190: منح يدوي بمدة — للمالك والأدمن */
          var grant = (isAdmin || isOwner) ? ('<div class="pc-row2" style="margin-top:6px">'
            + '<select class="pc-in" data-gplan="' + esc(u.email) + '" style="max-width:90px"><option value="pro">Pro</option><option value="proplus">Pro+</option><option value="basic">أساسية</option></select>'
            + '<select class="pc-in" data-gdays="' + esc(u.email) + '" style="max-width:110px"><option value="0">دائم</option><option value="7">٧ أيام</option><option value="30">٣٠ يوم</option><option value="90">٩٠ يوم</option></select>'
            + '<button class="pc-btn p" data-grant="' + esc(u.email) + '">منح</button></div>') : '';
          return '<div class="pc-card" style="padding:10px"><div style="display:flex;align-items:center;gap:8px"><div style="flex:1;min-width:0"><b style="font-size:12.5px;display:block;overflow:hidden;text-overflow:ellipsis">' + esc(u.email) + '</b><span class="pc-mut">' + (PLAN_NAME[u.plan] || u.plan || 'basic') + until + '</span></div>' + sel + '</div>' + sw + grant + '</div>';
        }).join('') || '<div class="pc-mut">مفيش نتائج</div>';
        L.querySelectorAll('[data-perm]').forEach(function (b) {
          b.onclick = function () {
            var cur = {}; L.querySelectorAll('[data-perm][data-em="' + b.dataset.em + '"]').forEach(function (x) { cur[x.dataset.perm] = x.classList.contains('on') ? 1 : 0; });
            cur[b.dataset.perm] = cur[b.dataset.perm] ? 0 : 1;
            api('/api/admin/perms', { method: 'POST', body: JSON.stringify({ email: b.dataset.em, perms: cur }) }).then(function (rr) { if (rr.ok) run(); else alert((rr.body && rr.body.message) || 'تعذر التغيير'); });
          };
        });
        L.querySelectorAll('[data-grant]').forEach(function (b) {
          b.onclick = function () {
            var em = b.dataset.grant;
            var pl = L.querySelector('[data-gplan="' + em + '"]').value;
            var dy = Number(L.querySelector('[data-gdays="' + em + '"]').value || 0);
            b.disabled = true;
            api('/api/admin/grant', { method: 'POST', body: JSON.stringify({ email: em, plan: pl, days: dy }) }).then(function (rr) {
              b.disabled = false;
              if (!rr.ok) { alert((rr.body && rr.body.message) || 'تعذر المنح'); return; }
              b.textContent = 'تم ✓';
              setTimeout(function () { run(); }, 700);
            });
          };
        });
        L.querySelectorAll('select[data-role]').forEach(function (s) {
          s.onchange = function () {
            api('/api/admin/role', { method: 'POST', body: JSON.stringify({ email: s.dataset.role, role: s.value }) }).then(function (rr) {
              if (!rr.ok) { alert((rr.body && rr.body.message) || 'تعذر التغيير'); run(); }
              else { s.blur(); }
            });
          };
        });
      });
    }
    var emGo = document.getElementById('pcEmGo');
    if (emGo) emGo.onclick = function () {
      var em = (document.getElementById('pcEm').value || '').trim();
      var role = document.getElementById('pcEmRole').value;
      var msg = document.getElementById('pcEmMsg');
      if (!em) { msg.textContent = 'اكتب إيميل'; return; }
      api('/api/admin/role', { method: 'POST', body: JSON.stringify({ email: em, role: role }) }).then(function (r) {
        msg.textContent = r.ok ? ('اتعيّن ✓ ' + (r.body.pending ? 'هيتطبق أول دخول' : 'فورًا')) : ((r.body && r.body.message) || 'تعذر');
        if (r.ok) run();
      });
    };
    document.getElementById('pcQS').onclick = run;
    document.getElementById('pcQ').onkeydown = function (e) { if (e.key === 'Enter') run(); };
    run();
  }
  function reqsTab(body, isAdmin) {
    body.innerHTML = '<div id="pcRL"><div class="pc-mut">بتحمّل…</div></div>';
    api('/api/admin/requests?status=pending').then(function (r) {
      var L = document.getElementById('pcRL');
      if (!r.ok) { L.innerHTML = '<div class="pc-mut">' + (r.status === 403 ? 'مش مسموح' : 'تعذر التحميل') + '</div>'; return; }
      var rq = r.body.requests || [];
      L.innerHTML = rq.length ? rq.map(function (x) {
        return '<div class="pc-card"><b style="font-size:13px">' + esc(x.email) + '</b><div class="pc-mut">خطة ' + esc(x.plan) + ' · ' + new Date(x.created_at).toLocaleString('ar-EG') + (x.note ? '<br>' + esc(x.note) : '') + '</div>'
          + (isAdmin ? '<div class="pc-row2"><button class="pc-btn p" data-ap="' + esc(x.id) + '">موافقة (٣٠ يوم)</button><button class="pc-btn d" data-rj="' + esc(x.id) + '">رفض</button></div>' : '') + '</div>';
      }).join('') : '<div class="pc-mut">مفيش طلبات معلقة</div>';
      L.querySelectorAll('[data-ap]').forEach(function (b) { b.onclick = function () { decide(b.dataset.ap, true); }; });
      L.querySelectorAll('[data-rj]').forEach(function (b) { b.onclick = function () { decide(b.dataset.rj, false); }; });
    });
    function decide(id, ok) {
      api('/api/admin/requests/decide', { method: 'POST', body: JSON.stringify({ id: id, approve: ok, days: 30 }) }).then(function () { reqsTab(body, isAdmin); });
    }
  }
  function codesTab(body, isAdmin, isOwner) {
    body.innerHTML = (isAdmin ? '<div class="pc-card"><b>كود جديد</b><div class="pc-row2"><input class="pc-in" id="pcDays" type="number" value="30" placeholder="أيام"><input class="pc-in" id="pcUses" type="number" value="1" placeholder="عدد الاستخدام"></div><div class="pc-row2"><button class="pc-btn p" id="pcNew" style="flex:1">اعمل كود</button></div><div class="pc-mut" id="pcCodeOut"></div></div>' : '')
      + '<div id="pcFounder" class="pc-card"><b>خطة المؤسسين</b><div class="pc-mut" id="pcFMsg">أول ٢٠ مستخدم ياخدوا Pro دائم.</div>' + (isAdmin ? '<div class="pc-row2"><button class="pc-btn p" id="pcFBtn" style="flex:1">فعّل للمؤسسين المتبقيين</button></div>' : '') + '</div>'
      + '<div id="pcCL"><div class="pc-mut">بتحمّل…</div></div>';
    api('/api/admin/codes').then(function (r) {
      var L = document.getElementById('pcCL');
      if (!r.ok) { L.innerHTML = '<div class="pc-mut">' + (r.status === 403 ? 'مش مسموح' : 'تعذر التحميل') + '</div>'; return; }
      var cs = r.body.codes || [];
      L.innerHTML = cs.length ? cs.map(function (c) {
        return '<div class="pc-card" style="padding:10px"><b style="font-size:13px;letter-spacing:.5px">' + esc(c.code) + '</b><div class="pc-mut">' + esc(c.plan) + ' · ' + c.days + ' يوم · باقي ' + c.uses_left + ' استخدام</div></div>';
      }).join('') : '<div class="pc-mut">مفيش أكواد</div>';
    });
    if (isAdmin) {
      var fb = document.getElementById('pcFBtn');
      if (fb) {
        api('/api/admin/founder').then(function (r) { if (r.ok) document.getElementById('pcFMsg').textContent = 'اتمنح ' + r.body.granted + ' من ' + r.body.limit + ' — فاضل ' + r.body.left; });
        fb.onclick = function () {
          api('/api/admin/founder', { method: 'POST' }).then(function (r) {
            document.getElementById('pcFMsg').textContent = r.ok ? ('اتمنح ' + r.body.granted + ' مستخدم Pro دائم — فاضل ' + r.body.left) : 'تعذر التنفيذ';
          });
        };
      }
    }
    if (isAdmin) document.getElementById('pcNew').onclick = function () {
      api('/api/admin/codes', { method: 'POST', body: JSON.stringify({ days: +document.getElementById('pcDays').value || 30, uses: +document.getElementById('pcUses').value || 1, plan: 'pro' }) }).then(function (r) {
        document.getElementById('pcCodeOut').textContent = r.ok ? ('الكود: ' + r.body.code) : 'تعذر الإنشاء';
        if (r.ok) codesTab(body, isAdmin, isOwner);
      });
    };
  }
  function logTab(body) {
    body.innerHTML = '<div id="pcLL"><div class="pc-mut">بتحمّل…</div></div>';
    api('/api/admin/audit').then(function (r) {
      var L = document.getElementById('pcLL');
      if (!r.ok) { L.innerHTML = '<div class="pc-mut">' + (r.status === 403 ? 'مش مسموح' : 'تعذر التحميل') + '</div>'; return; }
      var lg = r.body.log || [];
      L.innerHTML = lg.length ? lg.map(function (x) {
        return '<div class="pc-card" style="padding:8px 10px"><b style="font-size:12px">' + esc(x.action) + '</b> <span class="pc-mut">' + esc(x.target) + '</span><div class="pc-mut">' + esc(x.actor_email) + ' · ' + new Date(x.ts).toLocaleString('ar-EG') + (x.detail ? ' · ' + esc(x.detail) : '') + '</div></div>';
      }).join('') : '<div class="pc-mut">السجل فاضي</div>';
    });
  }
  /* v166: حائط الزائر — رسالة واضحة + زرار تسجيل الدخول */
  window.__smcGuestWall = function () {
    var m = document.getElementById('modal'); if (!m) return;
    var g = (window.SMCPLANS && window.SMCPLANS.plans && window.SMCPLANS.plans.guest) || { drawings: 3, indicators: 1 };
    var b = (window.SMCPLANS && window.SMCPLANS.plans && window.SMCPLANS.plans.basic) || { drawings: 10, indicators: 3 };
    m.innerHTML = '<div class="box"><div class="mh"><b>وصلت حد الزائر</b><span style="flex:1"></span><button class="btn" id="gwX">تمام</button></div>'
      + '<div class="mb"><div class="pc-card"><b>الزائر: ' + g.drawings + ' رسومات و' + g.indicators + ' مؤشر</b>'
      + '<div class="pc-mut">سجّل دخول مجانًا وتاخد ' + b.drawings + ' رسومات و' + b.indicators + ' مؤشرات، والرسومات اللي عملتها بتنتقل معاك لحسابك.</div>'
      + '<div class="pc-row2"><button class="pc-btn p" id="gwLogin" style="flex:1">تسجيل الدخول</button></div></div></div></div>';
    m.hidden = false;
    document.getElementById('gwX').onclick = function () { m.hidden = true; };
    document.getElementById('gwLogin').onclick = function () {
      m.hidden = true;
      try { window.SMC_AUTH && window.SMC_AUTH.open && window.SMC_AUTH.open(); } catch (e) {}
    };
  };
  window.__smcOpenPlans = openPlans;
  window.__smcOpenCenter = openCenter;
  window.__smcReloadPlan = loadMe;
  var boot = function () { injectCss(); loadPlans().then(loadMe); setInterval(paintRows, 1500); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
