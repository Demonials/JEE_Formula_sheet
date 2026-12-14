/* FORMION cloud accounts + local-first Realtime Database sync.
   Firebase client config lives in firebase-config.js. Never put service-account keys here. */
(function () {
  'use strict';
  const KEY_UID = 'formion:cloud:lastUid';
  const KEY_GUEST = 'formion:cloud:guestMode';
  const KEY_SEEN = 'formion:cloud:launchSeen';
  const PREFIXES = ['formion:', 'formion:v2:'];
  let auth = null, db = null, currentUser = null, syncTimer = null;
  let applyingRemote = false, lastLocalWriteAt = 0, remoteRef = null, authReady = false, previousUid = null;

  function isAppKey(key) {
    return PREFIXES.some(function (p) { return key.indexOf(p) === 0; }) &&
      key.indexOf('formion:cloud:') !== 0;
  }
  function localSnapshot() {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && isAppKey(key)) out[key] = localStorage.getItem(key);
    }
    return out;
  }
  function restoreSnapshot(data) {
    applyingRemote = true;
    try {
      const old = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && isAppKey(key)) old.push(key);
      }
      old.forEach(function (key) { localStorage.removeItem(key); });
      Object.keys(data || {}).forEach(function (key) {
        if (isAppKey(key) && typeof data[key] === 'string') localStorage.setItem(key, data[key]);
      });
    } finally { applyingRemote = false; }
    window.dispatchEvent(new CustomEvent('formion:cloud-restored'));
  }
  function localProfile() {
    try {
      return JSON.parse(localStorage.getItem('formion:v2:profile') || localStorage.getItem('formion:profile') || '{}');
    } catch (_) { return {}; }
  }
  function status(message, kind) {
    const el = document.getElementById('cloudStatus');
    if (!el) return;
    const textNode = el.querySelector('.cloud-status-text');
    if (textNode) textNode.textContent = message;
    else {
      const dot = el.querySelector('.cloud-status-dot');
      el.textContent = '';
      if (dot) el.appendChild(dot);
      el.appendChild(document.createTextNode(message));
    }
    el.className = 'cloud-status ' + (kind || '');
  }
  function celebrateAccount(user) {
    if (!user) return;
    const created = user.metadata && user.metadata.creationTime && user.metadata.lastSignInTime && Math.abs(new Date(user.metadata.lastSignInTime) - new Date(user.metadata.creationTime)) < 15000;
    const overlay = document.createElement('div');
    overlay.className = 'formion-celebration';
    overlay.innerHTML = '<div class="formion-celebration-card"><div class="formion-celebration-mark">F<span>✦</span></div><small>' + (created ? 'ACCOUNT CREATED' : 'WELCOME BACK') + '</small><h2>' + (created ? 'Your journey begins.' : 'Good to have you back.') + '</h2><p>' + (created ? 'Your FORMION account is ready. Build your own rhythm, one focused session at a time.' : 'Your workspace is connected. Pick up where you left off.') + '</p><div class="formion-celebration-line"><i></i></div><button type="button">Let’s go ↗</button></div>';
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('is-visible'); });
    const close = function () { overlay.classList.remove('is-visible'); setTimeout(function () { overlay.remove(); }, 350); };
    overlay.querySelector('button').addEventListener('click', close);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    setTimeout(close, 5200);
  }
  function showAccount(user) {
    const signed = !!user;
    const guest = !signed && localStorage.getItem(KEY_GUEST) === '1';
    const form = document.getElementById('cloudAuthForm');
    const account = document.getElementById('cloudAccount');
    if (form) form.hidden = signed || guest;
    if (account) account.hidden = !(signed || guest);
    const accountLabel = account && account.querySelector('small');
    const signout = document.getElementById('cloudSignOut');
    if (accountLabel) accountLabel.textContent = guest ? 'USING FORMION AS A GUEST' : 'YOU ARE SIGNED IN AS';
    if (signout) signout.textContent = guest ? 'Log out · clear guest data' : 'Log out ↗';
    const email = document.getElementById('cloudSignedEmail');
    if (email) email.textContent = guest ? 'This device only · not backed up' : (user ? (user.email || 'Signed in') : '');
    if (signed) status('Connected · syncing your study data', 'online');
    else if (guest) status('Guest mode · progress is saved only on this device', 'pending');
    else status('Sign in to sync, or continue as a guest', '');
    updateGate(signed || guest);
  }
  function syncNow() {
    if (!currentUser || !db || !navigator.onLine || applyingRemote) return Promise.resolve();
    const uid = currentUser.uid;
    const data = localSnapshot();
    const profile = localProfile();
    lastLocalWriteAt = Date.now();
    return db.ref('users/' + uid).update({
      email: currentUser.email || null,
      profile: profile,
      appData: data,
      updatedAt: firebase.database.ServerValue.TIMESTAMP
    }).then(function () {
      status('Synced · your latest progress is in the cloud', 'online');
    }).catch(function (err) {
      status('Saved on this device · cloud sync will retry when online', 'pending');
      console.warn('FORMION cloud sync:', err);
    });
  }
  function scheduleSync() {
    if (!currentUser || applyingRemote) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, 700);
    status(navigator.onLine ? 'Changes saved locally · syncing…' : 'Offline · changes saved locally', 'pending');
  }
  function connectRealtime(uid) {
    if (remoteRef) remoteRef.off();
    remoteRef = db.ref('users/' + uid + '/appData');
    remoteRef.on('value', function (snapshot) {
      if (!snapshot.exists() || !snapshot.val()) return;
      if (Date.now() - lastLocalWriteAt < 1800) return;
      restoreSnapshot(snapshot.val());
      status('Updated from your other device', 'online');
    }, function (err) {
      status('Cloud access issue · local study tools still work', 'pending');
      console.warn('FORMION realtime listener:', err);
    });
  }
  function startSession(user) {
    currentUser = user;
    showAccount(user);
    const uidKey = localStorage.getItem(KEY_UID);
    const ref = db.ref('users/' + user.uid);
    ref.once('value').then(function (snapshot) {
      const cloud = snapshot.val();
      if (cloud && cloud.appData && uidKey !== user.uid) {
        restoreSnapshot(cloud.appData);
      } else if (cloud && cloud.appData && uidKey === user.uid) {
        // Same account: merge this device's existing keys so a version upgrade cannot erase local profile photos or progress.
        const merged = Object.assign({}, cloud.appData, localSnapshot());
        restoreSnapshot(merged);
      } else if ((!cloud || !cloud.appData) && uidKey && uidKey !== user.uid) {
        // Never copy a previously signed-in account's local data into a different account.
        restoreSnapshot({});
      }
      localStorage.setItem(KEY_UID, user.uid);
      connectRealtime(user.uid);
      if (!cloud || !cloud.appData) return syncNow();
      status('Connected · your FORMION data is synced', 'online');
    }).catch(function (err) {
      status('Could not load cloud data · local mode remains available', 'pending');
      console.warn('FORMION cloud load:', err);
    });
  }
  function errorText(error) {
    const messages = {
      'auth/email-already-in-use': 'An account already exists for this email. Try signing in.',
      'auth/invalid-email': 'Enter a valid email address.',
      'auth/weak-password': 'Use a password with at least 6 characters.',
      'auth/user-not-found': 'No account found for this email. Create an account first.',
      'auth/wrong-password': 'Incorrect email or password.',
      'auth/invalid-credential': 'Incorrect email or password.',
      'auth/too-many-requests': 'Too many attempts. Wait a little and try again.',
      'auth/network-request-failed': 'No internet connection. Your local study data is still available.'
    };
    return messages[error.code] || 'Could not complete that request. Please try again.';
  }
  function mount() {
    const host = document.querySelector('#page-profile .v2-profile-main');
    if (!host || document.getElementById('cloudAccountCard')) return;
    const card = document.createElement('article');
    card.className = 'widget-card cloud-account-card';
    card.id = 'cloudAccountCard';
    card.innerHTML =
      '<div class="cloud-ambient" aria-hidden="true"><i></i><i></i><i></i><span></span></div>' +
      '<div class="cloud-topline"><span class="cloud-kicker"><i></i> FORMION IDENTITY</span><span class="cloud-lock">⌑ <b>PRIVATE BY DESIGN</b></span></div>' +
      '<div class="cloud-hero"><div class="cloud-emblem"><span class="cloud-emblem-core">F</span><i></i><i></i></div><div class="cloud-heading"><span class="cloud-overline">YOUR WORKSPACE, EVERYWHERE</span><h3>One account.<br><em>Your entire journey.</em></h3><p class="cloud-intro">Pick up exactly where you left off. Your progress stays on this device offline and quietly syncs across your website and Android app when you reconnect.</p></div></div>' +
      '<div class="cloud-benefits"><span><b>01</b> Live sync</span><span><b>02</b> Offline first</span><span><b>03</b> Private account</span></div>' +
      '<div class="cloud-auth-shell"><div class="cloud-auth-heading"><span>ACCOUNT ACCESS</span><small>EMAIL & PASSWORD</small></div>' +
      '<div id="cloudStatus" class="cloud-status"><span class="cloud-status-dot"></span><span>Checking account setup…</span></div>' +
      '<form id="cloudAuthForm" class="cloud-auth-form">' +
      '<label>Email address<input id="cloudEmail" type="email" autocomplete="email" required maxlength="254" placeholder="you@example.com"></label>' +
      '<label>Password<input id="cloudPassword" type="password" autocomplete="current-password" required minlength="6" maxlength="128" placeholder="Enter your password"></label>' +
      '<div class="cloud-auth-actions"><button class="primary-btn cloud-submit" type="submit" id="cloudSignIn"><span>Sign in to FORMION</span><b>↗</b></button><button class="outline-btn cloud-create" type="button" id="cloudSignUp">Create a new account <b>＋</b></button></div>' +
      '<button class="cloud-text-btn" type="button" id="cloudReset">Forgot password?</button><button class="cloud-guest-btn" type="button" id="cloudGuest">Continue as guest — save only on this device</button>' +
      '</form><div id="cloudAccount" class="cloud-signed-account" hidden><span class="cloud-account-check">✓</span><div><small>YOU ARE SIGNED IN AS</small><b id="cloudSignedEmail"></b></div><button class="outline-btn cloud-signout" type="button" id="cloudSignOut">Sign out ↗</button></div></div>' +
      '<div class="cloud-bottom"><span class="cloud-shield">◆</span><small>Your password is secured by Firebase Authentication. FORMION never stores your password.</small><span class="cloud-version">FORMION / SYNC ENGINE</span></div>';
    host.insertBefore(card, host.firstChild);
    const gate = document.createElement('div');
    gate.id = 'cloudFirstGate'; gate.className = 'cloud-first-gate';
    gate.innerHTML = '<div class="cloud-gate-panel"><span class="cloud-gate-mark">F</span><span class="cloud-gate-kicker">WELCOME TO FORMION</span><h2>Your study journey<br><em>starts here.</em></h2><p>Sign in or create an account to keep your progress synced across devices. You can also continue as a guest; guest data stays on this device only.</p><button type="button" class="cloud-gate-primary" id="cloudGateLogin">Sign in / create account <b>↗</b></button><button type="button" class="cloud-gate-guest" id="cloudGateGuest">Continue as guest</button><small>You can create an account anytime from your Profile.</small></div>';
    document.body.appendChild(gate);
    document.getElementById('cloudGateLogin').addEventListener('click', function () { showGate(false); document.querySelectorAll('[data-page="profile"]').forEach(function (el) { el.click(); }); });
    document.getElementById('cloudGateGuest').addEventListener('click', enterGuest);
    document.getElementById('cloudGuest').addEventListener('click', enterGuest);
    const form = document.getElementById('cloudAuthForm');
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const email = document.getElementById('cloudEmail').value.trim();
      const password = document.getElementById('cloudPassword').value;
      status('Signing in…', 'pending');
      auth.signInWithEmailAndPassword(email, password).catch(function (err) { status(errorText(err), 'error'); });
    });
    document.getElementById('cloudSignUp').addEventListener('click', function () {
      const email = document.getElementById('cloudEmail').value.trim();
      const password = document.getElementById('cloudPassword').value;
      if (!email || password.length < 6) { status('Enter a valid email and a password of at least 6 characters.', 'error'); return; }
      status('Creating your account…', 'pending');
      auth.createUserWithEmailAndPassword(email, password).catch(function (err) { status(errorText(err), 'error'); });
    });
    document.getElementById('cloudReset').addEventListener('click', function () {
      const email = document.getElementById('cloudEmail').value.trim();
      if (!email) { status('Enter your email address first.', 'error'); return; }
      auth.sendPasswordResetEmail(email).then(function () {
        status('Password reset email sent. Check your inbox.', 'online');
      }).catch(function (err) { status(errorText(err), 'error'); });
    });
    document.getElementById('cloudSignOut').addEventListener('click', function () {
      const guest = localStorage.getItem(KEY_GUEST) === '1';
      const warning = guest ? 'Log out of guest mode? Your notes, plans, profile and study progress saved only on this device will be permanently cleared. This data has not been synced to an account. Continue?' : 'Log out of your account on this device? Your synced cloud data will remain in your account. Continue?';
      if (!window.confirm(warning)) return;
      if (remoteRef) { remoteRef.off(); remoteRef = null; }
      if (guest) {
        Object.keys(localSnapshot()).forEach(function (key) { localStorage.removeItem(key); });
        localStorage.removeItem(KEY_GUEST); currentUser = null; showAccount(null); showGate(true);
        status('Guest data cleared. Sign in or continue as a new guest.', ''); return;
      }
      auth.signOut().then(function () { currentUser = null; showAccount(null); showGate(true); status('Signed out. Your cloud account data is safe.', ''); });
    });
  }
  function showGate(show) { const gate = document.getElementById('cloudFirstGate'); if (gate) gate.classList.toggle('is-hidden', !show); }
  function updateGate(active) { showGate(!active && localStorage.getItem(KEY_GUEST) !== '1'); }
  function enterGuest() { localStorage.setItem(KEY_GUEST, '1'); localStorage.setItem(KEY_SEEN, '1'); showAccount(null); showGate(false); }
  function init() {
    mount();
    if (!window.firebase || !window.FORMION_FIREBASE_CONFIG ||
        !window.FORMION_FIREBASE_CONFIG.apiKey ||
        String(window.FORMION_FIREBASE_CONFIG.apiKey).indexOf('PASTE_') === 0) {
      status('Firebase setup needed · add your project config in firebase-config.js', 'pending');
      return;
    }
    try {
      const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(window.FORMION_FIREBASE_CONFIG);
      auth = firebase.auth();
      db = firebase.database();
      auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(function () {});
      auth.onAuthStateChanged(function (user) {
        if (authReady && user && !previousUid) celebrateAccount(user);
        authReady = true; previousUid = user ? user.uid : null;
        if (user) { localStorage.removeItem(KEY_GUEST); startSession(user); }
        else {
          currentUser = null;
          if (remoteRef) { remoteRef.off(); remoteRef = null; }
          showAccount(null);
          showGate(localStorage.getItem(KEY_GUEST) !== '1' && localStorage.getItem(KEY_SEEN) !== '1');
        }
      });
      const originalSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        originalSet.call(this, key, value);
        if (this === localStorage && isAppKey(String(key)) && !applyingRemote) scheduleSync();
      };
      const originalRemove = Storage.prototype.removeItem;
      Storage.prototype.removeItem = function (key) {
        originalRemove.call(this, key);
        if (this === localStorage && isAppKey(String(key)) && !applyingRemote) scheduleSync();
      };
      window.addEventListener('online', function () { if (currentUser) syncNow(); });
      window.addEventListener('formion:cloud-restored', function () {
        if (typeof window.renderProfile === 'function') window.renderProfile();
      });
    } catch (err) {
      status('Firebase could not initialize · local study tools remain available', 'error');
      console.error(err);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();