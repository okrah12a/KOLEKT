/* Kolekt shared client: API helper, session guard, helpers, demo backend.
 * Every page loads ../shared/config.js then ../shared/kolekt.js. */
(function () {
  'use strict';
  var CFG = window.KOLEKT_CONFIG || {};
  var qs = new URLSearchParams(location.search);

  /* ---------- settings (URL overrides are remembered) ---------- */
  function store(k, v) { try { if (v === null) sessionStorage.removeItem(k); else if (v !== undefined) sessionStorage.setItem(k, v); return sessionStorage.getItem(k); } catch (e) { return null; } }
  if (qs.get('api')) { try { localStorage.setItem('kolekt_api', qs.get('api')); } catch (e) {} }
  if (qs.get('demo') === '1') store('kolekt_demo', '1');
  if (qs.get('demo') === '0') { store('kolekt_demo', null); store('kolekt_demo_off', '1'); }
  var API = (function () { try { return localStorage.getItem('kolekt_api'); } catch (e) { return null; } })() || CFG.apiBase;
  function demoOn() {
    if (CFG.demo === 'off' || store('kolekt_demo_off')) return store('kolekt_demo') === '1';
    return CFG.demo === 'on' || store('kolekt_demo') === '1';
  }
  function setDemo(on) { store('kolekt_demo', on ? '1' : null); if (!on) store('kolekt_demo_off', '1'); }

  /* ---------- small helpers ---------- */
  var toMinor = function (major) { return Math.round(Number(major) * 100); };
  var formatMoney = function (minor, currency) {
    try { return new Intl.NumberFormat('en-NG', { style: 'currency', currency: currency || 'NGN' }).format((minor || 0) / 100); }
    catch (e) { return (currency || '') + ' ' + ((minor || 0) / 100).toFixed(2); }
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var initials = function (name) { return String(name || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); };
  var fmtDate = function (d) { if (!d) return '—'; var x = new Date(d.length === 10 ? d + 'T00:00:00' : d); return isNaN(x) ? '—' : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  var timeAgo = function (iso) {
    var s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' hr ago'; if (s < 604800) return Math.floor(s / 86400) + ' d ago';
    return fmtDate(iso);
  };
  var LABELS = {
    category: { trips_events: 'Trips & Events', clubs_associations: 'Clubs & Associations', family_friends: 'Family & Friends', workplace: 'Workplace', community_project: 'Community Project' },
    frequency: { one_time: 'One time', weekly: 'Weekly', monthly: 'Monthly' },
    method: { card: 'Card', bank_transfer: 'Bank transfer', ussd: 'USSD', mobile_money: 'Mobile money' },
    status: { pending: 'Pending', success: 'Successful', failed: 'Failed', approved: 'Approved', rejected: 'Rejected' },
    splitMode: { equal: 'Equal split', custom: 'Custom split' },
  };
  var PHONE_RE = /^\+[1-9]\d{7,14}$/;
  var normalizePhone = function (p) { return String(p || '').replace(/[\s-]/g, ''); };
  var isValidPhone = function (p) { return PHONE_RE.test(normalizePhone(p)); };

  /* ---------- toast + banner (inline styles so they never depend on Tailwind) ---------- */
  function toast(message, kind) {
    var t = document.createElement('div');
    t.setAttribute('role', 'status');
    t.textContent = message;
    var bg = kind === 'error' ? '#DE3730' : kind === 'success' ? '#16B89A' : '#24243B';
    t.style.cssText = 'position:fixed;left:50%;bottom:88px;transform:translateX(-50%);z-index:9999;max-width:90vw;padding:12px 18px;border-radius:12px;color:#fff;font:600 14px "Plus Jakarta Sans",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.2);background:' + bg;
    document.body.appendChild(t);
    setTimeout(function () { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 300); }, 3200);
  }
  function showBanner() {
    if (document.getElementById('kolekt-demo-banner') || !document.body) return;
    var b = document.createElement('div');
    b.id = 'kolekt-demo-banner';
    b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9998;background:#24243B;color:#fff;font:600 12px "Plus Jakarta Sans",sans-serif;padding:6px 12px;display:flex;gap:12px;justify-content:center;align-items:center;flex-wrap:wrap';
    b.innerHTML = '<span>DEMO MODE: running on built-in sample backend (data stays in this browser)</span>' +
      '<button id="kb-sample" style="background:#FFB547;color:#291800;border-radius:6px;padding:2px 10px;font-weight:700">Load sample data</button>' +
      '<button id="kb-reset" style="background:#ffffff22;border-radius:6px;padding:2px 10px">Reset demo</button>' +
      '<button id="kb-live" style="background:#ffffff22;border-radius:6px;padding:2px 10px">Use live API</button>';
    document.body.appendChild(b);
    document.body.style.paddingTop = '32px';
    document.getElementById('kb-sample').onclick = function () { Mock.seedSample(); location.href = rel('dashboard/Dashboard.html'); };
    document.getElementById('kb-reset').onclick = function () { Mock.reset(); location.href = rel('auth/Auth.html'); };
    document.getElementById('kb-live').onclick = function () { setDemo(false); location.href = rel('auth/Auth.html'); };
  }
  function rel(p) { return new URL('../' + p, document.currentScript ? document.currentScript.src : location.href).href; }
  var BASE = (function () { var s = document.querySelector('script[src*="shared/kolekt.js"]'); return new URL('../', s ? s.src : location.href).href; })();
  rel = function (p) { return BASE + p; };
  document.addEventListener('DOMContentLoaded', function () { if (demoOn()) showBanner(); });

  /* ---------- API ---------- */
  async function api(path, opts) {
    opts = opts || {};
    var method = opts.method || 'GET';
    if (demoOn()) { return Mock.call(method, path, opts); }
    var options = { method: method, credentials: 'include', headers: {} };
    if (opts.form) options.body = opts.form;
    else if (opts.body !== undefined) { options.headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(opts.body); }
    var res, json;
    try { res = await fetch(API + path, options); }
    catch (e) {
      if (CFG.demo === 'auto' && !store('kolekt_demo_off')) { setDemo(true); showBanner(); return Mock.call(method, path, opts); }
      throw { code: 'NETWORK_ERROR', message: 'Cannot reach the server. Check your connection and try again.' };
    }
    try { json = await res.json(); } catch (e) { throw { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side. Please try again.' }; }
    if (!json.success) throw json.error || { code: 'INTERNAL_ERROR', message: 'Something went wrong.' };
    return json.data;
  }

  var ME = null;
  async function requireAuth() {
    try { var d = await api('/auth/me'); ME = d.user; window.KOLEKT_USER = ME; fillUserBits(ME); return ME; }
    catch (e) { if (e && (e.code === 'UNAUTHORIZED' || e.code === 'NETWORK_ERROR')) { location.href = rel('auth/Auth.html'); return new Promise(function () {}); } throw e; }
  }
  async function logout() { try { await api('/auth/logout', { method: 'POST' }); } catch (e) {} location.href = rel('auth/Auth.html'); }
  function fillUserBits(u) { document.querySelectorAll('[data-user-name]').forEach(function (el) { el.textContent = u.name; }); document.querySelectorAll('[data-user-first]').forEach(function (el) { el.textContent = u.name.split(' ')[0]; }); document.querySelectorAll('[data-user-initials]').forEach(function (el) { el.textContent = initials(u.name); }); }

  /* Put server field errors under inputs. Each input needs name="field" or data-field="field". */
  function showFieldErrors(form, fields) {
    form.querySelectorAll('.k-field-err').forEach(function (n) { n.remove(); });
    Object.keys(fields || {}).forEach(function (k) {
      var inp = form.querySelector('[name="' + k + '"],[data-field="' + k + '"]');
      var p = document.createElement('p');
      p.className = 'k-field-err font-body text-body-sm';
      p.style.color = '#93000A';
      p.textContent = fields[k];
      if (inp) { (inp.closest('label') || inp.parentElement).appendChild(p); } else { form.appendChild(p); }
    });
  }
  function clearFieldErrors(form) { form.querySelectorAll('.k-field-err').forEach(function (n) { n.remove(); }); }
  function setBusy(btn, busy, text) { if (!btn) return; if (busy) { btn.dataset.t = btn.innerHTML; btn.disabled = true; btn.style.opacity = '.7'; if (text) btn.textContent = text; } else { btn.disabled = false; btn.style.opacity = ''; if (btn.dataset.t) btn.innerHTML = btn.dataset.t; } }

  /* Unread badge on any element with data-unread-badge. */
  async function refreshBadge() {
    try {
      var d = await api('/notifications?unread=true&limit=1');
      document.querySelectorAll('[data-unread-badge]').forEach(function (el) { el.textContent = d.unreadCount > 99 ? '99+' : d.unreadCount; el.classList.toggle('hidden', !d.unreadCount); });
      return d.unreadCount;
    } catch (e) { return 0; }
  }

  /* ---------- Socket.IO (real) or in-browser simulation (demo) ---------- */
  function loadScript(src) { return new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); }); }
  async function connectSocket() {
    if (demoOn()) return Mock.socket(ME);
    if (!window.io) await loadScript('https://cdn.socket.io/4.7.5/socket.io.min.js');
    var url = CFG.socketUrl || API.replace(/\/api\/v1\/?$/, '');
    var s = window.io(url, { withCredentials: true });
    s.on('connect_error', function (err) { if (err && err.message === 'UNAUTHORIZED') location.href = rel('auth/Auth.html'); });
    return s;
  }

  /* ======================================================================
   * DEMO BACKEND: same endpoints and response shapes as the real API.
   * State lives in localStorage so it survives page changes.
   * ====================================================================== */
  var Mock = (function () {
    var KEY = 'kolekt_mock_db';
    var db;
    function blank() { return { seq: 1, session: null, users: [], groups: [], memberships: [], transactions: [], notifications: [], messages: [] }; }
    function load() { try { db = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch (e) { db = blank(); } }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
    function id(p) { return (p || 'id') + '_' + (db.seq++) + Math.random().toString(36).slice(2, 6); }
    function err(code, message, fields) { var e = { code: code, message: message }; if (fields) e.fields = fields; return e; }
    function now() { return new Date().toISOString(); }
    function today() { return new Date().toISOString().slice(0, 10); }
    function pub(u) { return { id: u.id, name: u.name, email: u.email, phone: u.phone, preferredCurrency: u.preferredCurrency, createdAt: u.createdAt, updatedAt: u.updatedAt }; }
    function me() { var u = db.users.find(function (x) { return x.id === db.session; }); if (!u) throw err('UNAUTHORIZED', 'Please log in to continue.'); return u; }
    function userById(i) { return db.users.find(function (u) { return u.id === i; }); }
    function approved(gid) { return db.memberships.filter(function (m) { return m.groupId === gid && m.status === 'approved'; }); }
    function groupOf(i) { var g = db.groups.find(function (x) { return x.id === i; }); if (!g) throw err('NOT_FOUND', 'Group not found.'); return g; }
    function mship(gid, uid) { return db.memberships.find(function (m) { return m.groupId === gid && m.userId === uid; }); }
    function shape(g, uid) {
      var ms = approved(g.id), m = mship(g.id, uid);
      var o = Object.assign({}, g);
      delete o.ownerId;
      o.memberCount = ms.length;
      o.collectedAmount = ms.reduce(function (a, x) { return a + x.amountPaid; }, 0);
      o.role = m ? m.role : null; o.membershipStatus = m ? m.status : null;
      return o;
    }
    function needMember(g, u) { var m = mship(g.id, u.id); if (!m || m.status !== 'approved') throw err('FORBIDDEN', 'You are not a member of this group.'); return m; }
    function needOwner(g, u) { if (g.ownerId !== u.id) throw err('FORBIDDEN', 'Only the group owner can do this.'); }
    function notify(uid, type, title, body, gid) { db.notifications.unshift({ id: id('n'), userId: uid, type: type, title: title, body: body, groupId: gid || null, read: false, readAt: null, createdAt: now() }); }
    function txShape(t) { var g = db.groups.find(function (x) { return x.id === t.groupId; }); return { id: t.id, reference: t.reference, groupId: t.groupId, groupName: g ? g.name : 'Group', amount: t.amount, currency: t.currency, method: t.method, status: t.status, paidAt: t.paidAt, createdAt: t.createdAt }; }
    function page(arr, q) { var p = Math.max(1, +q.get('page') || 1), l = Math.min(50, +q.get('limit') || 20); return { items: arr.slice((p - 1) * l, p * l), pagination: { page: p, limit: l, total: arr.length } }; }
    function resolvePending() { // pending payments succeed 4s after creation (shows the polling flow)
      db.transactions.forEach(function (t) {
        if (t.status === 'pending' && t.willResolve && Date.now() - new Date(t.createdAt).getTime() > 4000) {
          t.status = 'success'; t.paidAt = now();
          var m = mship(t.groupId, t.userId); if (m) m.amountPaid += t.amount;
          notify(t.userId, 'payment_success', 'Payment successful', 'Your contribution of ' + formatMoney(t.amount, t.currency) + ' was received.', t.groupId);
        }
      });
    }

    var CATS = Object.keys(LABELS.category), CURS = ['NGN', 'USD', 'GHS', 'KES'], FREQ = ['one_time', 'weekly', 'monthly'], METH = ['card', 'bank_transfer', 'ussd', 'mobile_money'];
    var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

    function route(method, url, o) {
      var u = new URL('http://x' + url), p = u.pathname, q = u.searchParams, b = o.body || {}, m;
      if (o.form) { b = {}; o.form.forEach(function (v, k) { b[k] = v; }); }

      /* ---- auth ---- */
      if (method === 'POST' && p === '/auth/signup') {
        var f = {};
        if (!b.name || b.name.trim().length < 2) f.name = 'Enter your full name.';
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email || '')) f.email = 'Enter a valid email address.';
        if (!isValidPhone(b.phone)) f.phone = 'Use international format, like +2348031234567.';
        if (!b.password || b.password.length < 8) f.password = 'Password must be at least 8 characters.';
        else if (b.password !== b.confirmPassword) f.confirmPassword = 'Passwords do not match.';
        if (b.acceptedTerms !== true) f.acceptedTerms = 'You must accept the terms.';
        if (Object.keys(f).length) throw err('VALIDATION_ERROR', 'Please fix the highlighted fields.', f);
        var c = {};
        if (db.users.some(function (x) { return x.email.toLowerCase() === b.email.toLowerCase(); })) c.email = 'An account with this email already exists.';
        if (db.users.some(function (x) { return x.phone === normalizePhone(b.phone); })) c.phone = 'An account with this phone number already exists.';
        if (Object.keys(c).length) throw err('CONFLICT', 'Account already exists.', c);
        var nu = { id: id('u'), name: b.name.trim(), email: b.email.trim(), phone: normalizePhone(b.phone), password: b.password, preferredCurrency: 'NGN', createdAt: now(), updatedAt: now() };
        db.users.push(nu); db.session = nu.id; return { user: pub(nu) };
      }
      if (method === 'POST' && p === '/auth/login') {
        var ident = String(b.identifier || '').trim().toLowerCase();
        var lu = db.users.find(function (x) { return (x.email.toLowerCase() === ident || x.phone === normalizePhone(ident)) && x.password === b.password; });
        if (!lu) throw err('INVALID_CREDENTIALS', 'Incorrect email, phone or password.');
        db.session = lu.id; return { user: pub(lu) };
      }
      if (method === 'POST' && p === '/auth/logout') { db.session = null; return {}; }
      if (method === 'GET' && p === '/auth/me') return { user: pub(me()) };

      var U = me();

      /* ---- profile ---- */
      if (method === 'GET' && p === '/users/me') return { user: pub(U) };
      if (method === 'PATCH' && p === '/users/me') {
        var pf = {};
        if (b.name !== undefined && String(b.name).trim().length < 2) pf.name = 'Enter your full name.';
        if (b.email !== undefined && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)) pf.email = 'Enter a valid email address.';
        if (b.phone !== undefined && !isValidPhone(b.phone)) pf.phone = 'Use international format, like +2348031234567.';
        if (b.preferredCurrency !== undefined && CURS.indexOf(b.preferredCurrency) < 0) pf.preferredCurrency = 'Choose NGN, USD, GHS or KES.';
        if (Object.keys(pf).length) throw err('VALIDATION_ERROR', 'Please fix the highlighted fields.', pf);
        ['name', 'email', 'preferredCurrency'].forEach(function (k) { if (b[k] !== undefined) U[k] = String(b[k]).trim(); });
        if (b.phone !== undefined) U.phone = normalizePhone(b.phone);
        U.updatedAt = now(); return { user: pub(U) };
      }
      if (method === 'PATCH' && p === '/users/me/password') {
        var pw = {};
        if (b.currentPassword !== U.password) pw.currentPassword = 'Current password is incorrect.';
        if (!b.newPassword || b.newPassword.length < 8) pw.newPassword = 'Password must be at least 8 characters.';
        else if (b.newPassword !== b.confirmPassword) pw.confirmPassword = 'Passwords do not match.';
        if (Object.keys(pw).length) throw err('VALIDATION_ERROR', 'Please fix the highlighted fields.', pw);
        U.password = b.newPassword; return {};
      }

      /* ---- dashboard ---- */
      if (method === 'GET' && p === '/dashboard') {
        resolvePending();
        var mine = db.memberships.filter(function (x) { return x.userId === U.id && x.status === 'approved'; });
        var owned = db.groups.filter(function (g) { return g.ownerId === U.id; });
        var pend = 0; owned.forEach(function (g) { pend += db.memberships.filter(function (x) { return x.groupId === g.id && x.status === 'pending'; }).length; });
        var contrib = {}; db.transactions.filter(function (t) { return t.userId === U.id && t.status === 'success'; }).forEach(function (t) { contrib[t.currency] = (contrib[t.currency] || 0) + t.amount; });
        var gl = mine.map(function (x) { return groupOf(x.groupId); }).sort(function (a, b2) { return b2.createdAt.localeCompare(a.createdAt); }).slice(0, 5).map(function (g) { return shape(g, U.id); });
        var tx = db.transactions.filter(function (t) { return t.userId === U.id; }).sort(function (a, b2) { return b2.createdAt.localeCompare(a.createdAt); }).slice(0, 5).map(txShape);
        return { user: { id: U.id, name: U.name }, totals: { activeGroups: mine.length, ownedGroups: owned.length, pendingJoinRequests: pend, unreadNotifications: db.notifications.filter(function (n) { return n.userId === U.id && !n.read; }).length, contributed: Object.keys(contrib).map(function (k) { return { currency: k, amount: contrib[k] }; }) }, groups: gl, recentTransactions: tx };
      }

      /* ---- groups ---- */
      if (method === 'POST' && p === '/groups') {
        var e = {};
        if (!b.name || b.name.trim().length < 2 || b.name.length > 100) e.name = 'Group name must be 2 to 100 characters.';
        if (CATS.indexOf(b.category) < 0) e.category = 'Choose a category.';
        if (CURS.indexOf(b.currency) < 0) e.currency = 'Choose a currency.';
        var target = Number(b.targetAmount); if (!Number.isInteger(target) || target <= 0) e.targetAmount = 'Enter a target amount.';
        if (['equal', 'custom'].indexOf(b.splitMode) < 0) e.splitMode = 'Choose how to split.';
        var pm = b.plannedMembers === '' || b.plannedMembers == null ? null : Number(b.plannedMembers);
        if (b.splitMode === 'equal' && (!Number.isInteger(pm) || pm < 2)) e.plannedMembers = 'Enter 2 or more members.';
        if (!b.deadline || !DATE_RE.test(b.deadline)) e.deadline = 'Choose a deadline.';
        else if (b.startDate && b.deadline < b.startDate) e.deadline = 'Deadline cannot be before the start date.';
        if (FREQ.indexOf(b.frequency) < 0) e.frequency = 'Choose a frequency.';
        if (Object.keys(e).length) throw err('VALIDATION_ERROR', 'Please fix the highlighted fields.', e);
        var tf = function (v) { return v === undefined || v === '' ? true : (v === true || v === 'true'); };
        var g = { id: id('g'), ownerId: U.id, code: 'KLK-' + Math.random().toString(36).slice(2, 8).toUpperCase(), name: b.name.trim(), description: b.description || '', category: b.category, currency: b.currency, targetAmount: target, collectedAmount: 0, splitMode: b.splitMode, perMemberAmount: b.splitMode === 'equal' ? Math.floor(target / pm) : null, memberCount: 1, plannedMembers: pm, frequency: b.frequency, startDate: b.startDate || null, deadline: b.deadline, isPublic: tf(b.isPublic), chatEnabled: tf(b.chatEnabled), remindersEnabled: tf(b.remindersEnabled), imageUrl: null, createdAt: now() };
        db.groups.push(g);
        db.memberships.push({ id: id('m'), groupId: g.id, userId: U.id, role: 'owner', status: 'approved', amountDue: g.perMemberAmount || 0, amountPaid: 0, joinedAt: now(), createdAt: now() });
        return { group: shape(g, U.id) };
      }
      if (method === 'GET' && p === '/groups') {
        var role = q.get('role'), st = q.get('status') || 'approved';
        var list = db.memberships.filter(function (x) { return x.userId === U.id && x.status === st && (!role || x.role === role); }).map(function (x) { return groupOf(x.groupId); }).sort(function (a, b2) { return b2.createdAt.localeCompare(a.createdAt); });
        var pg = page(list, q); return { groups: pg.items.map(function (g) { return shape(g, U.id); }), pagination: pg.pagination };
      }
      if (method === 'POST' && p === '/groups/join') {
        var code = String(b.code || '').replace(/\s/g, '').toUpperCase();
        if (!code) throw err('VALIDATION_ERROR', 'Enter a group code.', { code: 'Enter a group code.' });
        var jg = db.groups.find(function (x) { return x.code === code; });
        if (!jg) throw err('NOT_FOUND', 'No group found with that code.');
        var ex = mship(jg.id, U.id);
        if (ex && ex.status === 'rejected') throw err('FORBIDDEN', 'The owner declined your earlier request.');
        if (ex) throw err('CONFLICT', ex.status === 'approved' ? 'You are already a member of this group.' : 'You have already requested to join this group.');
        var nm = { id: id('m'), groupId: jg.id, userId: U.id, role: 'member', status: 'pending', amountDue: 0, amountPaid: 0, joinedAt: null, createdAt: now() };
        db.memberships.push(nm);
        notify(jg.ownerId, 'join_request', 'New join request', U.name + ' wants to join ' + jg.name + '.', jg.id);
        return { group: { id: jg.id, name: jg.name, description: jg.description, category: jg.category, currency: jg.currency, imageUrl: jg.imageUrl, memberCount: approved(jg.id).length, deadline: jg.deadline }, membership: nm };
      }
      if ((m = p.match(/^\/groups\/([^/]+)$/))) {
        var g1 = groupOf(m[1]);
        if (method === 'GET') { needMember(g1, U); return { group: shape(g1, U.id) }; }
        if (method === 'PATCH') {
          needOwner(g1, U);
          ['currency', 'targetAmount', 'splitMode', 'plannedMembers'].forEach(function (k) { if (k in b) throw err('VALIDATION_ERROR', k + ' cannot be changed.', (function () { var r = {}; r[k] = 'This cannot be changed after creation.'; return r; })()); });
          ['name', 'description', 'category', 'frequency', 'startDate', 'deadline', 'isPublic', 'chatEnabled', 'remindersEnabled'].forEach(function (k) { if (k in b) g1[k] = b[k]; });
          return { group: shape(g1, U.id) };
        }
      }
      if ((m = p.match(/^\/groups\/([^/]+)\/join-requests$/)) && method === 'GET') {
        var g2 = groupOf(m[1]); needOwner(g2, U);
        return { requests: db.memberships.filter(function (x) { return x.groupId === g2.id && x.status === 'pending'; }).map(function (x) { var uu = userById(x.userId); return { id: x.id, user: { id: uu.id, name: uu.name, email: uu.email }, requestedAt: x.createdAt }; }) };
      }
      if ((m = p.match(/^\/groups\/([^/]+)\/members\/me$/)) && method === 'DELETE') {
        var g3 = groupOf(m[1]); if (g3.ownerId === U.id) throw err('CONFLICT', 'The owner cannot leave the group.');
        var lm = mship(g3.id, U.id); if (!lm) throw err('NOT_FOUND', 'You are not in this group.');
        db.memberships.splice(db.memberships.indexOf(lm), 1); return {};
      }
      if ((m = p.match(/^\/groups\/([^/]+)\/members\/([^/]+)$/)) && method === 'PATCH') {
        var g4 = groupOf(m[1]); needOwner(g4, U);
        var tm = db.memberships.find(function (x) { return x.id === m[2] && x.groupId === g4.id; });
        if (!tm) throw err('NOT_FOUND', 'Request not found.');
        if (['approved', 'rejected'].indexOf(b.status) < 0) throw err('VALIDATION_ERROR', 'Invalid status.', { status: 'Use approved or rejected.' });
        if (tm.status === 'approved') throw err('CONFLICT', 'Approved members cannot be rejected later.');
        if (b.status === 'approved') {
          if (g4.splitMode === 'equal' && g4.plannedMembers && approved(g4.id).length >= g4.plannedMembers) throw err('GROUP_FULL', 'This group already has all its planned members.');
          tm.status = 'approved'; tm.joinedAt = now(); tm.amountDue = g4.splitMode === 'equal' ? g4.perMemberAmount : 0;
          notify(tm.userId, 'join_approved', 'Request approved', 'You are now a member of ' + g4.name + '.', g4.id);
        } else { tm.status = 'rejected'; notify(tm.userId, 'join_rejected', 'Request declined', 'The owner declined your request to join ' + g4.name + '.', g4.id); }
        return { membership: tm };
      }
      if ((m = p.match(/^\/groups\/([^/]+)\/members$/)) && method === 'GET') {
        var g5 = groupOf(m[1]); needMember(g5, U);
        return { members: approved(g5.id).map(function (x) { var uu = userById(x.userId); return { id: x.id, user: { id: uu.id, name: uu.name }, role: x.role, amountDue: x.amountDue, amountPaid: x.amountPaid, joinedAt: x.joinedAt }; }) };
      }
      if ((m = p.match(/^\/groups\/([^/]+)\/split$/)) && method === 'PUT') {
        var g6 = groupOf(m[1]); needOwner(g6, U);
        if (g6.splitMode !== 'custom') throw err('CONFLICT', 'This group uses an equal split.');
        var ma = b.memberAmounts || [], ms6 = approved(g6.id);
        var sum = ma.reduce(function (a, x) { return a + Number(x.amount || 0); }, 0);
        if (ma.length !== ms6.length || ms6.some(function (x) { return !ma.some(function (y) { return y.userId === x.userId; }); })) throw err('VALIDATION_ERROR', 'List every approved member.', { memberAmounts: 'List every approved member.' });
        if (sum !== g6.targetAmount) throw err('VALIDATION_ERROR', 'Amounts must add up exactly to the target.', { memberAmounts: 'Amounts must add up exactly to ' + formatMoney(g6.targetAmount, g6.currency) + '.' });
        ma.forEach(function (x) { var mm = mship(g6.id, x.userId); if (mm) mm.amountDue = Number(x.amount); });
        g6.splitSet = true;
        return { members: ms6 };
      }
      if ((m = p.match(/^\/groups\/([^/]+)\/payments$/)) && method === 'POST') {
        var g7 = groupOf(m[1]), pmm = needMember(g7, U);
        if (METH.indexOf(b.method) < 0) throw err('VALIDATION_ERROR', 'Choose a payment method.', { method: 'Choose a payment method.' });
        if (g7.splitMode === 'custom' && !g7.splitSet) throw err('CONFLICT', 'The owner has not set the split yet.');
        var owe = pmm.amountDue - pmm.amountPaid, amt = Number(b.amount);
        if (!Number.isInteger(amt) || amt <= 0) throw err('VALIDATION_ERROR', 'Enter an amount.', { amount: 'Enter an amount.' });
        if (amt > owe) throw err('VALIDATION_ERROR', 'Amount is more than you owe.', { amount: 'The most you can pay is ' + formatMoney(owe, g7.currency) + '.' });
        var ref = 'KLK-TX-' + Math.random().toString(36).slice(2, 10).toUpperCase();
        var tx7 = { id: id('t'), reference: ref, userId: U.id, groupId: g7.id, amount: amt, currency: g7.currency, method: b.method, status: 'pending', paidAt: null, createdAt: now(), willResolve: false };
        db.transactions.push(tx7);
        return { transaction: txShape(tx7), reference: ref, checkoutUrl: BASE + 'shared/mock-paystack.html?reference=' + ref + '&amount=' + encodeURIComponent(formatMoney(amt, g7.currency)) + '&group=' + encodeURIComponent(g7.name) + '&back=' + encodeURIComponent(BASE + 'payment/PaymentCheckout.html') };
      }
      if ((m = p.match(/^\/payments\/([^/]+)$/)) && method === 'GET') {
        resolvePending();
        var t8 = db.transactions.find(function (t) { return t.reference === m[1] && t.userId === U.id; });
        if (!t8) throw err('NOT_FOUND', 'Payment not found.'); return { transaction: txShape(t8) };
      }
      if (method === 'GET' && p === '/transactions') {
        resolvePending();
        var term = (q.get('q') || '').toLowerCase(), ts = q.get('status'), gf = q.get('groupId');
        var tl = db.transactions.filter(function (t) { return t.userId === U.id && (!ts || t.status === ts) && (!gf || t.groupId === gf); }).map(txShape).filter(function (t) { return !term || t.groupName.toLowerCase().indexOf(term) >= 0 || t.reference.toLowerCase().indexOf(term) >= 0; }).sort(function (a, b2) { return b2.createdAt.localeCompare(a.createdAt); });
        var pg2 = page(tl, q); return { transactions: pg2.items, pagination: pg2.pagination };
      }

      /* ---- notifications ---- */
      if (method === 'GET' && p === '/notifications') {
        resolvePending();
        var all = db.notifications.filter(function (n) { return n.userId === U.id; });
        var un = all.filter(function (n) { return !n.read; }).length, fl = q.get('unread') === 'true' ? all.filter(function (n) { return !n.read; }) : q.get('unread') === 'false' ? all.filter(function (n) { return n.read; }) : all;
        var pg3 = page(fl, q); return { notifications: pg3.items.map(function (n) { var c2 = Object.assign({}, n); delete c2.userId; return c2; }), unreadCount: un, pagination: pg3.pagination };
      }
      if (method === 'POST' && p === '/notifications/read-all') { var k = 0; db.notifications.forEach(function (n) { if (n.userId === U.id && !n.read) { n.read = true; n.readAt = now(); k++; } }); return { updated: k }; }
      if ((m = p.match(/^\/notifications\/([^/]+)\/read$/)) && method === 'PATCH') { var nn = db.notifications.find(function (n) { return n.id === m[1] && n.userId === U.id; }); if (!nn) throw err('NOT_FOUND', 'Notification not found.'); nn.read = true; nn.readAt = now(); var c3 = Object.assign({}, nn); delete c3.userId; return { notification: c3 }; }

      /* ---- chat ---- */
      if ((m = p.match(/^\/groups\/([^/]+)\/messages$/))) {
        var g9 = groupOf(m[1]); needMember(g9, U); if (!g9.chatEnabled) throw err('CHAT_DISABLED', 'Chat is turned off for this group.');
        if (method === 'GET') {
          var lim = Math.min(50, +q.get('limit') || 30), before = q.get('before'), all9 = db.messages.filter(function (x) { return x.groupId === g9.id; });
          if (before) { var bi = all9.findIndex(function (x) { return x.id === before; }); if (bi >= 0) all9 = all9.slice(0, bi); }
          var slice = all9.slice(-lim); return { messages: slice, nextBefore: all9.length > lim ? slice[0].id : null };
        }
        if (method === 'POST') return { message: addMessage(g9, U, b.text) };
      }
      throw err('NOT_FOUND', 'Not found.');
    }

    function addMessage(g, u, text) {
      text = String(text || '').trim();
      if (!text) throw err('VALIDATION_ERROR', 'Message cannot be empty.');
      if (text.length > 2000) throw err('VALIDATION_ERROR', 'Message is too long.');
      var msg = { id: id('msg'), groupId: g.id, user: { id: u.id, name: u.name }, text: text, createdAt: now() };
      db.messages.push(msg); save(); return msg;
    }

    function socket(user) {
      var handlers = {}, rooms = {};
      var s = {
        connected: true,
        on: function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); return s; },
        off: function (ev) { delete handlers[ev]; return s; },
        disconnect: function () {},
        emit: function (ev, payload, ack) {
          ack = ack || function () {};
          setTimeout(function () {
            try {
              load();
              if (ev === 'group:join') { var g = groupOf(payload.groupId); needMember(g, user); if (!g.chatEnabled) throw err('CHAT_DISABLED', 'Chat is turned off for this group.'); rooms[payload.groupId] = 1; ack({ ok: true }); }
              else if (ev === 'group:leave') { delete rooms[payload.groupId]; }
              else if (ev === 'message:send') {
                var g2 = groupOf(payload.groupId); needMember(g2, user);
                var msg = addMessage(g2, user, payload.text); ack({ ok: true, message: msg });
                (handlers['message:new'] || []).forEach(function (fn) { fn({ message: msg }); });
                var others = approved(g2.id).filter(function (x) { return x.userId !== user.id; });
                if (others.length) { setTimeout(function () { load(); var o = userById(others[Math.floor(Math.random() * others.length)].userId); var rs = ['Noted, thanks!', 'Just sent mine 👍', 'Who is still pending?', 'Great, let us hit the target.', 'I will pay before the weekend.']; var rm = addMessage(g2, o, rs[Math.floor(Math.random() * rs.length)]); (handlers['message:new'] || []).forEach(function (fn) { fn({ message: rm }); }); }, 2500); }
              }
            } catch (e) { ack({ ok: false, error: e.code ? e : err('INTERNAL_ERROR', 'Something went wrong.') }); }
          }, 120);
          return s;
        },
      };
      return s;
    }

    function seedSample() { // optional: only runs when the presenter clicks "Load sample data"
      load();
      var u = db.users.find(function (x) { return x.id === db.session; });
      if (!u) { u = { id: id('u'), name: 'Adaeze Okafor', email: 'adaeze@kolekt.app', phone: '+2348031234567', password: 'password123', preferredCurrency: 'NGN', createdAt: now(), updatedAt: now() }; db.users.push(u); db.session = u.id; }
      function mkUser(n, e, ph) { var x = db.users.find(function (y) { return y.email === e; }); if (!x) { x = { id: id('u'), name: n, email: e, phone: ph, password: 'password123', preferredCurrency: 'NGN', createdAt: now(), updatedAt: now() }; db.users.push(x); } return x; }
      var tunde = mkUser('Tunde Bakare', 'tunde@example.com', '+2348020000001'), chioma = mkUser('Chioma Eze', 'chioma@example.com', '+2348020000002'), emeka = mkUser('Emeka Obi', 'emeka@example.com', '+2348020000003'), ngozi = mkUser('Ngozi Daniel', 'ngozi@example.com', '+2348020000004');
      function mkGroup(owner, name, desc, cat, target, planned, freq, deadline, members) {
        var g = { id: id('g'), ownerId: owner.id, code: 'KLK-' + Math.random().toString(36).slice(2, 8).toUpperCase(), name: name, description: desc, category: cat, currency: 'NGN', targetAmount: target, collectedAmount: 0, splitMode: 'equal', perMemberAmount: Math.floor(target / planned), memberCount: 1, plannedMembers: planned, frequency: freq, startDate: today(), deadline: deadline, isPublic: true, chatEnabled: true, remindersEnabled: true, imageUrl: null, createdAt: now() };
        db.groups.push(g);
        [owner].concat(members).forEach(function (x, i) { db.memberships.push({ id: id('m'), groupId: g.id, userId: x.id, role: i === 0 ? 'owner' : 'member', status: 'approved', amountDue: g.perMemberAmount, amountPaid: 0, joinedAt: now(), createdAt: now() }); });
        return g;
      }
      var g1 = mkGroup(u, 'Lagos Tech Summit Trip', 'Flights, hotel and tickets for the team heading to the summit.', 'trips_events', 40000000, 8, 'monthly', '2027-03-01', [tunde, chioma, emeka]);
      var g2 = mkGroup(tunde, 'Ajegunle Alumni Dues', 'Annual dues for the alumni association reunion.', 'clubs_associations', 12000000, 12, 'one_time', '2027-02-14', [u, ngozi]);
      mship(g1.id, tunde.id).amountPaid = 5000000; mship(g1.id, chioma.id).amountPaid = 5000000; mship(g1.id, u.id).amountPaid = 2000000;
      db.memberships.push({ id: id('m'), groupId: g1.id, userId: ngozi.id, role: 'member', status: 'pending', amountDue: 0, amountPaid: 0, joinedAt: null, createdAt: now() });
      db.transactions.push({ id: id('t'), reference: 'KLK-TX-DEMO0001', userId: u.id, groupId: g1.id, amount: 2000000, currency: 'NGN', method: 'card', status: 'success', paidAt: now(), createdAt: now() });
      notify(u.id, 'join_request', 'New join request', 'Ngozi Daniel wants to join Lagos Tech Summit Trip.', g1.id);
      notify(u.id, 'payment_success', 'Payment successful', 'Your contribution of ' + formatMoney(2000000, 'NGN') + ' was received.', g1.id);
      [[tunde, 'Morning all! Who has paid for the trip?'], [chioma, 'I just sent mine.'], [u, 'Great, we are at 25% already.']].forEach(function (r) { db.messages.push({ id: id('msg'), groupId: g1.id, user: { id: r[0].id, name: r[0].name }, text: r[1], createdAt: now() }); });
      save();
    }

    return {
      call: function (method, path, o) {
        return new Promise(function (ok, bad) {
          setTimeout(function () { load(); try { var r = route(method, path, o || {}); save(); ok(JSON.parse(JSON.stringify(r))); } catch (e) { bad(e.code ? e : err('INTERNAL_ERROR', 'Something went wrong.')); } }, 220);
        });
      },
      socket: function (u) { load(); return socket(u); },
      seedSample: seedSample,
      reset: function () { db = blank(); save(); },
    };
  })();

  window.Kolekt = { api: api, requireAuth: requireAuth, logout: logout, toMinor: toMinor, formatMoney: formatMoney, esc: esc, initials: initials, fmtDate: fmtDate, timeAgo: timeAgo, LABELS: LABELS, isValidPhone: isValidPhone, normalizePhone: normalizePhone, toast: toast, showFieldErrors: showFieldErrors, clearFieldErrors: clearFieldErrors, setBusy: setBusy, refreshBadge: refreshBadge, connectSocket: connectSocket, isDemo: demoOn, rel: rel, user: function () { return ME; } };
})();
