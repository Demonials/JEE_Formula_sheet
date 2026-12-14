/* FORMION cloud accounts + local-first Realtime Database sync.
   Firebase client config lives in firebase-config.js. Never put service-account keys here. */
(function () {
  'use strict';
  const KEY_UID = 'formion:cloud:lastUid';
  const PREFIXES = ['formion:', 'formion:v2:'];
  let auth = null, db = null, currentUser = null, syncTimer = null;
  let applyingRemote = false, lastLocalWriteAt = 0, remoteRef = null;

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
      return JSON.parse(localStorage.getItem('formion:v2:profile') || '{}');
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
  function showAccount(user) {
    const signed = !!user;
    const form = document.getElementById('cloudAuthForm');
    const account = document.getElementById('cloudAccount');
    if (form) form.hidden = signed;
    if (account) account.hidden = !signed;
    const email = document.getElementById('cloudSignedEmail');
    if (email && user) email.textContent = user.email || 'Signed in';
    if (signed) status('Connected · syncing your study data', 'online');
    else status('Offline-ready · sign in when you have internet', '');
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
      '<button class="cloud-text-btn" type="button" id="cloudReset">Forgot password?</button>' +
      '</form><div id="cloudAccount" class="cloud-signed-account" hidden><span class="cloud-account-check">✓</span><div><small>YOU ARE SIGNED IN AS</small><b id="cloudSignedEmail"></b></div><button class="outline-btn cloud-signout" type="button" id="cloudSignOut">Sign out ↗</button></div></div>' +
      '<div class="cloud-bottom"><span class="cloud-shield">◆</span><small>Your password is secured by Firebase Authentication. FORMION never stores your password.</small><span class="cloud-version">FORMION / SYNC ENGINE</span></div>';
    host.insertBefore(card, host.firstChild);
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
      if (remoteRef) { remoteRef.off(); remoteRef = null; }
      auth.signOut().then(function () { currentUser = null; showAccount(null); status('Signed out. Your local copy remains on this device.', ''); });
    });
  }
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
        if (user) startSession(user);
        else {
          currentUser = null;
          if (remoteRef) { remoteRef.off(); remoteRef = null; }
          showAccount(null);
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