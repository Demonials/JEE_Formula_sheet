(()=> {
'use strict';
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const KEY = 'formion:v2:';
const read = (k, d) => { try { const v=JSON.parse(localStorage.getItem(KEY+k)); return v===null||v===undefined?d:v; } catch { return d; } };
const write = (k,v) => { try { localStorage.setItem(KEY+k,JSON.stringify(v)); return true; } catch { notify('Storage is full. Remove an old photo or note and try again.'); return false; } };
function migrateLegacyStorage(){
 const pairs=[['profile','profile'],['sessions','sessions'],['xp','xp'],['priority','priority'],['theme','theme'],['lastSessionDate','lastSessionDate'],['profileCreated','profileCreated'],['randomSeen','randomSeen'],['randomCurrent','randomCurrent']];
 for(const [oldKey,newKey] of pairs){
  const target=KEY+newKey,legacy='formion:'+oldKey;
  if(localStorage.getItem(target)==null&&localStorage.getItem(legacy)!=null)localStorage.setItem(target,localStorage.getItem(legacy));
 }
 if(localStorage.getItem(KEY+'profile')==null){
  for(const legacy of ['jeeProfile','formionProfile','profile']){
   const raw=localStorage.getItem(legacy);if(!raw)continue;
   try{const parsed=JSON.parse(raw);if(parsed&&typeof parsed==='object'){localStorage.setItem(KEY+'profile',JSON.stringify(parsed));break;}}catch{}
  }
 }
}

const today = () => { const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const notify = msg => { const t=$('#toast'); if(t){t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2400);} };
const db = () => window.JEE_DATA || {formulas:[],chapters:{}};
const formulas = () => db().formulas || [];
let focus = {active:false,paused:false,mode:'focus',duration:40,remaining:2400,end:0,breakDuration:10,goal:'',subject:'Physics',round:0,interval:null};
let audio = {ctx:null,nodes:[],gain:null,kind:'',playing:false};
const defaultProfile = {name:'',className:'12th',aim:'JEE Advanced',target:'IIT',examYear:'2027',photo:''};
const profile = () => ({...defaultProfile,...read('profile',{})});
function page(name){const p=$('#page-'+name);if(!p)return;$$('.page').forEach(x=>x.classList.toggle('active',x===p));$$('.nav-item').forEach(x=>x.classList.toggle('active',x.dataset.page===name));$$('.v2-mobile-dock button').forEach(x=>x.classList.toggle('is-current',x.dataset.page===name));const titles={focusstudio:'Focus studio',profile:'Your profile',sound:'Sound library',themes:'Theme studio',about:'About & credits'};$('#currentSection').textContent=titles[name]||name;$('#sidebar').classList.remove('open');$('#mobileScrim').classList.remove('show');window.scrollTo({top:0,behavior:'smooth'});if(name==='focusstudio')renderFocus();if(name==='profile')renderProfile();if(name==='sound')renderSound();if(name==='themes')renderThemes();}
function injectDashboard(){
 const dashboard=$('#page-dashboard'); if(!dashboard||$('#v2-dashboard'))return;
 const section=document.createElement('section');section.id='v2-dashboard';section.className='v2-dash';
 section.innerHTML='<div class="v2-section-head"><div><span class="eyebrow">YOUR NEXT ADVANTAGE</span><h3>High-priority recall</h3><p>Pin formulas you want to see first. FORMION also surfaces useful entries from your library.</p></div><button class="v2-link" id="v2-random">Surprise me ↗</button></div><div class="v2-priority" id="v2-priority"></div><div class="v2-random-card" id="v2-random-card" aria-live="polite"></div><div class="v2-section-head v2-after"><div><span class="eyebrow">YOUR PROGRESS, BEYOND CHECKLISTS</span><h3>Study profile</h3></div><button class="v2-link" data-page="profile">Open profile ↗</button></div><div class="v2-mini-stats" id="v2-mini-stats"></div>';
 const footer=dashboard.querySelector('.footer-note');dashboard.insertBefore(section,footer||null);
 const priority=$('#v2-priority');
}
function importance(f){
 const pinned=read('priority',[]);
 if(pinned.includes(String(f.id)))return 100;
 const n=(f.name+' '+f.chapter).toLowerCase();
 const words=['newton','motion','work','energy','power','momentum','circular','rotation','electrostatic','current','magnetic','induction','thermodynamic','equilibrium','chemical bonding','mole','kinetics','trigonometric','quadratic','sequence','binomial','permutation','combination','limit','derivative','integral','vector','probability','coordinate','matrix','determinant'];
 let score=0;words.forEach((w,i)=>{if(n.includes(w))score+=Math.max(1,10-Math.floor(i/4));});
 return score;
}
function randomFormula(){
 const list=formulas();if(!list.length)return null;
 const pinned=read('priority',[]);
 const recent=read('randomSeen',[]);
 let pool=list.filter(f=>!recent.includes(String(f.id)));
 if(!pool.length){pool=list;write('randomSeen',[]);}
 const f=pool[Math.floor(Math.random()*pool.length)];
 const seen=read('randomSeen',[]);seen.push(String(f.id));write('randomSeen',seen.slice(-25));return f;
}
function renderDashboardV2(){
 const list=formulas().slice().sort((a,b)=>importance(b)-importance(a)).slice(0,3);
 const host=$('#v2-priority');if(host)host.innerHTML=list.map(f=>'<article class="v2-formula"><span>'+esc(f.subject)+' · '+esc(f.chapter)+'</span><b>'+esc(f.name)+'</b><code>'+esc(f.formula)+'</code><button data-pin="'+esc(f.id)+'">'+(read('priority',[]).includes(String(f.id))?'★ Pinned':'☆ Pin priority')+'</button></article>').join('');
 const stats=$('#v2-mini-stats');if(stats){const sessions=read('sessions',[]),minutes=sessions.reduce((a,s)=>a+(s.minutes||0),0),xp=read('xp',0);stats.innerHTML='<div><b>'+sessions.length+'</b><span>Completed sessions</span></div><div><b>'+minutes+'</b><span>Focus minutes</span></div><div><b>'+xp+'</b><span>FORMION XP</span></div><div><b>'+streakCount()+'</b><span>Day streak</span></div>';}
 if(!read('randomCurrent',null))showRandom();else showRandom(read('randomCurrent'));
}
function rankLibraryCards(){
 const host=$('#formulaResults');if(!host)return;
 const pinned=read('priority',[]);
 host.querySelectorAll('.formula-card').forEach(card=>{
  const save=card.querySelector('[data-save]');if(!save)return;
  const id=String(save.dataset.save);
  let pin=card.querySelector('[data-v2-pin]');
  if(!pin){pin=document.createElement('button');pin.type='button';pin.className='v2-pin-formula';pin.dataset.v2Pin='1';pin.dataset.pin=id;const actions=card.querySelector('.formula-actions');if(actions)actions.appendChild(pin);}
  pin.dataset.pin=id;pin.textContent=pinned.includes(id)?'★ Priority':'☆ Make priority';
  pin.classList.toggle('is-pinned',pinned.includes(id));
 });
}
function showRandom(f){
 f=f||randomFormula();if(!f)return;
 write('randomCurrent',f);
 const el=$('#v2-random-card');if(el)el.innerHTML='<div><span class="eyebrow">RANDOM RECALL · '+esc(f.subject.toUpperCase())+'</span><h4>'+esc(f.name)+'</h4><p>'+esc(f.chapter)+' · Class '+esc(f.class)+'</p></div><code>'+esc(f.formula)+'</code><button data-random-next>Another suggestion ↻</button>';
}
function streakCount(){
 const days=[...new Set(read('sessions',[]).map(s=>s.date))].sort().reverse();if(!days.length)return 0;
 let count=0,d=new Date(today()+'T12:00:00');
 if(days[0]!==today()){const y=new Date(d);y.setDate(y.getDate()-1);if(days[0]!==y.toISOString().slice(0,10))return 0;d=y;}
 for(;;){const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');if(days.includes(key)){count++;d.setDate(d.getDate()-1);}else break;}return count;
}
function badges(){
 const s=read('sessions',[]),mins=s.reduce((a,x)=>a+(x.minutes||0),0),days=streakCount();
 return [
 ['First focus','Complete your first session',s.length>=1,'✦'],
 ['Five sessions','Complete five focus sessions',s.length>=5,'Ⅴ'],
 ['Ten-hour club','Log 600 focus minutes',mins>=600,'◷'],
 ['Consistent','Build a 3-day streak',days>=3,'▦'],
 ['Deep work','Complete a 60-minute session',s.some(x=>x.minutes>=60),'⌁'],
 ['Curious mind','Pin five formulas',read('priority',[]).length>=5,'∑']
 ];
}
function renderProfile(){
 const p=profile();$('#profileName').value=p.name;$('#profileAim').value=p.aim;
 const authUser=window.firebase&&firebase.apps.length?firebase.auth().currentUser:null;const emailValue=$('#profileEmailValue');if(emailValue){emailValue.textContent=authUser?(authUser.email||'Signed in'):((localStorage.getItem('formion:cloud:guestMode')==='1')?'Guest · this device only':'Not signed in');}
 const avatar=$('#profileAvatar');avatar.innerHTML=p.photo?'<img src="'+p.photo+'" alt="Profile photo">':'<span>'+(p.name.trim().charAt(0).toUpperCase()||'F')+'</span>';
 const topAvatar=$('.top-profile-avatar');if(topAvatar){topAvatar.innerHTML=p.photo?'<img src="'+p.photo+'" alt="">':esc((p.name||'F').trim().charAt(0).toUpperCase());}
 const topProfile=$('#topProfile');if(topProfile){topProfile.setAttribute('aria-label',p.name?'Open '+p.name+"'s profile":'Create your profile');topProfile.classList.toggle('profile-incomplete',!p.name);}

 const sessions=read('sessions',[]),minutes=sessions.reduce((a,s)=>a+(s.minutes||0),0),xp=read('xp',0),days=streakCount();
 $('#profileStats').innerHTML='<div><b>'+sessions.length+'</b><span>Sessions</span></div><div><b>'+minutes+'</b><span>Focus minutes</span></div><div><b>'+days+'</b><span>Current streak</span></div><div><b>'+xp+'</b><span>XP earned</span></div>';
 const rank=xp>=2500?'ELITE BUILDER':xp>=1200?'RANK CHASER':xp>=500?'RISING SCHOLAR':xp>=100?'ACTIVE LEARNER':'JEE ASPIRANT';
 const level=Math.floor(xp/250)+1,progress=xp%250;
 $('#journeyName').textContent=p.name?p.name+"'s JEE journey":"Your next chapter starts here.";
 $('#journeyAim').textContent=(p.aim||'JEE preparation')+' · '+(p.target||'Dream big, work steadily');
 $('#journeyRank').textContent=rank+' · '+(p.examYear||'2027');
 $('#journeyAvatar').innerHTML=p.photo?'<img src="'+p.photo+'" alt="">':esc((p.name||'F').trim().charAt(0).toUpperCase());
 $('#journeyXp').textContent=xp.toLocaleString()+' XP';$('#journeyStreak').textContent=days+' '+(days===1?'day':'days');$('#journeySessions').textContent=sessions.length;
 $('#journeyXpBar').style.width=(progress/250*100)+'%';$('#journeyNext').textContent=(250-progress)+' XP to level '+(level+1);$('#journeyLevel').textContent='LEVEL '+level;
 const showed=sessions.some(s=>s.date===today()),streakLabel=$('#streakLabel');if(streakLabel)streakLabel.textContent=showed?'You showed up today.':'Show up today.';
 const streakSub=$('.streak-card small');if(streakSub)streakSub.textContent=showed?'That counts. Keep your pace.':'One session is enough to begin.';
 const miniName=$('.profile-mini b');if(miniName)miniName.textContent=p.name?p.name+"'s JEE journey":'Your JEE journey';
 const miniSub=$('.profile-mini small');if(miniSub)miniSub.textContent=days?days+' day streak · keep building':'Built one session at a time';
 const miniAvatar=$('.profile-mini .avatar');if(miniAvatar){miniAvatar.textContent=(p.name||'U').trim().charAt(0).toUpperCase();if(p.photo)miniAvatar.innerHTML='<img src="'+p.photo+'" alt="">';}

 $('#profileBadges').innerHTML=badges().map(b=>'<article class="v2-badge '+(b[2]?'earned':'locked')+'"><i>'+b[3]+'</i><b>'+b[0]+'</b><small>'+b[1]+'</small><em>'+(b[2]?'UNLOCKED':'LOCKED')+'</em></article>').join('');
 const calendar=$('#streakCalendar'),map=new Set(sessions.map(s=>s.date)),daysHtml=[];const start=new Date();start.setDate(start.getDate()-27);
 for(let i=0;i<28;i++){const d=new Date(start);d.setDate(start.getDate()+i);const key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');daysHtml.push('<i title="'+key+'" class="'+(map.has(key)?'done':'')+'"></i>');}
 calendar.innerHTML=daysHtml.join('');
 const last=read('lastSessionDate','');const diff=last?Math.floor((new Date(today()+'T12:00:00')-new Date(last+'T12:00:00'))/86400000):99;
 const msg=$('#streakMessage');
 if(msg){msg.innerHTML=diff>1?'<b>Your streak paused. Your goal didn’t.</b><p>JEE is a large field—roughly 15 lakh aspirants may be preparing in a given Main cycle. You do not need to panic or punish yourself. Choose one useful task and restart today.</p>':'<b>Keep building, one session at a time.</b><p>Consistency is returning to your work, even after an imperfect day.</p>';}
}
function saveProfile(){
 const name=$('#profileName').value.trim();if(!name){notify('Add your name to complete your profile.');$('#profileName').focus();return false;}
 const p={...profile(),name,aim:$('#profileAim').value};
 write('profile',p);write('profileCreated',true);notify('Profile saved on this device.');renderProfile();return true;
}
function photoUpload(file){
 if(!file)return;if(!file.type.startsWith('image/')){notify('Choose an image file.');return;}
 const reader=new FileReader();reader.onload=()=>{const img=new Image();img.onload=()=>{const c=document.createElement('canvas'),size=320;c.width=size;c.height=size;const ctx=c.getContext('2d'),scale=Math.max(size/img.width,size/img.height),w=img.width*scale,h=img.height*scale;ctx.drawImage(img,(size-w)/2,(size-h)/2,w,h);const p=profile();p.photo=c.toDataURL('image/jpeg',.76);write('profile',p);renderProfile();};img.src=reader.result;};reader.readAsDataURL(file);
}
function focusReset(){
 clearInterval(focus.interval);focus.interval=null;focus.active=false;focus.paused=false;
 focus.mode='focus';focus.duration=Number($('#studioDuration').value||40);focus.remaining=focus.duration*60;focus.round=0;
 paintFocus();
}
function paintFocus(){
 const m=Math.floor(focus.remaining/60),s=focus.remaining%60;
 $('#studioClock').textContent=String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
 $('#studioMode').textContent=focus.mode==='focus'?'FOCUS BLOCK':'RECOVERY BREAK';
 $('#studioRound').textContent='ROUND '+(focus.round+1);
 $('#studioStart').textContent=focus.active?'Pause session':focus.paused?'Resume session':'Start focus';
 $('#studioStatus').textContent=focus.active?'Stay with the task you chose.':focus.paused?'Paused. Resume whenever you are ready.':'Ready when you are.';
 const total=(focus.mode==='focus'?focus.duration:focus.breakDuration)*60;
 const ring=$('#studioRing');if(ring){const c=2*Math.PI*112;ring.style.strokeDasharray=c;ring.style.strokeDashoffset=c*(1-focus.remaining/Math.max(1,total));}
}
function completeFocusBlock(){
 clearInterval(focus.interval);focus.interval=null;focus.active=false;focus.paused=false;
 if(focus.mode==='focus'){
  const mins=focus.duration,logs=read('sessions',[]);logs.push({id:Date.now(),date:today(),minutes:mins,subject:focus.subject,goal:focus.goal||'Focus session',at:new Date().toISOString()});write('sessions',logs.slice(-500));write('lastSessionDate',today());write('xp',read('xp',0)+Math.max(10,mins));focus.round++;
  $('#studioStatus').textContent='Focus block complete. Take a proper break.';
  focus.mode='break';focus.remaining=focus.breakDuration*60;notify('Focus block logged. Break time.');
 }else{focus.mode='focus';focus.remaining=focus.duration*60;$('#studioStatus').textContent='Break complete. Start another round when ready.';notify('Break complete. Start another round when ready.');}
 paintFocus();renderDashboardV2();renderProfile();
}
function studioTick(){focus.remaining=Math.max(0,Math.ceil((focus.end-Date.now())/1000));paintFocus();if(focus.remaining<=0)completeFocusBlock();}
function toggleStudio(){
 if(focus.active){clearInterval(focus.interval);focus.interval=null;focus.active=false;focus.paused=true;paintFocus();return;}
 if(focus.remaining<=0)focus.remaining=(focus.mode==='focus'?focus.duration:focus.breakDuration)*60;
 focus.end=Date.now()+focus.remaining*1000;focus.active=true;focus.paused=false;focus.interval=setInterval(studioTick,250);paintFocus();
}
function renderFocus(){
 $('#studioDuration').value=String(focus.duration);$('#studioBreak').value=String(focus.breakDuration);$('#studioGoal').value=focus.goal;$('#studioSubject').value=focus.subject;paintFocus();renderSessionHistory();
}
function renderSessionHistory(){
 const logs=read('sessions',[]).slice().reverse().slice(0,12);
 $('#studioHistory').innerHTML=logs.length?logs.map(s=>'<article class="v2-history"><div><b>'+esc(s.goal)+'</b><small>'+esc(s.subject)+' · '+esc(s.date)+'</small></div><strong>'+s.minutes+' min</strong></article>').join(''):'<div class="v2-empty">Your completed focus sessions will appear here.</div>';
}
const sounds=[
 {id:'brown',name:'Brown noise',desc:'Low, steady noise with a soft rumble.'},
 {id:'rain',name:'Rain on a window',desc:'A gentle, even rain-like texture.'},
 {id:'drone',name:'Soft ambient tone',desc:'A quiet, sustained musical bed.'}
];
function renderSound(){
 $('#soundOptions').innerHTML=sounds.map(s=>'<button class="v2-sound '+(audio.kind===s.id&&audio.playing?'selected':'')+'" data-sound="'+s.id+'"><b>'+s.name+'</b><small>'+s.desc+'</small><span>'+(audio.kind===s.id&&audio.playing?'Playing':'Play sound')+' ↗</span></button>').join('');
 $('#soundState').textContent=audio.playing?'Playing '+audio.kind+' soundscape':'Choose a soundscape to begin';
}
function stopSound(){
 audio.nodes.forEach(n=>{try{n.stop?.();n.disconnect?.();}catch{}});audio.nodes=[];if(audio.gain){try{audio.gain.disconnect();}catch{}}audio.playing=false;audio.kind='';renderSound();
}
function playSound(kind){
 if(audio.playing&&audio.kind===kind){stopSound();return;}
 stopSound();const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx){notify('Audio is not supported in this browser.');return;}
 const ctx=new Ctx(),gain=ctx.createGain();gain.gain.value=.16;gain.connect(ctx.destination);audio.ctx=ctx;audio.gain=gain;audio.kind=kind;audio.playing=true;
 if(kind==='drone'){
  [110,164.81,220].forEach((hz,i)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=hz;g.gain.value=[.12,.055,.025][i];o.connect(g);g.connect(gain);o.start();audio.nodes.push(o,g);});
 }else{
  const length=ctx.sampleRate*3,buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);let last=0;
  for(let i=0;i<length;i++){const white=Math.random()*2-1;last=kind==='brown'?(last+.02*white)/1.02:last*.985+white*.015;data[i]=kind==='brown'?last*3.5:white*.18;}
  const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter();src.buffer=buffer;src.loop=true;filter.type='lowpass';filter.frequency.value=kind==='rain'?4200:900;src.connect(filter);filter.connect(gain);src.start();audio.nodes.push(src,filter);
 }
 renderSound();ctx.resume?.();
}
function renderThemes(){
 const current=document.body.dataset.theme||'forest';
 $('#themeOptions').innerHTML=[['forest','Field Green','The original FORMION light-green palette'],['paper','Warm Paper','Soft neutral reading surface'],['lavender','Lavender Study','Muted violet accents'],['midnight','Midnight Lab','Dark, low-glare workspace'],['solar','Solar Amber','Warm amber details']].map(t=>'<button class="v2-theme '+(current===t[0]?'selected':'')+'" data-theme-choice="'+t[0]+'"><i class="theme-swatch '+t[0]+'"></i><b>'+t[1]+'</b><small>'+t[2]+'</small><span>'+(current===t[0]?'Active':'Preview')+'</span></button>').join('');
}
function applyTheme(t){document.body.dataset.theme=t;document.documentElement.dataset.theme=t;write('theme',t);renderThemes();}
function bind(){
 document.addEventListener('click',e=>{
  const dockPage=e.target.closest('.v2-mobile-dock [data-page]');if(dockPage){$$('.v2-mobile-dock button').forEach(x=>x.classList.toggle('is-current',x===dockPage));const n=dockPage.dataset.page;if(['dashboard','formulas','flashcards','revision','planner','focus','notes','syllabus'].includes(n)){e.preventDefault();const target=document.querySelector('#nav [data-page="'+n+'"]');if(target)target.click();return;}}
  const p=e.target.closest('[data-page]');if(p&&p.dataset.page){const n=p.dataset.page;if(['focusstudio','profile','sound','themes','about'].includes(n)){e.preventDefault();page(n);}}
  const pin=e.target.closest('[data-pin]');if(pin){const id=String(pin.dataset.pin),a=read('priority',[]);write('priority',a.includes(id)?a.filter(x=>x!==id):a.concat(id));renderDashboardV2();rankLibraryCards();}
  if(e.target.closest('[data-random-next]'))showRandom();
  const theme=e.target.closest('[data-theme-choice]');if(theme)applyTheme(theme.dataset.themeChoice);
  const sound=e.target.closest('[data-sound]');if(sound)playSound(sound.dataset.sound);
 });
 $('#studioDuration').addEventListener('change',()=>{if(focus.active){notify('Pause before changing the duration.');$('#studioDuration').value=focus.duration;return;}focus.duration=Number($('#studioDuration').value);if(focus.mode==='focus')focus.remaining=focus.duration*60;paintFocus();});
 $('#studioBreak').addEventListener('change',()=>{focus.breakDuration=Number($('#studioBreak').value);if(focus.mode==='break'&&!focus.active)focus.remaining=focus.breakDuration*60;paintFocus();});
 $('#studioGoal').addEventListener('input',()=>focus.goal=$('#studioGoal').value.trim());
 $('#studioSubject').addEventListener('change',()=>focus.subject=$('#studioSubject').value);
 $('#studioStart').addEventListener('click',toggleStudio);$('#studioReset').addEventListener('click',focusReset);
 $('#profileForm').addEventListener('submit',e=>{e.preventDefault();saveProfile();});
 $('#profilePhoto').addEventListener('change',e=>photoUpload(e.target.files[0]));
 $('#profileClearPhoto').addEventListener('click',()=>{const p=profile();p.photo='';write('profile',p);renderProfile();});
 $('#themeReset').addEventListener('click',()=>applyTheme('forest'));
 $('#soundStop').addEventListener('click',stopSound);
 $('#profileExport').addEventListener('click',()=>{const data={profile:profile(),sessions:read('sessions',[]),xp:read('xp',0),priority:read('priority',[])};const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='formion-progress-backup.json';a.click();URL.revokeObjectURL(url);});
}
function showFirstRun(){
 if(read('profileCreated',false)||profile().name)return;
 const overlay=document.createElement('div');overlay.className='first-profile-overlay';overlay.id='firstProfileOverlay';
 overlay.innerHTML='<section class="first-profile-card" role="dialog" aria-modal="true" aria-labelledby="firstProfileTitle"><div class="first-profile-mark">F<span>+</span></div><span class="eyebrow">ONE QUICK THING</span><h2 id="firstProfileTitle">What are you aiming for?</h2><p>Set up your study profile. You can change it whenever you like.</p><form id="firstProfileForm"><label>Your name<input id="firstName" maxlength="50" placeholder="Enter your name" autocomplete="name" required></label><label>Your aim<select id="firstAim"><option>JEE Main + Advanced</option><option>JEE Advanced</option><option>JEE Main</option><option>Board examinations</option><option>Other</option></select></label><button class="primary-btn full-btn" type="submit">Create my profile <span>↗</span></button></form><small>Your email comes from your account automatically. No need to enter it again.</small></section>'
 document.body.appendChild(overlay);overlay.querySelector('#firstName').focus();
 overlay.querySelector('#firstProfileForm').addEventListener('submit',e=>{e.preventDefault();const name=overlay.querySelector('#firstName').value.trim();if(!name)return;const p={...profile(),name,aim:overlay.querySelector('#firstAim').value};write('profile',p);write('profileCreated',true);overlay.remove();renderProfile();renderDashboardV2();notify('Your FORMION profile is ready. Let’s build your streak.');});
}
function init(){
 injectDashboard();
 const nav=$('#nav');nav.insertAdjacentHTML('beforeend','<div class="nav-label v2-nav-label">PERSONAL SYSTEM</div><button class="nav-item" data-page="focusstudio"><span>◷</span>Focus studio</button><button class="nav-item" data-page="profile"><span>◎</span>My profile</button><button class="nav-item" data-page="sound"><span>♫</span>Sound library</button><button class="nav-item" data-page="themes"><span>◈</span>Theme studio</button><button class="nav-item" data-page="about"><span>ⓘ</span>About & credits</button>');
 document.querySelector('.app-shell').insertAdjacentHTML('beforeend',"<nav class=\"v2-mobile-dock\" aria-label=\"Quick navigation\"><button data-page=\"dashboard\" class=\"is-current\"><span>⌂</span><small>Home</small></button><button data-page=\"formulas\"><span>∑</span><small>Formulas</small></button><button data-page=\"flashcards\"><span>▤</span><small>Recall</small></button><button data-page=\"profile\"><span>◎</span><small>Profile</small></button></nav>");
 const pages='<section class="page" id="page-focusstudio"><div class="page-intro"><div class="eyebrow">PRECISION FOCUS ENGINE</div><h1>Focus <span>studio.</span></h1><p>Unlimited rounds, flexible durations and a session history that grows with your work.</p></div><div class="v2-focus-grid"><article class="v2-focus-main"><div class="v2-focus-top"><span id="studioMode">FOCUS BLOCK</span><span id="studioRound">ROUND 1</span></div><div class="v2-clock-wrap"><svg viewBox="0 0 260 260"><circle class="v2-clock-track" cx="130" cy="130" r="112"></circle><circle id="studioRing" class="v2-clock-ring" cx="130" cy="130" r="112"></circle></svg><div class="v2-clock-face"><b id="studioClock">40:00</b><span id="studioStatus">Ready when you are.</span></div></div><div class="v2-focus-controls"><label>Focus length<select id="studioDuration"><option value="15">15 minutes</option><option value="25">25 minutes</option><option value="40" selected>40 minutes</option><option value="50">50 minutes</option><option value="60">60 minutes</option><option value="90">90 minutes</option><option value="120">120 minutes</option><option value="180">180 minutes</option></select></label><label>Break length<select id="studioBreak"><option value="5">5 minutes</option><option value="10" selected>10 minutes</option><option value="15">15 minutes</option><option value="20">20 minutes</option></select></label></div><div class="v2-focus-controls"><label>Subject<select id="studioSubject"><option>Physics</option><option>Chemistry</option><option>Mathematics</option><option>Mixed revision</option></select></label><label>Session intention<input id="studioGoal" maxlength="120" placeholder="e.g. Finish 20 COM PYQs"></label></div><div class="v2-focus-actions"><button class="primary-btn" id="studioStart">Start focus</button><button class="outline-btn" id="studioReset">Reset round</button></div><p class="v2-small-note">No daily session cap. Breaks are part of the plan, not lost time. The timer continues while this page remains open.</p></article><article class="widget-card v2-history-card"><div class="widget-head"><div><span class="eyebrow">YOUR RECENT WORK</span><h3>Session history</h3></div><span class="soft-icon">↗</span></div><div id="studioHistory"></div></article></div></section>'+
 '<section class="page" id="page-profile"><div class="page-intro"><div class="eyebrow">YOUR STUDY IDENTITY</div><h1>Your <span>profile.</span></h1><p>Set your direction, track your progress and collect milestones as you go.</p></div><div class="v2-journey-hero" id="profileJourneyHero"><div class="v2-journey-orbit" aria-hidden="true"><i></i><i></i><i></i></div><div class="v2-journey-top"><span class="v2-journey-kicker">YOUR JEE JOURNEY</span><span class="v2-rank-chip" id="journeyRank">JEE ASPIRANT · 2027</span></div><div class="v2-journey-identity"><div class="v2-journey-avatar" id="journeyAvatar">F</div><div><h2 id="journeyName">Your next chapter starts here.</h2><p id="journeyAim">Build your consistency, one session at a time.</p></div></div><div class="v2-journey-metrics"><div><b id="journeyXp">0 XP</b><span>Experience earned</span></div><div><b id="journeyStreak">0 days</b><span>Current streak</span></div><div><b id="journeySessions">0</b><span>Sessions completed</span></div></div><div class="v2-xp-track"><i id="journeyXpBar"></i></div><div class="v2-journey-bottom"><span id="journeyNext">Every focused session moves you forward.</span><span class="v2-journey-level" id="journeyLevel">LEVEL 1</span></div></div><div class="v2-profile-layout"><article class="widget-card v2-profile-card v2-simple-profile"><div class="v2-profile-cover"><span>FORMION MEMBER</span><i>✦</i></div><div class="v2-profile-avatar" id="profileAvatar"><span>F</span><label class="v2-avatar-edit" for="profilePhoto" title="Change photo">＋</label></div><form id="profileForm"><label>Your name<input id="profileName" maxlength="50" placeholder="What should we call you?"></label><div class="v2-profile-email"><small>EMAIL</small><b id="profileEmailValue">Guest · this device only</b><span>Managed by your sign-in</span></div><label>Your aim<select id="profileAim"><option>JEE Main + Advanced</option><option>JEE Advanced</option><option>JEE Main</option><option>Board examinations</option><option>Other</option></select></label><input id="profilePhoto" type="file" accept="image/*" hidden><div class="v2-profile-actions"><button type="button" class="outline-btn" id="profileClearPhoto">Remove photo</button><button class="primary-btn">Save profile</button></div></form><button class="v2-link v2-export" id="profileExport">Export progress backup ↓</button></article><div class="v2-profile-main"><div class="v2-mini-stats" id="profileStats"></div><article class="widget-card"><div class="widget-head"><div><span class="eyebrow">SHOWING UP COUNTS</span><h3>Recent activity</h3></div><span class="soft-icon">▦</span></div><div class="v2-calendar" id="streakCalendar"></div><div class="v2-streak-message" id="streakMessage"></div></article><article class="widget-card"><div class="widget-head"><div><span class="eyebrow">MILESTONES</span><h3>Badges & rewards</h3></div><span class="soft-icon">✦</span></div><div class="v2-badges" id="profileBadges"></div></article></div></div></section>'+
 '<section class="page" id="page-sound"><div class="page-intro"><div class="eyebrow">A QUIETER WORKSPACE</div><h1>Sound <span>library.</span></h1><p>Choose a soundscape that feels comfortable. No track can guarantee better concentration—use what helps you settle in.</p></div><div class="v2-sound-layout"><div><div class="v2-section-head"><div><span class="eyebrow">GENERATED IN YOUR BROWSER</span><h3>Focus soundscapes</h3></div><button class="outline-btn" id="soundStop">Stop audio</button></div><div id="soundOptions" class="v2-sounds"></div><p id="soundState" class="v2-small-note">Audio starts only after you press Play.</p></div><article class="widget-card v2-motivation"><span class="eyebrow">MOTIVATION PLAYLISTS</span><h3>For the days you need a push.</h3><p>Open official music search results in your streaming app. Availability depends on your region and subscription.</p><a href="https://music.youtube.com/search?q=Lakshya+title+track" target="_blank" rel="noopener">Lakshya — title track ↗</a><a href="https://music.youtube.com/search?q=Aashayein+Iqbal" target="_blank" rel="noopener">Aashayein — Iqbal ↗</a><a href="https://music.youtube.com/search?q=motivational+Hindi+film+songs" target="_blank" rel="noopener">Hindi motivational film songs ↗</a><small>FORMION does not host or redistribute copyrighted recordings.</small></article></div></section>'+
 '<section class="page" id="page-themes"><div class="page-intro"><div class="eyebrow">MAKE IT YOUR SPACE</div><h1>Theme <span>studio.</span></h1><p>Choose a visual system for your study sessions. Theme packs are included locally; no subscription or payment is required.</p></div><div id="themeOptions" class="v2-themes"></div><button id="themeReset" class="outline-btn">Restore original FORMION theme</button></section>'+
  '<section class="page" id="page-about"><div class="page-intro"><div class="eyebrow">THE PEOPLE & PRINCIPLES BEHIND THE PRODUCT</div><h1>About <span>FORMION.</span></h1><p>A focused study workspace built to make consistent JEE preparation easier to organise.</p></div><div class="about-brand-card"><img src="assets/formion-mark.svg" alt="FORMION ascending brick symbol"><div><span class="eyebrow">SMALL BRICKS. BIG MILESTONES.</span><h2>Build progress, one block at a time.</h2><p>Each brick represents a small action—one concept understood, one revision completed, one focused session. Together, they build momentum.</p></div></div><div class="about-grid"><article class="widget-card about-card"><span class="eyebrow">DEVELOPER</span><h3>Udit Singh Dhakrey</h3><p>Independent developer behind FORMION, building practical tools for learning and focused work.</p><a href="https://github.com/Demonials" target="_blank" rel="noopener">GitHub · Demonials ↗</a></article><article class="widget-card about-card"><span class="eyebrow">PROJECT</span><h3>Powered by Demonials</h3><p>FORMION is developed and maintained under the Demonials project identity.</p><a href="https://github.com/Demonials/JEE_Formula_sheet" target="_blank" rel="noopener">Source repository ↗</a></article><article class="widget-card about-card"><span class="eyebrow">DOCUMENTATION</span><h3>How FORMION works</h3><p>Read setup instructions, feature notes, data-accuracy limitations, local storage behaviour and WebView / APK notes.</p><a href="https://github.com/Demonials/JEE_Formula_sheet#readme" target="_blank" rel="noopener">Read the project README ↗</a></article><article class="widget-card about-card"><span class="eyebrow">PRIVACY BY DEFAULT</span><h3>Your workspace stays local</h3><p>Profile, planner, notes, revision progress and focus history are stored in this browser on this device. They are not an online account or cloud sync.</p></article></div><div class="about-footnote">FORMION is an independent study companion, not an official JEE / NTA / IIT product. Always verify exam requirements and academic content against official sources.</div></section>';
 $('#page-syllabus').insertAdjacentHTML('afterend',pages);
 document.body.dataset.theme=read('theme','forest');document.documentElement.dataset.theme=read('theme','forest');
 bind();renderDashboardV2();renderProfile();renderFocus();renderSound();renderThemes();showFirstRun();window.addEventListener('formion:cloud-restored',()=>{migrateLegacyStorage();renderDashboardV2();renderProfile();});const library=$('#formulaResults');if(library){const observer=new MutationObserver(rankLibraryCards);observer.observe(library,{childList:true});rankLibraryCards();}
 const last=read('lastSessionDate',''),diff=last?Math.floor((new Date(today()+'T12:00:00')-new Date(last+'T12:00:00'))/86400000):0;
 if(diff>1)notify('A missed day does not erase your progress. Start with one manageable task today.');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();