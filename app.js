/* ============================================================
   BewertHub – app.js
   ============================================================ */

const SK = 'bewerthub_v4';
const ADMIN_USER = 'Admin64';
const ADMIN_PW   = 'Noah-DB-23!';

let db = { users: [], companies: [], reviews: [], actLog: [], archivedUsers: [] };
let me = null;
let isAdmin = false;
let currentCoId = null;
let pendingStar = 0;
let pendingCStar = {};

/* ══════════════════════════════════════════════
   STORAGE
══════════════════════════════════════════════ */
function loadDB() {
  try {
    const s = localStorage.getItem(SK);
    if (s) db = JSON.parse(s);
  } catch(e) {}
  if (!db.users)         db.users = [];
  if (!db.companies)     db.companies = [];
  if (!db.reviews)       db.reviews = [];
  if (!db.actLog)        db.actLog = [];
  if (!db.archivedUsers) db.archivedUsers = [];
  updateNav();
  renderHome();
}

function saveDB() {
  try { localStorage.setItem(SK, JSON.stringify(db)); } catch(e) {}
}

function logAct(msg) {
  db.actLog.unshift({ msg, time: new Date().toISOString() });
  if (db.actLog.length > 30) db.actLog = db.actLog.slice(0, 30);
}

/* ══════════════════════════════════════════════
   HELPERS
══════════════════════════════════════════════ */
function ini(n) {
  return (n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0].toUpperCase()).join('');
}
function starsHtml(n, sz) {
  let s = '';
  for (let i = 1; i <= 5; i++) s += `<span class="rs${i <= n ? '' : ' off'}" style="font-size:${sz||13}px">★</span>`;
  return s;
}
function fmtDate(iso) {
  return new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: 'short', year: 'numeric' });
}
function fmtTime(iso) {
  return new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function esc(s) {
  return (s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ══════════════════════════════════════════════
   CONSTRUCTION BANNER
══════════════════════════════════════════════ */
function initBanner() {
  const banner = document.getElementById('constructionBanner');
  const nav    = document.getElementById('mainNav');
  if (!banner || !nav) return;

  // Remember if user dismissed it
  if (sessionStorage.getItem('bh_banner_closed')) {
    banner.classList.add('hidden');
    nav.classList.add('no-banner');
    return;
  }

  document.getElementById('closeBanner').addEventListener('click', () => {
    banner.classList.add('hidden');
    nav.classList.add('no-banner');
    sessionStorage.setItem('bh_banner_closed', '1');
  });
}

/* ══════════════════════════════════════════════
   PAGES
══════════════════════════════════════════════ */
function showPage(p) {
  document.querySelectorAll('.page').forEach(x => x.classList.remove('active'));
  document.getElementById('page-' + p).classList.add('active');
  const sub = document.getElementById('adminSubnav');
  if (sub) sub.classList.toggle('hidden', !(p === 'admin' && isAdmin));
  window.scrollTo(0, 0);
}

function goHome() { showPage('home'); renderHome(); }

function gotoAddCo() {
  if (!me && !isAdmin) { showPage('login'); return; }
  showPage('addco');
}

/* ══════════════════════════════════════════════
   NAV
══════════════════════════════════════════════ */
function updateNav() {
  const nr = document.getElementById('navRight');
  if (isAdmin) {
    nr.innerHTML = `
      <div class="nav-user">
        <div class="av av-sm" style="background:var(--purple);color:#fff">A</div>
        <span>Admin</span>
      </div>
      <button class="btn btn-ghost" onclick="showPage('admin');renderAdminDash()">Admin-Bereich</button>
      <button class="btn btn-ghost" style="background:rgba(163,45,45,0.3)" onclick="doLogout()">Abmelden</button>
    `;
  } else if (me) {
    nr.innerHTML = `
      <div class="nav-user">
        <div class="av av-sm">${ini(me.name)}</div>
        <span>${me.name.split(' ')[0]}</span>
      </div>
      <button class="btn btn-ghost" onclick="doLogout()">Abmelden</button>
    `;
  } else {
    nr.innerHTML = `
      <button class="btn btn-ghost" onclick="showPage('login')">Anmelden</button>
      <button class="btn btn-gold" onclick="showPage('register')">Registrieren</button>
    `;
  }
}

/* ══════════════════════════════════════════════
   PASSWORD VALIDATION
══════════════════════════════════════════════ */
function checkPwReqs(pw) {
  return {
    len:     pw.length >= 8,
    upper:   /[A-Z]/.test(pw),
    lower:   /[a-z]/.test(pw),
    num:     /[0-9]/.test(pw),
    special: /[!@#$%^&*()\-_=+\[\]{};':"\\|,.<>/?`~]/.test(pw)
  };
}

function updatePwStrength() {
  const pw = document.getElementById('regPw').value;
  const reqs = checkPwReqs(pw);
  const score = Object.values(reqs).filter(Boolean).length;

  document.getElementById('req-len').classList.toggle('ok', reqs.len);
  document.getElementById('req-upper').classList.toggle('ok', reqs.upper);
  document.getElementById('req-lower').classList.toggle('ok', reqs.lower);
  document.getElementById('req-num').classList.toggle('ok', reqs.num);
  document.getElementById('req-special').classList.toggle('ok', reqs.special);

  const bar = document.getElementById('pwBar');
  const txt = document.getElementById('pwStrText');
  bar.className = 'pw-bar-fill s' + (pw.length === 0 ? 0 : score);

  const labels = ['', 'Sehr schwach', 'Schwach', 'Mittelmäßig', 'Stark', 'Sehr stark'];
  const colors = ['', 'var(--red)', '#E07B00', '#C9A227', '#5A9E2F', 'var(--green)'];
  txt.textContent  = pw.length ? labels[score] : '';
  txt.style.color  = pw.length ? colors[score] : 'var(--text3)';

  checkPwMatch();
}

function checkPwMatch() {
  const pw  = document.getElementById('regPw').value;
  const pw2 = document.getElementById('regPw2').value;
  const msg = document.getElementById('pwMatchMsg');
  if (!pw2) { msg.textContent = ''; return; }
  if (pw === pw2) {
    msg.textContent  = '✓ Passwörter stimmen überein';
    msg.style.color  = 'var(--green)';
  } else {
    msg.textContent  = '✗ Passwörter stimmen nicht überein';
    msg.style.color  = 'var(--red)';
  }
}

function togglePwVisibility(inputId, btnId) {
  const inp = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  if (!inp || !btn) return;
  if (inp.type === 'password') { inp.type = 'text';     btn.textContent = '🙈'; }
  else                         { inp.type = 'password'; btn.textContent = '👁'; }
}

/* ══════════════════════════════════════════════
   EMAIL CONFIRMATION (EmailJS)
══════════════════════════════════════════════ */
function isEmailJSConfigured() {
  return (
    typeof EMAILJS_CONFIG !== 'undefined' &&
    EMAILJS_CONFIG.publicKey  !== 'DEIN_PUBLIC_KEY' &&
    EMAILJS_CONFIG.serviceId  !== 'DEIN_SERVICE_ID' &&
    EMAILJS_CONFIG.templateId !== 'DEIN_TEMPLATE_ID'
  );
}

async function sendConfirmEmail(user, token) {
  if (!isEmailJSConfigured()) {
    console.warn('EmailJS nicht konfiguriert – Bestätigungsmail nicht gesendet.');
    return false;
  }
  try {
    emailjs.init(EMAILJS_CONFIG.publicKey);
    const confirmLink = `${EMAILJS_CONFIG.siteUrl}/index.html?confirm=${token}`;
    await emailjs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateId, {
      to_name:      user.name,
      to_email:     user.email,
      confirm_link: confirmLink
    });
    return true;
  } catch (err) {
    console.error('EmailJS Fehler:', err);
    return false;
  }
}

function showConfirmModal(email, emailSent) {
  document.getElementById('confirmEmailDisplay').textContent = email;
  const note = document.getElementById('confirmNote');
  if (note) {
    note.textContent = emailSent
      ? 'Klicken Sie auf den Link in der E-Mail, um Ihr Konto zu aktivieren. Kein Mail erhalten? Prüfen Sie auch Ihren Spam-Ordner.'
      : 'Hinweis: E-Mail-Versand ist noch nicht konfiguriert. Ihr Konto wurde für Demo-Zwecke direkt aktiviert.';
  }
  document.getElementById('resendBtn').style.display = emailSent ? '' : 'none';
  document.getElementById('confirmModal').classList.remove('hidden');
}

function closeConfirmModal() {
  document.getElementById('confirmModal').classList.add('hidden');
  goHome();
}

async function resendConfirmEmail() {
  const email = document.getElementById('confirmEmailDisplay').textContent;
  const user  = db.users.find(u => u.email === email);
  if (!user) return;
  const sent = await sendConfirmEmail(user, user.confirmToken);
  const t = document.getElementById('resendToast');
  t.textContent = sent ? '✓ Bestätigungsmail erneut gesendet!' : '⚠ Versand fehlgeschlagen – EmailJS prüfen.';
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3500);
}

// Handle ?confirm=TOKEN in URL
function handleEmailConfirmation() {
  const params = new URLSearchParams(window.location.search);
  const token  = params.get('confirm');
  if (!token) return;
  const user = db.users.find(u => u.confirmToken === token);
  if (user) {
    user.emailConfirmed = true;
    logAct(`E-Mail bestätigt: ${user.name} (${user.email})`);
    saveDB();
    // Show a brief success notice
    alert('✓ Ihre E-Mail-Adresse wurde erfolgreich bestätigt!\nSie können sich jetzt anmelden.');
  }
  // Clean up URL
  history.replaceState({}, '', window.location.pathname);
}

/* ══════════════════════════════════════════════
   AUTH
══════════════════════════════════════════════ */
function doLogin() {
  const email = document.getElementById('loginEmail').value.trim().toLowerCase();
  const pw    = document.getElementById('loginPw').value;
  const err   = document.getElementById('loginErr');
  const user  = db.users.find(u => u.email === email && u.pw === pw);
  if (!user) { err.textContent = 'E-Mail oder Passwort falsch.'; err.classList.add('show'); return; }
  if (user.banned) { err.textContent = 'Ihr Konto wurde gesperrt. Bitte wenden Sie sich an den Administrator.'; err.classList.add('show'); return; }
  err.classList.remove('show');
  me = user; isAdmin = false; updateNav(); goHome();
}

function doAdminLogin() {
  const u   = document.getElementById('adminUser').value.trim();
  const p   = document.getElementById('adminPw').value;
  const err = document.getElementById('adminErr');
  if (u === ADMIN_USER && p === ADMIN_PW) {
    err.classList.remove('show');
    me = null; isAdmin = true; updateNav();
    showPage('admin'); renderAdminDash();
  } else { err.classList.add('show'); }
}

async function doRegister() {
  const name  = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim().toLowerCase();
  const pw    = document.getElementById('regPw').value;
  const pw2   = document.getElementById('regPw2').value;
  const agree = document.getElementById('regAgree').checked;
  const err   = document.getElementById('regErr');

  // All fields
  if (!name || !email || !pw) {
    err.textContent = 'Bitte alle Felder ausfüllen.';
    err.classList.add('show'); return;
  }
  // E-Mail format
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    err.textContent = 'Bitte geben Sie eine gültige E-Mail-Adresse ein.';
    err.classList.add('show'); return;
  }
  // Checkbox
  if (!agree) {
    err.textContent = 'Bitte bestätigen Sie, dass Ihnen diese E-Mail-Adresse gehört.';
    err.classList.add('show'); return;
  }
  // Password strength
  const reqs = checkPwReqs(pw);
  if (!reqs.len)     { err.textContent = 'Das Passwort muss mindestens 8 Zeichen lang sein.'; err.classList.add('show'); return; }
  if (!reqs.upper)   { err.textContent = 'Das Passwort muss mindestens einen Großbuchstaben enthalten.'; err.classList.add('show'); return; }
  if (!reqs.lower)   { err.textContent = 'Das Passwort muss mindestens einen Kleinbuchstaben enthalten.'; err.classList.add('show'); return; }
  if (!reqs.num)     { err.textContent = 'Das Passwort muss mindestens eine Zahl enthalten.'; err.classList.add('show'); return; }
  if (!reqs.special) { err.textContent = 'Das Passwort muss mindestens ein Sonderzeichen enthalten (!@#$%^&* …).'; err.classList.add('show'); return; }
  // Password match
  if (pw !== pw2) { err.textContent = 'Die Passwörter stimmen nicht überein.'; err.classList.add('show'); return; }
  // Duplicate email (also check archived)
  if (db.users.find(u => u.email === email) || db.archivedUsers.find(u => u.email === email && !u._canReuse)) {
    err.textContent = 'Diese E-Mail-Adresse ist bereits registriert.';
    err.classList.add('show'); return;
  }
  err.classList.remove('show');

  const confirmToken = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const user = {
    id: Date.now(), name, email, pw,
    joined: new Date().toISOString(),
    banned: false,
    emailConfirmed: false,
    confirmToken
  };
  db.users.push(user);
  logAct(`Neuer Benutzer registriert: ${name} (${email})`);
  saveDB();

  // Try to send real email
  const emailSent = await sendConfirmEmail(user, confirmToken);

  // Auto-confirm for demo if EmailJS not configured
  if (!emailSent) {
    user.emailConfirmed = true;
    saveDB();
  }

  // Log in
  me = user; isAdmin = false; updateNav();

  // Reset form
  document.getElementById('regName').value  = '';
  document.getElementById('regEmail').value = '';
  document.getElementById('regPw').value    = '';
  document.getElementById('regPw2').value   = '';
  document.getElementById('regAgree').checked = false;
  document.getElementById('pwBar').className = 'pw-bar-fill s0';
  document.getElementById('pwStrText').textContent = '';
  document.getElementById('pwMatchMsg').textContent = '';
  document.querySelectorAll('.pw-req').forEach(r => r.classList.remove('ok'));

  showConfirmModal(email, emailSent);
}

function doLogout() { me = null; isAdmin = false; updateNav(); goHome(); }

/* ══════════════════════════════════════════════
   COMPANY
══════════════════════════════════════════════ */
function doAddCo() {
  const name = document.getElementById('coNameInp').value.trim();
  const cat  = document.getElementById('coCatInp').value;
  const desc = document.getElementById('coDescInp').value.trim();
  const web  = document.getElementById('coWebInp').value.trim();
  const err  = document.getElementById('coErr');
  if (!name || !cat) { err.textContent = 'Bitte Firmenname und Branche angeben.'; err.classList.add('show'); return; }
  err.classList.remove('show');
  const co = {
    id: Date.now(), name, cat, desc, web,
    addedBy: me ? me.id : 0,
    addedByName: me ? me.name : 'Admin',
    added: new Date().toISOString()
  };
  db.companies.push(co);
  logAct(`Firma eingetragen: ${name} von ${co.addedByName}`);
  saveDB();
  ['coNameInp','coDescInp','coWebInp'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('coCatInp').value = '';
  goHome();
}

/* ══════════════════════════════════════════════
   HOME
══════════════════════════════════════════════ */
function renderHome() {
  document.getElementById('statF').textContent = db.companies.length;
  document.getElementById('statR').textContent = db.reviews.length;
  document.getElementById('statU').textContent = db.users.length;
  const inp = document.getElementById('searchInp');
  renderCoList(inp ? inp.value : '');
}

function renderCoList(q) {
  const list = document.getElementById('coList');
  let cos = [...db.companies];
  if (q) cos = cos.filter(c =>
    c.name.toLowerCase().includes(q.toLowerCase()) ||
    c.cat.toLowerCase().includes(q.toLowerCase())
  );
  if (!cos.length) {
    list.innerHTML = '<div class="empty">Keine Firmen gefunden. Fügen Sie die erste hinzu!</div>';
    return;
  }
  list.innerHTML = cos.map(co => {
    const revs = db.reviews.filter(r => r.coId === co.id);
    const avg  = revs.length ? revs.reduce((a, r) => a + r.rating, 0) / revs.length : 0;
    return `<div class="co-card" onclick="openCo(${co.id})">
      <div class="co-head">
        <div class="co-logo">${ini(co.name)}</div>
        <div class="co-info">
          <div class="co-name">${esc(co.name)}</div>
          <div class="co-cat">${esc(co.cat)}</div>
        </div>
        <div class="co-right">
          <div class="co-avg">${revs.length ? avg.toFixed(1) + ' ★' : '—'}</div>
          <div class="co-cnt">${revs.length} Bewertung${revs.length !== 1 ? 'en' : ''}</div>
        </div>
      </div>
    </div>`;
  }).join('');
}

/* ══════════════════════════════════════════════
   COMPANY DETAIL
══════════════════════════════════════════════ */
function openCo(id) {
  currentCoId = id; pendingStar = 0;
  showPage('company'); renderCo();
}

function renderCo() {
  const co = db.companies.find(c => c.id === currentCoId);
  if (!co) return;
  const revs    = db.reviews.filter(r => r.coId === co.id);
  const avg     = revs.length ? revs.reduce((a, r) => a + r.rating, 0) / revs.length : 0;
  const highPct = revs.length ? Math.round(revs.filter(r => r.rating >= 4).length / revs.length * 100) : 0;

  document.getElementById('coDetailCard').innerHTML = `
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px">
      <div class="co-logo" style="width:52px;height:52px;font-size:16px;border-radius:12px">${ini(co.name)}</div>
      <div>
        <div style="font-size:18px;font-weight:700;color:var(--text)">${esc(co.name)}</div>
        <div style="font-size:12px;color:var(--text3);margin-top:2px">${esc(co.cat)}${co.web ? ` · <a href="${esc(co.web)}" target="_blank" style="color:var(--gold);text-decoration:none">${esc(co.web)}</a>` : ''}</div>
      </div>
    </div>
    ${co.desc ? `<div style="font-size:13px;color:var(--text2);line-height:1.6;margin-bottom:14px">${esc(co.desc)}</div>` : ''}
    <div class="divider"></div>
    <div style="display:flex;gap:24px;align-items:center">
      <div>
        <div class="score-big">${revs.length ? avg.toFixed(1) : '—'}</div>
        <div style="display:flex;gap:2px;margin-top:5px">${revs.length ? starsHtml(Math.round(avg), 18) : ''}</div>
        <div style="font-size:11px;color:var(--text3);margin-top:3px">${revs.length} Bewertung${revs.length !== 1 ? 'en' : ''}</div>
      </div>
      <div>
        ${revs.length
          ? `<span class="badge badge-blue">${revs.length} Meinungen</span> <span class="badge badge-green">${highPct}% empfehlen</span>`
          : '<span style="font-size:12px;color:var(--text3)">Noch keine Bewertungen</span>'}
      </div>
    </div>
    <div style="font-size:11px;color:var(--text3);margin-top:12px">Eingetragen von ${esc(co.addedByName)} · ${fmtDate(co.added)}</div>
  `;

  const wr = document.getElementById('writeRevSection');
  if (!me) {
    wr.innerHTML = `<div class="card card-sm" style="text-align:center;margin-bottom:1rem">
      <p style="font-size:13px;color:var(--text2);margin-bottom:10px">Melden Sie sich an, um eine Bewertung zu schreiben</p>
      <button class="btn btn-navy" onclick="showPage('login')">Anmelden</button>
    </div>`;
  } else {
    const myRev = db.reviews.find(r => r.coId === co.id && r.userId === me.id);
    if (myRev) {
      wr.innerHTML = `<div class="card card-sm" style="margin-bottom:1rem;border-color:var(--gold)">
        <div style="font-size:13px;color:var(--text2)">✓ Sie haben diese Firma bereits bewertet: ${starsHtml(myRev.rating, 13)}</div>
      </div>`;
    } else {
      wr.innerHTML = `<div class="card" style="margin-bottom:1rem">
        <div class="sec-lbl" style="margin-bottom:0.75rem">Ihre Bewertung schreiben</div>
        <div class="field"><label class="lbl">Bewertung *</label>
          <div style="display:flex;align-items:center;gap:4px">
            <div class="star-row" id="fStars">${[1,2,3,4,5].map(i=>`<span class="star" data-v="${i}">★</span>`).join('')}</div>
            <span class="star-hint" id="fStarHint">Wählen Sie aus</span>
          </div>
        </div>
        <div class="field"><label class="lbl">Bereich</label>
          <div class="pill-row" id="fPills">${['Produkt','Service','Lieferung','Beratung','Preis-Leistung','Atmosphäre'].map(c=>`<button class="pill" data-cat="${c}">${c}</button>`).join('')}</div>
        </div>
        <div class="field"><label class="lbl">Erfahrungsbericht</label>
          <textarea class="inp" id="revText" placeholder="Was haben Sie erlebt? Seien Sie ehrlich und konkret." maxlength="600"></textarea>
        </div>
        <div class="err-msg" id="revErr">Bitte wählen Sie eine Sternebewertung.</div>
        <button class="btn btn-gold btn-full" onclick="submitRev()" style="margin-top:6px">Bewertung veröffentlichen</button>
        <div class="toast" id="revToast">✓ Ihre Bewertung wurde erfolgreich veröffentlicht!</div>
      </div>`;
      setupFStars(); setupFPills();
    }
  }

  const rc = document.getElementById('coReviews');
  const sorted = [...revs].sort((a, b) => new Date(b.date) - new Date(a.date));
  if (!sorted.length) {
    rc.innerHTML = '<div class="empty">Noch keine Bewertungen für diese Firma. Seien Sie die Erste!</div>';
    return;
  }
  rc.innerHTML = sorted.map(r => buildRevCard(r)).join('');
}

function buildRevCard(r) {
  const c = r.comments || [];
  const likes    = r.likes    || 0;
  const dislikes = r.dislikes || 0;
  const myLike    = me && (r.likedBy    || []).includes(me.id);
  const myDislike = me && (r.dislikedBy || []).includes(me.id);
  return `<div class="rv-card" id="rc-${r.id}">
    <div class="rv-head">
      <div class="av av-md">${ini(r.userName)}</div>
      <div><div class="rv-name">${esc(r.userName)}</div><div class="rv-meta">${fmtDate(r.date)}</div></div>
      <div class="rv-stars">${starsHtml(r.rating, 13)}</div>
    </div>
    ${r.category ? `<span class="rv-badge">${esc(r.category)}</span>` : ''}
    ${r.text ? `<div class="rv-text">${esc(r.text)}</div>` : ''}
    <div class="rv-footer">
      <button class="react-btn${myLike ? ' liked' : ''}" onclick="reactRev(${r.id},'like')">👍 ${likes}</button>
      <button class="react-btn${myDislike ? ' disliked' : ''}" onclick="reactRev(${r.id},'dislike')">👎 ${dislikes}</button>
      <button class="react-btn" onclick="toggleCS(${r.id})" style="margin-left:auto">💬 ${c.length}</button>
    </div>
    <div class="comment-sec" id="cs-${r.id}" style="display:none">
      <div id="cl-${r.id}">${buildComments(r)}</div>
      ${me ? `<div class="add-comment">
        <div class="av av-sm">${ini(me.name)}</div>
        <input class="com-inp" id="ci-${r.id}" placeholder="Kommentieren..." maxlength="300">
        <div class="com-stars" id="csr-${r.id}">${[1,2,3,4,5].map(i=>`<span class="cs" data-rid="${r.id}" data-v="${i}">★</span>`).join('')}</div>
        <button class="com-send" onclick="submitCom(${r.id})">Senden</button>
      </div>` : `<div style="font-size:12px;color:var(--text3);text-align:center;padding:6px 0"><span style="color:var(--gold);cursor:pointer;font-weight:600" onclick="showPage('login')">Anmelden</span> um zu kommentieren</div>`}
    </div>
  </div>`;
}

function buildComments(r) {
  const c = r.comments || [];
  if (!c.length) return '<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Noch keine Kommentare.</div>';
  return c.map(x => `<div class="comment">
    <div class="av av-sm">${ini(x.userName)}</div>
    <div class="com-body">
      <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
        <span class="com-name">${esc(x.userName)}</span>
        <span style="font-size:11px;color:var(--text3)">${fmtDate(x.date)}</span>
        ${x.rating ? starsHtml(x.rating, 11) : ''}
      </div>
      <div class="com-text">${esc(x.text)}</div>
    </div>
  </div>`).join('');
}

function toggleCS(rid) {
  const cs = document.getElementById('cs-' + rid);
  if (cs) { cs.style.display = cs.style.display === 'none' ? 'block' : 'none'; setupCStar(rid); }
}

function setupCStar(rid) {
  pendingCStar[rid] = pendingCStar[rid] || 0;
  const row = document.getElementById('csr-' + rid); if (!row) return;
  row.querySelectorAll('.cs').forEach(s => {
    s.classList.toggle('on', +s.dataset.v <= pendingCStar[rid]);
    s.onclick = () => { pendingCStar[rid] = +s.dataset.v; setupCStar(rid); };
  });
}

function reactRev(rid, type) {
  if (!me) { showPage('login'); return; }
  const rev = db.reviews.find(r => r.id === rid); if (!rev) return;
  if (!rev.likedBy)    rev.likedBy    = [];
  if (!rev.dislikedBy) rev.dislikedBy = [];
  if (!rev.likes)      rev.likes      = 0;
  if (!rev.dislikes)   rev.dislikes   = 0;
  if (type === 'like') {
    if (rev.likedBy.includes(me.id)) {
      rev.likedBy = rev.likedBy.filter(x => x !== me.id); rev.likes = Math.max(0, rev.likes - 1);
    } else {
      rev.likedBy.push(me.id); rev.likes++;
      if (rev.dislikedBy.includes(me.id)) { rev.dislikedBy = rev.dislikedBy.filter(x => x !== me.id); rev.dislikes = Math.max(0, rev.dislikes - 1); }
    }
  } else {
    if (rev.dislikedBy.includes(me.id)) {
      rev.dislikedBy = rev.dislikedBy.filter(x => x !== me.id); rev.dislikes = Math.max(0, rev.dislikes - 1);
    } else {
      rev.dislikedBy.push(me.id); rev.dislikes++;
      if (rev.likedBy.includes(me.id)) { rev.likedBy = rev.likedBy.filter(x => x !== me.id); rev.likes = Math.max(0, rev.likes - 1); }
    }
  }
  saveDB();
  const wasOpen = document.getElementById('cs-' + rid)?.style.display !== 'none';
  const card = document.getElementById('rc-' + rid);
  if (card) card.outerHTML = buildRevCard(rev);
  if (wasOpen) { const cs = document.getElementById('cs-' + rid); if (cs) { cs.style.display = 'block'; setupCStar(rid); } }
}

function submitCom(rid) {
  const inp = document.getElementById('ci-' + rid); if (!inp) return;
  const text = inp.value.trim(); if (!text) return;
  const rev = db.reviews.find(r => r.id === rid); if (!rev) return;
  if (!rev.comments) rev.comments = [];
  rev.comments.push({
    id: Date.now(), userId: me.id, userName: me.name,
    text, rating: pendingCStar[rid] || 0, date: new Date().toISOString()
  });
  pendingCStar[rid] = 0;
  saveDB();
  const card = document.getElementById('rc-' + rid);
  if (card) card.outerHTML = buildRevCard(rev);
  const cs = document.getElementById('cs-' + rid);
  if (cs) { cs.style.display = 'block'; setupCStar(rid); }
}

function setupFStars() {
  let sel = 0;
  const hints = ['', 'Sehr schlecht', 'Schlecht', 'In Ordnung', 'Gut', 'Ausgezeichnet'];
  document.querySelectorAll('#fStars .star').forEach(s => {
    s.onmouseenter = () => {
      const v = +s.dataset.v;
      document.querySelectorAll('#fStars .star').forEach(x => x.classList.toggle('on', +x.dataset.v <= v));
      const h = document.getElementById('fStarHint'); if (h) h.textContent = hints[v];
    };
    s.onmouseleave = () => {
      document.querySelectorAll('#fStars .star').forEach(x => x.classList.toggle('on', +x.dataset.v <= sel));
      const h = document.getElementById('fStarHint'); if (h) h.textContent = hints[sel] || 'Wählen Sie aus';
    };
    s.onclick = () => {
      sel = +s.dataset.v; pendingStar = sel;
      const h = document.getElementById('fStarHint'); if (h) h.textContent = hints[sel];
    };
  });
}

function setupFPills() {
  document.querySelectorAll('#fPills .pill').forEach(p => {
    p.onclick = () => {
      document.querySelectorAll('#fPills .pill').forEach(x => x.classList.remove('on'));
      p.classList.add('on');
    };
  });
}

function submitRev() {
  if (!pendingStar) { const e = document.getElementById('revErr'); if (e) e.classList.add('show'); return; }
  const text = document.getElementById('revText').value.trim();
  const cat  = document.querySelector('#fPills .pill.on');
  const co   = db.companies.find(c => c.id === currentCoId);
  const rev  = {
    id: Date.now(), coId: currentCoId, userId: me.id, userName: me.name,
    rating: pendingStar, category: cat ? cat.dataset.cat : '', text,
    date: new Date().toISOString(), likes: 0, dislikes: 0, likedBy: [], dislikedBy: [], comments: []
  };
  db.reviews.push(rev);
  logAct(`${me.name} hat ${co ? co.name : '?'} bewertet (${pendingStar} Sterne)`);
  saveDB();
  const t = document.getElementById('revToast');
  if (t) { t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3000); }
  pendingStar = 0;
  setTimeout(() => renderCo(), 700);
}

/* ══════════════════════════════════════════════
   ADMIN
══════════════════════════════════════════════ */
function switchAdminTab(tab) {
  document.querySelectorAll('.admin-sec').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.at').forEach(t => t.classList.remove('active'));
  document.getElementById('admin-' + tab).classList.add('active');
  const btn = document.getElementById('at-' + tab); if (btn) btn.classList.add('active');
  if (tab === 'dashboard') renderAdminDash();
  if (tab === 'users')     renderAdminUsers();
  if (tab === 'reviews')   renderAdminRevs('all');
  if (tab === 'companies') renderAdminCos();
}

function renderAdminDash() {
  const banned = db.users.filter(u => u.banned).length;
  document.getElementById('adU').textContent = db.users.length;
  document.getElementById('adB').textContent = banned;
  document.getElementById('adF').textContent = db.companies.length;
  document.getElementById('adR').textContent = db.reviews.length;
  document.getElementById('adA').textContent = db.archivedUsers.length;
  const log = document.getElementById('actLog');
  if (!db.actLog.length) { log.innerHTML = '<div class="empty" style="padding:1rem">Noch keine Aktivitäten aufgezeichnet.</div>'; return; }
  log.innerHTML = db.actLog.map(l => `<div class="act-row"><span class="act-msg">${esc(l.msg)}</span><span class="act-time">${fmtTime(l.time)}</span></div>`).join('');
}

function renderAdminUsers() {
  const tbl   = document.getElementById('userTable');
  const arch  = document.getElementById('archivedTable');
  const badge = document.getElementById('userCountBadge');
  if (badge) badge.textContent = `${db.users.length} aktiv · ${db.archivedUsers.length} archiviert`;

  // Active users
  if (!db.users.length) {
    tbl.innerHTML = '<div class="empty">Noch keine registrierten Benutzer.</div>';
  } else {
    tbl.innerHTML = db.users.map(u => {
      const rc = db.reviews.filter(r => r.userId === u.id).length;
      return `<div class="user-row">
        <div class="av av-md" style="${u.banned ? 'background:#A32D2D' : ''}">${ini(u.name)}</div>
        <div class="user-info">
          <div class="user-name">
            ${esc(u.name)}
            ${u.banned ? '<span class="badge badge-banned">Gesperrt</span>' : ''}
            ${u.emailConfirmed === false ? '<span class="badge" style="background:var(--orange-light);color:var(--orange)">E-Mail unbestätigt</span>' : ''}
          </div>
          <div class="user-sub">${esc(u.email)} · ${rc} Bewertung${rc !== 1 ? 'en' : ''} · seit ${fmtDate(u.joined)}</div>
        </div>
        <div class="user-actions">
          ${u.banned
            ? `<button class="btn btn-success btn-sm" onclick="toggleBan(${u.id})">🔓 Entsperren</button>`
            : `<button class="btn btn-warn btn-sm" onclick="toggleBan(${u.id})">🔒 Sperren</button>`
          }
          <button class="btn btn-danger btn-sm" onclick="archiveUser(${u.id})" title="Benutzer entfernen">🗃 Entfernen</button>
        </div>
      </div>`;
    }).join('');
  }

  // Archived users
  const archSection = document.getElementById('archivedSection');
  if (!db.archivedUsers.length) {
    archSection.innerHTML = '';
  } else {
    archSection.innerHTML = `
      <div style="font-size:13px;font-weight:600;color:var(--text);margin:1.25rem 0 0.75rem;display:flex;align-items:center;gap:8px">
        <span>Archivierte Benutzer</span>
        <span style="font-size:11px;color:var(--text3);font-weight:400">(${db.archivedUsers.length})</span>
      </div>
      <div class="card" style="padding:0;overflow:hidden;border-color:var(--border)">
        ${db.archivedUsers.map(u => {
          const rc = db.reviews.filter(r => r.userId === u.id).length;
          return `<div class="user-row archived-row">
            <div class="av av-md" style="background:#aaa;color:#fff">${ini(u.name)}</div>
            <div class="user-info">
              <div class="user-name">${esc(u.name)} <span class="badge badge-archived">Archiviert</span></div>
              <div class="user-sub">${esc(u.email)} · ${rc} Bewertung${rc !== 1 ? 'en' : ''} · entfernt ${fmtDate(u.archivedAt)}</div>
            </div>
            <div class="user-actions">
              <button class="btn btn-success btn-sm" onclick="restoreUser(${u.id})">↩ Wiederherstellen</button>
              <button class="btn btn-danger btn-sm" onclick="deleteArchivedUser(${u.id})" title="Endgültig löschen">🗑 Löschen</button>
            </div>
          </div>`;
        }).join('')}
      </div>`;
  }
}

function toggleBan(uid) {
  const user = db.users.find(u => u.id === uid); if (!user) return;
  user.banned = !user.banned;
  logAct(`Benutzer ${user.banned ? 'gesperrt' : 'entsperrt'}: ${user.name} (${user.email})`);
  saveDB(); renderAdminUsers(); renderAdminDash();
}

function archiveUser(uid) {
  const user = db.users.find(u => u.id === uid); if (!user) return;
  if (!confirm(`Benutzer "${user.name}" entfernen?\n\nDer Benutzer kann später unter "Archivierte Benutzer" wiederhergestellt werden. Seine Bewertungen bleiben erhalten.`)) return;
  user.archivedAt = new Date().toISOString();
  db.archivedUsers.push(user);
  db.users = db.users.filter(u => u.id !== uid);
  logAct(`Benutzer archiviert: ${user.name} (${user.email})`);
  saveDB(); renderAdminUsers(); renderAdminDash();
}

function restoreUser(uid) {
  const user = db.archivedUsers.find(u => u.id === uid); if (!user) return;
  delete user.archivedAt;
  db.users.push(user);
  db.archivedUsers = db.archivedUsers.filter(u => u.id !== uid);
  logAct(`Benutzer wiederhergestellt: ${user.name} (${user.email})`);
  saveDB(); renderAdminUsers(); renderAdminDash();
}

function deleteArchivedUser(uid) {
  const user = db.archivedUsers.find(u => u.id === uid); if (!user) return;
  if (!confirm(`Benutzer "${user.name}" endgültig löschen?\n\nAlle Bewertungen werden ebenfalls entfernt. Diese Aktion kann NICHT rückgängig gemacht werden.`)) return;
  db.reviews = db.reviews.filter(r => r.userId !== uid);
  db.reviews.forEach(r => { r.comments = (r.comments || []).filter(c => c.userId !== uid); });
  db.archivedUsers = db.archivedUsers.filter(u => u.id !== uid);
  logAct(`Benutzer endgültig gelöscht: ${user.name} (${user.email})`);
  saveDB(); renderAdminUsers(); renderAdminDash();
}

function renderAdminRevs(filter) {
  document.querySelectorAll('.ftab').forEach(b => b.classList.remove('active'));
  const ft = document.getElementById('ft-' + filter); if (ft) ft.classList.add('active');
  const list  = document.getElementById('adminRevList');
  const badge = document.getElementById('revCountBadge');
  let revs = [...db.reviews];
  if (filter === 'low')   revs = revs.filter(r => r.rating <= 2);
  if (filter === 'liked') revs = revs.sort((a, b) => (b.likes || 0) - (a.likes || 0));
  if (filter === 'new')   revs = revs.sort((a, b) => new Date(b.date) - new Date(a.date));
  if (filter === 'all')   revs = revs.sort((a, b) => new Date(b.date) - new Date(a.date));
  if (badge) badge.textContent = `${revs.length} Bewertung${revs.length !== 1 ? 'en' : ''}`;
  if (!revs.length) { list.innerHTML = '<div class="empty">Keine Bewertungen gefunden.</div>'; return; }
  list.innerHTML = revs.map(r => {
    const co = db.companies.find(c => c.id === r.coId);
    return `<div class="adm-rv" id="arv-${r.id}">
      <div class="adm-rv-head">
        <div class="adm-rv-info">
          <div class="adm-rv-meta">
            <div class="av av-sm">${ini(r.userName)}</div>
            <span style="font-size:13px;font-weight:600;color:var(--text)">${esc(r.userName)}</span>
            <span style="font-size:12px;color:var(--text3)">über</span>
            <span style="font-size:13px;font-weight:600;color:var(--navy)">${co ? esc(co.name) : '?'}</span>
            <span style="display:flex;gap:2px">${starsHtml(r.rating, 12)}</span>
            <span style="font-size:11px;color:var(--text3)">${fmtDate(r.date)}</span>
            ${r.category ? `<span class="rv-badge" style="margin-bottom:0">${esc(r.category)}</span>` : ''}
          </div>
          ${r.text
            ? `<div class="adm-rv-text">${esc(r.text).substring(0, 250)}${r.text.length > 250 ? '…' : ''}</div>`
            : '<div class="adm-rv-text" style="font-style:italic;color:var(--text3)">Kein Text</div>'}
          <div class="adm-rv-footer">
            <span>👍 ${r.likes || 0}</span>
            <span>👎 ${r.dislikes || 0}</span>
            <span>💬 ${(r.comments || []).length} Kommentar${(r.comments || []).length !== 1 ? 'e' : ''}</span>
          </div>
        </div>
        <button class="btn btn-danger btn-sm" onclick="deleteReview(${r.id})" style="flex-shrink:0">🗑 Löschen</button>
      </div>
    </div>`;
  }).join('');
}

function deleteReview(rid) {
  const rev = db.reviews.find(r => r.id === rid); if (!rev) return;
  const co  = db.companies.find(c => c.id === rev.coId);
  if (!confirm(`Bewertung von "${rev.userName}"${co ? ' über ' + co.name : ''} wirklich löschen?\n\nDiese Aktion kann nicht rückgängig gemacht werden.`)) return;
  db.reviews = db.reviews.filter(r => r.id !== rid);
  logAct(`Bewertung gelöscht: von ${rev.userName}${co ? ' über ' + co.name : ''} (${rev.rating} Sterne)`);
  saveDB();
  const activeFilter = document.querySelector('.ftab.active');
  renderAdminRevs(activeFilter ? activeFilter.id.replace('ft-', '') : 'all');
  renderAdminDash();
}

function renderAdminCos() {
  const tbl   = document.getElementById('adminCoTable');
  const badge = document.getElementById('coCountBadge');
  if (badge) badge.textContent = `${db.companies.length} Firmen`;
  if (!db.companies.length) { tbl.innerHTML = '<div class="empty">Noch keine Firmen eingetragen.</div>'; return; }
  tbl.innerHTML = db.companies.map(co => {
    const revs = db.reviews.filter(r => r.coId === co.id);
    const avg  = revs.length ? revs.reduce((a, r) => a + r.rating, 0) / revs.length : 0;
    return `<div class="user-row">
      <div class="co-logo" style="width:36px;height:36px;font-size:11px;border-radius:8px;flex-shrink:0">${ini(co.name)}</div>
      <div class="user-info">
        <div class="user-name">${esc(co.name)}</div>
        <div class="user-sub">${esc(co.cat)} · ${revs.length} Bewertung${revs.length !== 1 ? 'en' : ''} · Ø ${revs.length ? avg.toFixed(1) : '—'} · von ${esc(co.addedByName)}</div>
      </div>
      <div class="user-actions">
        <button class="btn btn-outline btn-sm" onclick="openCo(${co.id});showPage('company')">👁 Ansehen</button>
        <button class="btn btn-danger btn-sm" onclick="deleteCo(${co.id})">🗑 Löschen</button>
      </div>
    </div>`;
  }).join('');
}

function deleteCo(id) {
  const co = db.companies.find(c => c.id === id); if (!co) return;
  if (!confirm(`Firma "${co.name}" und alle ${db.reviews.filter(r => r.coId === id).length} Bewertungen wirklich löschen?\n\nDiese Aktion kann nicht rückgängig gemacht werden.`)) return;
  db.reviews   = db.reviews.filter(r => r.coId !== id);
  db.companies = db.companies.filter(c => c.id !== id);
  logAct(`Firma gelöscht: ${co.name} (inkl. aller Bewertungen)`);
  saveDB(); renderAdminCos(); renderAdminDash();
}

/* ══════════════════════════════════════════════
   BOOT
══════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  loadDB();
  handleEmailConfirmation();
  initBanner();
});
