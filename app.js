/* Renewly: everything that expires, with reminders early enough to act. Data stays on the device. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const A = window.AndroidBridge || null;
  const K = Object.fromEntries(window.CATALOG.map(k => [k.id, k]));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let toastT;
  const toast = m => { $('toast').textContent = m; $('toast').classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.add('hidden'), 2600); };

  let items = [];
  try { items = JSON.parse(localStorage.getItem('renewly-items')) || []; } catch {}
  const persist = () => { localStorage.setItem('renewly-items', JSON.stringify(items)); syncAlarms(); };

  /* ---------- dates ---------- */
  const DAY = 864e5;
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const parse = s => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const daysLeft = it => it.date ? Math.round((parse(it.date) - today()) / DAY) : null;
  const addMonths = (d, m) => { const x = new Date(d); x.setMonth(x.getMonth() + m); return x; };
  const fmtDate = s => parse(s).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
  function inWords(n) {
    if (n === null) return 'No date yet';
    if (n < -1) return `Expired ${-n} days ago`;
    if (n === -1) return 'Expired yesterday';
    if (n === 0) return 'Expires today';
    if (n === 1) return 'Expires tomorrow';
    if (n < 45) return `${n} days left`;
    if (n < 365) return `${Math.round(n / 30.4)} months left`;
    const y = n / 365; return `${y < 1.95 ? 'About a year' : Math.round(y) + ' years'} left`;
  }
  const status = it => {
    const n = daysLeft(it); if (n === null) return 'nodate';
    if (n < 0) return 'expired';
    if (n <= (it.lead || 7)) return 'act';
    if (n <= Math.max(60, (it.lead || 7) * 2)) return 'soon';
    return 'fine';
  };
  const kind = it => K[it.kind] || K.other;

  /* ---------- navigation ---------- */
  const SCREENS = ['home', 'pick', 'edit', 'detail', 'menu'];
  let stack = ['home'];
  function go(id, push = true) {
    SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== id));
    $('fab').classList.toggle('hidden', id !== 'home' || !items.length);
    if (push && stack[stack.length - 1] !== id) { stack.push(id); if (!A) history.pushState({}, ''); }
    scrollTo(0, 0);
  }
  function back() {
    if (stack.length <= 1) return false;
    stack.pop(); const to = stack[stack.length - 1];
    if (to === 'home') renderHome(); if (to === 'detail' && current) renderDetail(current);
    go(to, false); return true;
  }
  window.onAndroidBack = back;
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => (!A && stack.length > 1) ? history.back() : back()));
  addEventListener('popstate', back);
  const home = () => { stack = ['home']; renderHome(); go('home', false); };

  /* ---------- home ---------- */
  const BUCKETS = [
    ['expired', 'Expired', 'Sort these out first'], ['act', 'Act now', 'Inside the time it takes to renew'],
    ['soon', 'Coming up', 'Next couple of months'], ['fine', 'All good', 'Nothing to do yet'], ['nodate', 'Needs a date', 'Add the expiry date to get reminders']];
  function renderHome() {
    const has = items.length > 0;
    $('intro').classList.toggle('hidden', has);
    $('buckets').classList.toggle('hidden', !has);
    $('fab').classList.toggle('hidden', !has);
    const sorted = items.slice().sort((a, b) => (daysLeft(a) ?? 1e9) - (daysLeft(b) ?? 1e9));
    const next = sorted.find(i => daysLeft(i) !== null);
    const urgent = items.filter(i => ['expired', 'act'].includes(status(i))).length;
    if (!has) {
      $('hero').innerHTML = `<div class="hero-in empty"><p class="eyebrow">Hi there</p><h1>Never get caught<br>with something <em>expired</em>.</h1>
        <p class="sub">Renewly reminds you early enough to actually renew: six months for a passport, three weeks for insurance, two days for a free trial. And it tells you what to bring.</p></div>`;
      renderQuick();
    } else if (next) {
      const n = daysLeft(next), k = kind(next), st = status(next);
      const span = Math.max(30, (next.lead || 7) * 3), pct = Math.max(0.04, Math.min(1, n < 0 ? 1 : 1 - n / span));
      $('hero').innerHTML = `<button class="hero-in ${st}" data-id="${next.id}">
        <svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="track"/><circle cx="60" cy="60" r="52" class="bar" style="stroke-dasharray:${(pct * 326.7).toFixed(1)} 400"/></svg>
        <span class="ring-in"><b>${n < 0 ? '!' : n > 999 ? '999+' : n}</b><small>${n < 0 ? 'expired' : n === 1 ? 'day' : 'days'}</small></span>
        <span class="hero-txt"><span class="eyebrow">${urgent ? `${urgent} need${urgent === 1 ? 's' : ''} attention` : 'Next up'}</span>
        <strong>${k.e} ${esc(next.title)}</strong><span class="sub">${n < 0 ? 'Expired on' : 'Expires'} ${fmtDate(next.date)}</span></span></button>`;
    } else {
      $('hero').innerHTML = `<div class="hero-in nodate"><p class="eyebrow">Almost there</p><h1>Add the dates</h1><p class="sub">Tap each item below and set when it expires.</p></div>`;
    }
    $('buckets').innerHTML = BUCKETS.map(([b, name, hint]) => {
      const list = sorted.filter(i => status(i) === b); if (!list.length) return '';
      return `<section class="bucket ${b}"><h2>${name} <span>${list.length}</span></h2><p class="hint">${hint}</p>
        <ul>${list.map(card).join('')}</ul></section>`;
    }).join('');
  }
  function card(it) {
    const n = daysLeft(it), k = kind(it), st = status(it);
    return `<li><button class="card ${st}" data-id="${it.id}"><span class="em">${k.e}</span>
      <span class="mid"><b>${esc(it.title)}</b><small>${it.date ? fmtDate(it.date) : 'Tap to add the date'}</small></span>
      <span class="left">${inWords(n)}</span></button></li>`;
  }
  document.addEventListener('click', e => { const c = e.target.closest('[data-id]'); if (c && !c.closest('#kinds')) openDetail(c.dataset.id); });

  /* quick start */
  const picked = new Set();
  function renderQuick() {
    $('quick').innerHTML = window.QUICK.map(id => `<button class="qk${picked.has(id) ? ' on' : ''}" data-q="${id}"><span>${K[id].e}</span>${esc(K[id].n)}</button>`).join('');
    $('quickGo').disabled = !picked.size;
    $('quickGo').textContent = picked.size ? `Add ${picked.size} thing${picked.size === 1 ? '' : 's'}` : 'Tap what you have';
  }
  $('quick').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (!b) return; picked.has(b.dataset.q) ? picked.delete(b.dataset.q) : picked.add(b.dataset.q); renderQuick(); });
  $('quickGo').addEventListener('click', () => {
    picked.forEach(id => items.push({ id: uid(), kind: id, title: K[id].n, date: '', lead: K[id].lead, notes: '' }));
    picked.clear(); persist(); renderHome(); toast('Added. Now tap each one to set its date.');
  });
  const uid = () => Math.random().toString(36).slice(2, 10);

  /* ---------- pick a kind ---------- */
  function renderKinds(q = '') {
    q = q.trim().toLowerCase();
    const list = window.CATALOG.filter(k => !q || (k.n + ' ' + k.w + ' ' + k.g).toLowerCase().includes(q));
    const groups = [...new Set(list.map(k => k.g))];
    $('kinds').innerHTML = groups.map(g => `<h3 class="grp">${g}</h3><div class="kgrid">${list.filter(k => k.g === g).map(k =>
      `<button class="kind" data-k="${k.id}"><span>${k.e}</span>${esc(k.n)}</button>`).join('')}</div>`).join('')
      || `<p class="none">Nothing like that yet. <button class="link" data-k="other">Add "${esc(q)}" anyway</button></p>`;
  }
  $('kindSearch').addEventListener('input', e => renderKinds(e.target.value));
  $('kinds').addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    const q = $('kindSearch').value.trim();
    openEdit(null, b.dataset.k, b.dataset.k === 'other' && q ? q[0].toUpperCase() + q.slice(1) : '');
  });
  $('fab').addEventListener('click', () => { $('kindSearch').value = ''; renderKinds(); go('pick'); });

  /* ---------- edit ---------- */
  let editing = null, editKind = null;
  function openEdit(id, kindId, title) {
    editing = id ? items.find(i => i.id === id) : null;
    editKind = editing ? editing.kind : kindId;
    const k = K[editKind] || K.other;
    $('editH').textContent = editing ? 'Edit' : k.n;
    $('editEm').textContent = k.e;
    $('fTitle').value = editing ? editing.title : (title || (k.id === 'other' ? '' : k.n));
    $('fDate').value = editing ? editing.date : '';
    $('fLead').value = String(nearestLead(editing ? editing.lead : k.lead));
    $('fNotes').value = editing ? editing.notes : '';
    $('delBtn').classList.toggle('hidden', !editing);
    $('leadNote').innerHTML = k.why ? `<b>Why ${leadWords(k.lead)} early?</b> ${esc(k.why)}` : '';
    const base = today(), chips = [];
    if (k.months) chips.push([`${k.months >= 12 ? (k.months / 12) + (k.months === 12 ? ' year' : ' years') : k.months + (k.months === 1 ? ' month' : ' months')} from today`, iso(addMonths(base, k.months))]);
    [[1, '1 month'], [3, '3 months'], [12, '1 year']].forEach(([m, t]) => { if (m !== k.months) chips.push([t + ' from today', iso(addMonths(base, m))]); });
    if (k.id === 'trial') chips.unshift(['7 days from today', iso(new Date(+base + 7 * DAY))]);
    $('dateChips').innerHTML = chips.slice(0, 4).map(([t, d]) => `<button class="chip" data-d="${d}">${t}</button>`).join('');
    go('edit');
    if (!editing && k.id === 'other') setTimeout(() => $('fTitle').focus(), 50);
  }
  const LEADS = [1, 3, 7, 14, 30, 60, 90, 180];
  const nearestLead = d => LEADS.reduce((a, b) => Math.abs(b - d) < Math.abs(a - d) ? b : a);
  const leadWords = d => d >= 60 ? Math.round(d / 30) + ' months' : d >= 14 ? Math.round(d / 7) + ' weeks' : d + (d === 1 ? ' day' : ' days');
  $('dateChips').addEventListener('click', e => { const c = e.target.closest('[data-d]'); if (c) $('fDate').value = c.dataset.d; });
  $('saveBtn').addEventListener('click', () => {
    const title = $('fTitle').value.trim() || (K[editKind] || K.other).n;
    const data = { title, date: $('fDate').value, lead: +$('fLead').value, notes: $('fNotes').value.trim() };
    if (editing) Object.assign(editing, data);
    else { editing = { id: uid(), kind: editKind, ...data }; items.push(editing); }
    persist();
    const n = daysLeft(editing);
    toast(n === null ? 'Saved. Add a date to get a reminder.' : n - editing.lead > 0 ? `Saved. You'll be reminded on ${new Date(+parse(editing.date) - editing.lead * DAY).toLocaleDateString([], { day: 'numeric', month: 'short' })}.` : 'Saved. This one needs attention now.');
    current = editing.id; stack = ['home']; renderHome(); go('home', false);
  });
  $('delBtn').addEventListener('click', () => {
    if (!editing || !confirm(`Delete "${editing.title}"?`)) return;
    items = items.filter(i => i !== editing); persist(); toast('Deleted'); home();
  });

  /* ---------- detail ---------- */
  let current = null;
  function openDetail(id) { current = id; renderDetail(id); go('detail'); }
  function renderDetail(id) {
    const it = items.find(i => i.id === id); if (!it) return home();
    const k = kind(it), n = daysLeft(it), st = status(it);
    const remindOn = it.date ? new Date(+parse(it.date) - it.lead * DAY) : null;
    $('dBody').innerHTML = `<div class="d-head ${st}"><span class="d-em">${k.e}</span><h1>${esc(it.title)}</h1>
      <p class="d-left">${inWords(n)}</p>${it.date ? `<p class="d-date">${n < 0 ? 'Expired' : 'Expires'} ${fmtDate(it.date)}</p>` : `<button class="btn primary" id="setDate">Add the expiry date</button>`}</div>
      ${it.date ? `<div class="d-remind">🔔 Reminder ${remindOn < today() ? 'was due' : 'on'} <b>${remindOn.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</b>, ${leadWords(it.lead)} before.
        <button class="link" id="icsOne">Add to my calendar</button></div>` : ''}
      ${k.why ? `<div class="block"><h3>Why this matters</h3><p>${esc(k.why)}</p></div>` : ''}
      ${k.steps.length ? `<div class="block"><h3>How to renew</h3><ol>${k.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>${k.link ? `<a class="btn ghost" href="${k.link.u}" target="_blank" rel="noopener">${esc(k.link.t)} ↗</a>` : ''}</div>` : ''}
      ${k.bring.length ? `<div class="block"><h3>Keep these ready</h3><ul class="checks">${k.bring.map((b, i) => `<li><label><input type="checkbox" data-b="${i}" ${(it.ready || []).includes(i) ? 'checked' : ''}><span>${esc(b)}</span></label></li>`).join('')}</ul></div>` : ''}
      ${it.notes ? `<div class="block"><h3>Notes</h3><p class="notes">${esc(it.notes)}</p></div>` : ''}
      ${it.date ? `<button class="btn primary wide" id="renewed">${k.id === 'trial' ? '✓ Sorted: cancelled or kept' : '✓ I renewed it'}</button>` : ''}
      <button class="btn ghost wide" id="shareIt">Share with family</button>`;
    const sd = $('setDate'); if (sd) sd.onclick = () => openEdit(it.id);
    const io = $('icsOne'); if (io) io.onclick = () => downloadIcs([it], it.title.replace(/\W+/g, '-').toLowerCase());
    const rn = $('renewed'); if (rn) rn.onclick = () => renewed(it);
    $('shareIt').onclick = () => {
      const t = `${k.e} ${it.title}: ${inWords(n).toLowerCase()}${it.date ? ` (${fmtDate(it.date)})` : ''}. Reminder from Renewly.`;
      if (A) A.share(t); else if (navigator.share) navigator.share({ text: t }).catch(() => {}); else { navigator.clipboard.writeText(t); toast('Copied, paste it anywhere'); }
    };
    $('dBody').querySelectorAll('[data-b]').forEach(cb => cb.onchange = () => {
      it.ready = [...$('dBody').querySelectorAll('[data-b]:checked')].map(x => +x.dataset.b); persist();
    });
  }
  $('editBtn').addEventListener('click', () => openEdit(current));
  function renewed(it) {
    const k = kind(it);
    if (k.id === 'trial') { if (confirm('Nice. Remove this trial from your list?')) { items = items.filter(i => i !== it); persist(); toast('Removed'); home(); } return; }
    const guess = k.months ? iso(addMonths(parse(it.date) > today() ? parse(it.date) : today(), k.months)) : '';
    const v = prompt(`Great! When does the new one expire? (YYYY-MM-DD)${k.months ? '\nWe guessed from the usual validity.' : ''}`, guess);
    if (v === null) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.trim()) || isNaN(parse(v.trim()))) { toast('Use a date like 2027-06-30'); return; }
    it.date = v.trim(); it.ready = []; persist(); renderDetail(it.id); toast('Updated. Next reminder is set.');
    try { A ? A.vibrate(40) : navigator.vibrate && navigator.vibrate(40); } catch {}
  }

  /* ---------- reminders ---------- */
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h % 1e8); };
  function syncAlarms() {
    if (!A) return;
    A.cancelAll();
    items.forEach(it => {
      if (!it.date) return;
      const exp = parse(it.date), k = kind(it);
      const at1 = new Date(+exp - it.lead * DAY); at1.setHours(9, 30, 0, 0);
      const at2 = new Date(+exp - DAY); at2.setHours(9, 30, 0, 0);
      A.schedule(hash(it.id + 'a'), +at1, `${k.e} ${it.title}: time to renew`, `${inWordsAt(exp, at1)}. ${k.steps[0] || 'Open Renewly for details.'}`);
      if (it.lead > 1) A.schedule(hash(it.id + 'b'), +at2, `${k.e} ${it.title} expires tomorrow`, 'Last reminder. Open Renewly to mark it renewed.');
    });
  }
  const inWordsAt = (exp, at) => { const d = Math.round((exp - at) / DAY); return d >= 60 ? `Expires in ${Math.round(d / 30)} months` : `Expires in ${d} days`; };

  function downloadIcs(list, name) {
    const dated = list.filter(i => i.date);
    if (!dated.length) { toast('Add a date first'); return; }
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const fold = s => s.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
    const ev = dated.map(it => {
      const k = kind(it), d = parse(it.date), r = new Date(+d - it.lead * DAY);
      const ymd = x => iso(x).replace(/-/g, '');
      return ['BEGIN:VEVENT', `UID:${it.id}-renewly@dev270303.github.io`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(r)}`, `DTEND;VALUE=DATE:${ymd(new Date(+r + DAY))}`,
        `SUMMARY:${fold(`${k.e} Renew: ${it.title} (expires ${fmtDate(it.date)})`)}`,
        `DESCRIPTION:${fold([k.why, ...k.steps.map((s, i) => `${i + 1}. ${s}`), k.bring.length ? 'Bring: ' + k.bring.join(', ') : '', it.notes].filter(Boolean).join('\n'))}`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT9H', `DESCRIPTION:${fold(it.title)}`, 'END:VALARM', 'END:VEVENT'].join('\r\n');
    });
    const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Renewly//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
    if (A) { if (!A.saveFile(`${name}.ics`, 'text/calendar', txt)) toast('Could not save the file on this phone'); return; }
    save(new Blob([txt], { type: 'text/calendar' }), `${name}.ics`);
    toast('Calendar file saved. Open it to add the reminders.');
  }
  function save(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---------- menu ---------- */
  $('openMenu').addEventListener('click', () => { notifyLabel(); go('menu'); });
  $('icsAll').addEventListener('click', () => downloadIcs(items, 'renewly-reminders'));
  $('exportBtn').addEventListener('click', () => {
    const txt = JSON.stringify({ app: 'renewly', v: 1, items }, null, 1);
    if (A) { if (A.saveFile(`renewly-backup-${iso(new Date())}.json`, 'application/json', txt)) toast('Backup saved to Downloads'); else A.share(txt); return; }
    save(new Blob([txt], { type: 'application/json' }), `renewly-backup-${iso(new Date())}.json`); toast('Backup saved');
  });
  $('importFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text()); if (d.app !== 'renewly' || !Array.isArray(d.items)) throw 0;
      const have = new Set(items.map(i => i.id)); let n = 0;
      d.items.forEach(i => { if (!have.has(i.id) && i.kind && typeof i.title === 'string') { items.push(i); n++; } });
      persist(); toast(`Restored ${n} item${n === 1 ? '' : 's'}`); home();
    } catch { toast('That file is not a Renewly backup'); }
    e.target.value = '';
  });
  function notifyLabel() {
    $('notifyState').textContent = A ? (A.canNotify() ? 'On. Reminders arrive at 9:30 AM.' : 'Off. Tap to allow reminders.')
      : 'In a browser, use the calendar file above, or install the Android app for alerts.';
  }
  $('notifyBtn').addEventListener('click', () => { if (A && !A.canNotify()) A.askNotify(); notifyLabel(); });
  window.onNotifyPermission = ok => { notifyLabel(); toast(ok ? 'Reminders are on' : 'Reminders stay off'); };
  $('sampleBtn').addEventListener('click', () => {
    if (items.length && !confirm('Add sample items next to yours?')) return;
    const t = today(), d = n => iso(new Date(+t + n * DAY));
    [['passport', 'My passport', d(150)], ['car-ins', 'Car insurance (Swift)', d(12)], ['puc', 'PUC for the Swift', d(-3)], ['health-ins', 'Family health cover', d(41)],
     ['trial', 'Music app free trial', d(2)], ['warranty', 'Laptop warranty', d(95)], ['dl', 'Driving licence', d(2900)], ['ro', 'Kitchen RO filter', d(20)], ['rent', 'Flat rent agreement', '']]
      .forEach(([k, title, date]) => items.push({ id: uid(), kind: k, title, date, lead: K[k].lead, notes: '' }));
    persist(); home(); toast('Sample added. Delete items any time.');
  });
  $('wipeBtn').addEventListener('click', () => { if (!confirm('Delete everything in Renewly?')) return; items = []; persist(); home(); });

  /* ---------- start ---------- */
  if ('serviceWorker' in navigator && !A && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  renderHome(); syncAlarms();
  if (A && items.length && !A.canNotify()) A.askNotify();
  // refresh the countdowns after midnight or when the app comes back
  document.addEventListener('visibilitychange', () => { if (!document.hidden && stack[stack.length - 1] === 'home') renderHome(); });
})();

/* In a phone browser, offer the Android app. Hidden inside the app itself. */
(() => {
  if (window.AndroidBridge || !/Android/i.test(navigator.userAgent) || sessionStorage.getItem('getapp-x')) return;
  const a = document.createElement('div');
  a.className = 'getapp';
  a.innerHTML = '<a href="renewly.apk" download>📲 Get the Android app <small>for reminders that work even when this page is closed</small></a><button aria-label="Hide">✕</button>';
  a.style.cssText = 'position:fixed;left:12px;right:12px;top:calc(env(safe-area-inset-top) + 8px);z-index:50;display:flex;align-items:center;gap:6px;background:#1f1a14;color:#fff;border-radius:16px;padding:10px 8px 10px 14px;box-shadow:0 10px 30px rgba(0,0,0,.3);font-weight:800;max-width:540px;margin:0 auto';
  a.querySelector('a').style.cssText = 'flex:1;color:inherit;text-decoration:none;line-height:1.2';
  a.querySelector('small').style.cssText = 'display:block;font-weight:500;opacity:.75;font-size:.8rem';
  a.querySelector('button').style.cssText = 'border:0;background:none;color:inherit;width:36px;height:36px;font-size:1rem';
  a.querySelector('button').onclick = () => { sessionStorage.setItem('getapp-x', 1); a.remove(); };
  document.body.appendChild(a);
})();
