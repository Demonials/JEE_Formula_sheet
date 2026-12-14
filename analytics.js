/* FORMION anonymous visitor analytics + private admin dashboard. */
(function () {
  'use strict';
  const ADMIN_EMAIL = 'giyuiscooking@gmail.com';
  const $ = s => document.querySelector(s);
  let db = null, user = null, eventsCache = [];
  const pageNames = {
    dashboard:'Overview', formulas:'Formula library', flashcards:'Flashcards',
    revision:'Revision tracker', planner:'Study planner', focus:'Focus room',
    notes:'Quick notes', syllabus:'Syllabus audit', community:'Community & tests',
    profile:'Profile', about:'About'
  };
  function sessionId() {
    let id = '';
    try { id = sessionStorage.getItem('formion:analytics:session') || ''; } catch (_) {}
    if (!id) {
      id = window.crypto && crypto.randomUUID ? crypto.randomUUID() :
        Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
      try { sessionStorage.setItem('formion:analytics:session', id); } catch (_) {}
    }
    return id.slice(0, 80);
  }
  function dayKey() {
    const d = new Date();
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  }
  function track(page) {
    if (!db || !navigator.onLine) return;
    page = /^[a-z-]{1,30}$/.test(String(page || '')) ? String(page) : 'dashboard';
    const sid = sessionId();
    const dedupe = 'formion:analytics:tracked:'+sid+':'+dayKey()+':'+page;
    try { if (sessionStorage.getItem(dedupe)) return; } catch (_) {}
    db.ref('analytics/events').push().set({
      day:dayKey(), page, session:sid, createdAt:firebase.database.ServerValue.TIMESTAMP
    }).then(() => { try { sessionStorage.setItem(dedupe,'1'); } catch (_) {} })
      .catch(err => console.warn('FORMION analytics event was not recorded:',err));
  }
  function inject() {
    if (!$('#page-analytics')) $('.page-wrap').insertAdjacentHTML('beforeend',
      '<section class="page" id="page-analytics"><div class="page-intro"><div class="eyebrow">PRIVATE ADMIN / FORMION</div><h1>Visitor <span>analytics.</span></h1><p>Anonymous, aggregate activity only. No visitor emails, passwords, or device fingerprints are collected.</p></div><div class="analytics-toolbar"><span id="analyticsUpdated">Waiting for data…</span><button class="outline-btn" id="analyticsRefresh" type="button">Refresh ↻</button></div><div class="analytics-stats"><article><small>ALL-TIME VISITS</small><b id="anTotal">—</b></article><article><small>VISITS TODAY</small><b id="anToday">—</b></article><article><small>LAST 7 DAYS</small><b id="anWeek">—</b></article><article><small>LAST 30 DAYS</small><b id="anMonth">—</b></article></div><div class="analytics-grid"><article class="analytics-card"><h3>Daily visits · last 14 days</h3><div id="anTrend" class="analytics-trend"></div></article><article class="analytics-card"><h3>Popular pages</h3><div id="anPages"></div></article></div><p class="analytics-footnote">A visit is counted once per browser tab session per day. Repeat visits from another tab or browser may count separately. Counts are approximate and can be affected by blocked storage or network access.</p></section>');
    const nav=$('#nav');
    if(nav&&!nav.querySelector('[data-page="analytics"]')) nav.insertAdjacentHTML('beforeend',
      '<button class="nav-item admin-analytics-nav" data-page="analytics" hidden><span>▥</span>Visitor analytics</button>');
  }
  function openAdminPage() {
    const page=$('#page-analytics');
    if(!page||!user||String(user.email||'').toLowerCase()!==ADMIN_EMAIL)return;
    document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p===page));
    document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page==='analytics'));
    $('#currentSection').textContent='Visitor analytics';
    $('#sidebar').classList.remove('open'); $('#mobileScrim').classList.remove('show');
    window.scrollTo({top:0,behavior:'smooth'}); loadAnalytics();
  }
  function setText(id,value){const el=$('#'+id);if(el)el.textContent=value;}
  function loadAnalytics() {
    if(!db||!user||String(user.email||'').toLowerCase()!==ADMIN_EMAIL)return;
    setText('analyticsUpdated','Loading anonymous events…');
    db.ref('analytics/events').once('value').then(snapshot=>{
      const raw=snapshot.val()||{};
      eventsCache=Object.keys(raw).map(k=>raw[k]).filter(e=>e&&/^\d{4}-\d{2}-\d{2}$/.test(e.day||'')&&typeof e.session==='string'&&typeof e.page==='string');
      renderAnalytics();
    }).catch(err=>{
      setText('analyticsUpdated','Could not load analytics. Check Firebase database rules.');
      console.warn('FORMION analytics read:',err);
    });
  }
  function renderAnalytics() {
    const today=dayKey(), now=new Date(), dayMs=86400000;
    const start=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime();
    const days=Array.from({length:14},(_,i)=>{
      const d=new Date(start-(13-i)*dayMs);
      return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    });
    const uniqueFor=list=>new Set(list.map(e=>e.session+'|'+e.day)).size;
    const monthDate=new Date(start-29*dayMs);
    const monthKey=monthDate.getFullYear()+'-'+String(monthDate.getMonth()+1).padStart(2,'0')+'-'+String(monthDate.getDate()).padStart(2,'0');
    setText('anTotal',uniqueFor(eventsCache).toLocaleString());
    setText('anToday',uniqueFor(eventsCache.filter(e=>e.day===today)).toLocaleString());
    setText('anWeek',uniqueFor(eventsCache.filter(e=>e.day>=days[7]&&e.day<=today)).toLocaleString());
    setText('anMonth',uniqueFor(eventsCache.filter(e=>e.day>=monthKey&&e.day<=today)).toLocaleString());
    const daily=days.map(day=>({day,count:uniqueFor(eventsCache.filter(e=>e.day===day))}));
    const max=Math.max(1,...daily.map(x=>x.count));
    $('#anTrend').innerHTML=daily.map(x=>'<div class="analytics-bar-row"><span>'+x.day.slice(5)+'</span><i><b style="width:'+Math.round(x.count/max*100)+'%"></b></i><strong>'+x.count+'</strong></div>').join('');
    const counts={};
    eventsCache.forEach(e=>{if(!counts[e.page])counts[e.page]=new Set();counts[e.page].add(e.session+'|'+e.day);});
    const pages=Object.keys(counts).map(k=>({name:pageNames[k]||k,count:counts[k].size})).sort((a,b)=>b.count-a.count).slice(0,10);
    $('#anPages').innerHTML=pages.length?pages.map(x=>'<div class="analytics-page-row"><span>'+x.name.replace(/[&<>"]/g,'')+'</span><b>'+x.count+'</b></div>').join(''):'<p class="social-muted">No page activity recorded yet.</p>';
    setText('analyticsUpdated','Updated '+new Date().toLocaleString());
  }
  function init() {
    inject();
    document.addEventListener('click',e=>{
      const nav=e.target.closest('[data-page]');
      if(nav&&nav.dataset.page==='analytics'){e.preventDefault();openAdminPage();}
    });
    document.addEventListener('formion:page-change',e=>track(e.detail&&e.detail.page));
    if(window.firebase&&firebase.apps.length){
      db=firebase.database();
      firebase.auth().onAuthStateChanged(u=>{
        user=u;
        const allowed=!!u&&String(u.email||'').toLowerCase()===ADMIN_EMAIL;
        const item=$('.admin-analytics-nav'); if(item)item.hidden=!allowed;
        if(!allowed&&$('#page-analytics')?.classList.contains('active')){
          const home=$('#page-dashboard');
          document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p===home));
          document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page==='dashboard'));
          $('#currentSection').textContent='Overview';
        }
      });
    }
    const refresh=$('#analyticsRefresh'); if(refresh)refresh.addEventListener('click',loadAnalytics);
    track('dashboard');
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();