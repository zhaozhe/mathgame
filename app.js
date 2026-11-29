// =====================================================
// 恐龙宝可梦学习乐园 —— 主程序
// =====================================================
const $ = id => document.getElementById(id);
const rand = (a,b) => Math.floor(Math.random()*(b-a+1))+a;
const pick = arr => arr[rand(0, arr.length-1)];
const shuffle = a => a.map(v=>[Math.random(), v]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);

// ---------- 数据整理 ----------
const LEVELS = ZI_LEVELS.map((l,li)=>({ name:l.name, chars:l.chars.map(s=>{ const [c,w,e] = s.split('|'); return [c, w, e||'', li]; }) }));
const ALLZI = LEVELS.flatMap(l=>l.chars);
const CH = Object.fromEntries(ALLZI.map(c=>[c[0], c]));
const PALS = ['🐭','🐸','🐢','🦊','🐧','🐼','🐯','🦄','🦉','🐙'];
const DINOS = ['🦖','🦕','🐉','🐲'];
const DAILY_GOAL = 10;
const GNAMES = { add:'恐龙蛋孵化（加法）', sub:'贪吃小恐龙（减法）', odd:'宝可梦找朋友（单双数）', jump:'跳跳龙过河（数轴）', cave:'山洞捉迷藏（分解）', share:'恐龙分肉肉（分解）', pair:'宝可梦合体（凑数）', ten:'凑十魔法', ultraMath:'奥特曼打怪兽（填缺数）', hear:'听音找字', pic:'看图找字', mem:'字宝宝翻翻乐', ultraZi:'奥特曼识字光线', poem:'古诗填字', battle:'宝可梦对战（综合）' };
const PARENT = { add:'math', sub:'math', odd:'math', jump:'math', cave:'math', share:'math', pair:'math', ten:'math', ultraMath:'math', hear:'chinese', pic:'chinese', mem:'chinese', ultraZi:'chinese', poem:'poems', battle:'home' };

// ---------- 存档 ----------
const DEF = { v:3, stars:0, egg:0, hatched:0, mons:{}, medals:0, level:'auto', autoMax:5, streakOK:0, music:true, voice:null,
  poems:{}, zi:{}, ziLevel:0, ziFocus:0, days:{}, stat:{}, daily:{date:'', n:0, done:false}, streak:0, lastDone:'', restMin:20, fix1:true };
const RAW = JSON.parse(localStorage.getItem('dinoMath') || '{}');
let state = Object.assign(JSON.parse(JSON.stringify(DEF)), RAW);
if (Object.keys(RAW).length && !RAW.v) migrate();
// 修复：早先升级时没有转换旧宝可梦的存档
if (RAW.v && !RAW.fix1){
  if (state.hatched === 0 && !Object.keys(state.mons).length && state.stars >= 3){
    const n = Math.min(Math.floor(state.stars/3), POKE.length);
    for (let i=0;i<n;i++) state.mons[i] = { s:0 };
    state.hatched = n; state.egg = state.stars % 3;
  }
  state.fix1 = true;
}
// v3：宝可梦换成宝可梦（保留数量和进化程度）
if (RAW.v && RAW.v < 3){
  const old = Object.values(state.mons); state.mons = {};
  old.slice(0, POKE.length).forEach((m,i)=>{ state.mons[i] = { s: Math.min(m.s, POKE[i].st.length-1), sh: m.sh }; });
  state.v = 3; save();
}
function migrate(){ // 从旧版本升级：保留星星、宝可梦、学过的古诗
  const n = Math.min(Math.floor((state.stars||0)/3), POKE.length);
  state.mons = {}; for (let i=0;i<n;i++) state.mons[i] = { s:0 };
  state.hatched = n; state.egg = (state.stars||0) % 3;
  if (state.max){ state.level = 'auto'; state.autoMax = state.max; delete state.max; }
  const oldT = ['咏鹅','一去二三里','静夜思','春晓','悯农（其二）','画','登鹳雀楼','江南','池上','咏柳'];
  const p = {}; Object.keys(state.poems||{}).forEach(k=>{ if (oldT[k]) p[oldT[k]] = true; });
  state.poems = p; state.v = 3; state.fix1 = true;
  ['zi','days','stat','daily'].forEach(k=>{ if (!state[k] || typeof state[k] !== 'object') state[k] = JSON.parse(JSON.stringify(DEF[k])); });
  save();
}
// ---------- 云端同步（Supabase）----------
const SB_URL = 'https://rwhwzsgugihddzhqcvro.supabase.co';
const SB_KEY = 'sb_publishable_LvapK8k_ZVHMHQ8Xb6cyxw_FXUrCjKV';
let cloud = JSON.parse(localStorage.getItem('dinoAuth') || 'null');
let syncTimer = null, syncState = '';
async function sbRpc(fn, body){
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method:'POST', headers:{ 'apikey':SB_KEY, 'Content-Type':'application/json' }, body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
function save(){
  localStorage.setItem('dinoMath', JSON.stringify(state));
  if (!cloud) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(pushCloud, 800);
}
async function pushCloud(){
  if (!cloud) return;
  try {
    const ok = await sbRpc('game_save', { p_user:cloud.u, p_pin:cloud.p, p_data:state });
    syncState = ok ? '☁️' : '⚠️';
  } catch(e){ syncState = '📴'; }
  updateUserBtn();
}
function applyCloud(data){
  if (!data || typeof data !== 'object' || !Object.keys(data).length) return;
  state = Object.assign(JSON.parse(JSON.stringify(DEF)), data);
  localStorage.setItem('dinoMath', JSON.stringify(state));
  refresh();
}
async function syncOnLoad(){
  if (!cloud) return;
  try {
    const res = await sbRpc('game_login', { p_user:cloud.u, p_pin:cloud.p, p_init:state });
    if (res && res.ok){
      const cs = res.data?.stars || 0;
      if (cs > state.stars || (cs === state.stars && Object.keys(res.data?.zi||{}).length >= Object.keys(state.zi||{}).length)) applyCloud(res.data);
      else pushCloud();
      syncState = '☁️';
    } else syncState = '⚠️';
  } catch(e){ syncState = '📴'; }
  updateUserBtn();
}
function openLogin(){
  $('loginMsg').textContent = '';
  $('loginUser').value = cloud ? cloud.u : '';
  $('loginPin').value = '';
  $('logoutBtn').style.display = cloud ? 'inline-block' : 'none';
  $('loginModal').classList.add('show');
  setTimeout(()=>$('loginUser').focus(), 100);
}
async function doLogin(){
  const u = $('loginUser').value.trim().toLowerCase(), p = $('loginPin').value.trim();
  if (!u || !p){ $('loginMsg').textContent = '请输入名字和密码哦'; return; }
  $('loginSubmit').disabled = true; $('loginMsg').textContent = '正在连接云端……';
  try {
    const res = await sbRpc('game_login', { p_user:u, p_pin:p, p_init:state });
    if (!res || !res.ok){ $('loginMsg').textContent = '密码不对哦，请再试一次'; $('loginSubmit').disabled = false; return; }
    cloud = { u, p }; localStorage.setItem('dinoAuth', JSON.stringify(cloud));
    if (!res.is_new && res.data && Object.keys(res.data).length) applyCloud(res.data);
    else await pushCloud();
    syncState = '☁️'; updateUserBtn();
    $('loginModal').classList.remove('show');
    toast(res.is_new ? `🎉 新建账号「${u}」并同步成功！` : `☁️ 欢迎回来，${u}！进度已同步`);
    say(res.is_new ? `欢迎你，${u}！你的学习记录以后会自动保存！` : `欢迎回来，${u}！`, false);
  } catch(e){ $('loginMsg').textContent = '连接失败，请检查网络（或稍后再试）'; }
  $('loginSubmit').disabled = false;
}
function doLogout(){
  if (!confirm('退出当前账号后，将只保存在这台电脑本地，确定退出吗？')) return;
  cloud = null; localStorage.removeItem('dinoAuth'); syncState = ''; updateUserBtn();
  $('loginModal').classList.remove('show');
}
function updateUserBtn(){ const b = $('userBtn'); if (b) b.textContent = cloud ? `👤 ${cloud.u} ${syncState}` : '👤 登录同步'; }

let game = null, ans = null, locked = false, countN = 0, lastVoice = '', after = null, qid = 0, firstTry = true, wrongsQ = 0;

// ---------- 日期 ----------
const dayKey = (off=0) => { const d = new Date(); d.setDate(d.getDate()+off); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
function dayRec(k=dayKey()){ return state.days[k] || (state.days[k] = { m:0, c:0, w:0 }); }
function daily(){ if (state.daily.date !== dayKey()) state.daily = { date:dayKey(), n:0, done:false }; return state.daily; }
const M = () => state.level === 'auto' ? state.autoMax : state.level;

// ---------- 中文数字 ----------
const ZH = ['零','一','二','三','四','五','六','七','八','九','十','十一','十二','十三','十四','十五','十六','十七','十八','十九','二十'];
const zh = n => ZH[n] ?? String(n);
const zhm = n => n === 2 ? '两' : zh(n);

// =====================================================
// 声音：人声 + 背景音乐 + 音效
// =====================================================
let voices = [], zhVoice = null;
function voiceScore(v){
  const n = v.name, l = v.lang.replace('_','-'); let s = 0;
  if (/Xiaoxiao|晓晓/i.test(n)) s += 60;
  if (/Xiaoyi|晓伊|Xiaochen|Xiaohan|Xiaomeng/i.test(n)) s += 55;
  if (/Natural/i.test(n)) s += 40;
  if (/Online/i.test(n)) s += 25;
  if (/Premium|优化/i.test(n)) s += 38;
  if (/Enhanced|增强/i.test(n)) s += 32;
  if (/Google/i.test(n)) s += 20;
  if (/Tingting|婷婷|Lili|莉莉|Yu-shu|Yaoyao|Huihui/i.test(n)) s += 8;
  if (l === 'zh-CN') s += 10;
  if (/HK|yue/i.test(l)) s -= 30;
  return s;
}
function loadVoice(){
  voices = speechSynthesis.getVoices().filter(v=>/^zh|^cmn/i.test(v.lang)).sort((a,b)=>voiceScore(b)-voiceScore(a));
  zhVoice = voices.find(v=>v.name===state.voice) || voices[0] || null;
}
if ('speechSynthesis' in window){ loadVoice(); speechSynthesis.onvoiceschanged = loadVoice; }
function openVoice(){
  loadVoice();
  $('voiceSel').innerHTML = voices.length
    ? voices.map(v=>`<option value="${v.name}" ${zhVoice&&v.name===zhVoice.name?'selected':''}>${voiceScore(v)>=40?'⭐ ':''}${v.name}</option>`).join('')
    : '<option>这个浏览器没有中文声音</option>';
  $('voiceModal').classList.add('show');
}
function pickVoice(name){ state.voice = name; save(); loadVoice(); say('你好呀！我是你的学习小伙伴！'); }
function say(t, remember=true, onEnd=null, rate=null){
  if (remember) lastVoice = t;
  if (!('speechSynthesis' in window) || !t) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.lang = 'zh-CN';
  const natural = zhVoice && voiceScore(zhVoice) >= 30;
  u.rate = rate || (natural ? 0.95 : 0.9);
  u.pitch = natural ? 1.05 : 1.1;
  if (zhVoice) u.voice = zhVoice;
  u.onstart = () => duckMusic(true);
  u.onend = () => { duckMusic(false); if (onEnd) onEnd(); };
  u.onerror = () => duckMusic(false);
  speechSynthesis.speak(u);
}
function hush(){ if (window.speechSynthesis) speechSynthesis.cancel(); }
function repeatVoice(){ say(lastVoice); }

let actx = null;
function ctx(){ actx = actx || new (window.AudioContext||window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; }
function tone(f, d, delay=0, type='sine'){
  try {
    const a = ctx(), o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = f;
    const t = a.currentTime + delay;
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t+d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+d);
  } catch(e){}
}
const sGood = () => [523,659,784,1046].forEach((f,i)=>tone(f,.25,i*.1,'triangle'));
const sBad  = () => { tone(220,.3,0,'square'); tone(180,.35,.15,'square'); };
const sTap  = () => tone(880,.08,0,'triangle');
const sDing = () => { tone(784,.15,0,'triangle'); tone(1046,.2,.1,'triangle'); };

// 背景音乐（八音盒小曲）
const _ = null;
const MELODY = [72,76,79,76, 84,79,76,79, 74,79,83,79, 81,79,74,_, 72,76,81,76, 79,76,72,76, 77,76,74,72, 74,_,79,_,
                76,79,84,79, 76,72,76,79, 79,77,74,71, 74,77,79,_, 81,79,76,72, 77,76,74,77, 79,74,71,74, 72,_,_,_];
const BASS = [48,55, 43,50, 45,52, 41,48, 48,55, 43,50, 41,48, 43,48];
const STEP = 60 / 112 / 2;
let musicGain = null, musicTimer = null, nextTime = 0, stepIdx = 0;
const midi = m => 440 * Math.pow(2, (m-69)/12);
function mNote(m, t, dur, vol, bass){
  const a = actx, g = a.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t+0.015); g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
  g.connect(musicGain);
  const o1 = a.createOscillator(); o1.type = bass ? 'sine' : 'triangle'; o1.frequency.value = midi(m); o1.connect(g); o1.start(t); o1.stop(t+dur+.05);
  if (!bass){ const g2 = a.createGain(); g2.gain.value = .25; g2.connect(g); const o2 = a.createOscillator(); o2.type='sine'; o2.frequency.value = midi(m+12); o2.connect(g2); o2.start(t); o2.stop(t+dur+.05); }
}
function scheduler(){
  while (nextTime < actx.currentTime + 0.25){
    const m = MELODY[stepIdx % MELODY.length];
    if (m !== null) mNote(m, nextTime, STEP*2.2, 0.16, false);
    if (stepIdx % 4 === 0) mNote(BASS[(stepIdx/4) % BASS.length], nextTime, STEP*3.8, 0.14, true);
    nextTime += STEP; stepIdx++;
  }
}
function startMusic(){
  if (musicTimer || state.music === false) return;
  try { ctx(); if (!musicGain){ musicGain = actx.createGain(); musicGain.gain.value = 0.35; musicGain.connect(actx.destination); }
        nextTime = actx.currentTime + 0.1; musicTimer = setInterval(scheduler, 60); } catch(e){}
}
function stopMusic(){ clearInterval(musicTimer); musicTimer = null; }
function duckMusic(on){ if (musicGain) musicGain.gain.setTargetAtTime(on ? 0.1 : 0.35, actx.currentTime, 0.15); }
function toggleMusic(){ state.music = state.music === false; save(); state.music ? startMusic() : stopMusic(); refresh(); }
document.addEventListener('pointerdown', ()=>{ if (actx && actx.state === 'suspended') actx.resume(); startMusic(); });
document.addEventListener('visibilitychange', ()=>{ document.hidden ? stopMusic() : startMusic(); });

// =====================================================
// 界面通用
// =====================================================
function confetti(){
  const em = ['⭐','🎉','🦖','✨','🦕','⚡','🌟'];
  for (let i=0;i<22;i++){
    const s = document.createElement('div');
    s.className = 'confetti'; s.textContent = pick(em);
    s.style.left = Math.random()*100+'vw';
    s.style.animationDuration = (1.6+Math.random()*1.4)+'s';
    s.style.animationDelay = Math.random()*.4+'s';
    document.body.appendChild(s); setTimeout(()=>s.remove(), 3500);
  }
}
let toastT = null;
function toast(msg){ const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(()=>t.classList.remove('show'), 2800); }
function show(id){ document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active')); $(id).classList.add('active'); window.scrollTo(0,0); refresh(); }
const eggCost = () => Math.min(10, 3 + Math.floor(state.hatched / 15));
function refresh(){
  const cost = eggCost();
  document.querySelectorAll('.starCount').forEach(e=>e.textContent = state.stars);
  document.querySelectorAll('.eggCount').forEach(e=>e.textContent = Math.min(state.egg, cost) + '/' + cost);
  document.querySelectorAll('.monCount').forEach(e=>e.textContent = Object.keys(state.mons).length + '/' + POKE.length);
  document.querySelectorAll('.lvl').forEach(b=>b.classList.toggle('on', b.dataset.lv === String(state.level)));
  document.querySelectorAll('.musicBtn').forEach(b=>b.classList.toggle('off', state.music === false));
  const ai = $('autoInfo'); if (ai) ai.textContent = state.level === 'auto' ? `现在：数到 ${state.autoMax}` : '';
  const d = daily();
  $('dailyBox').innerHTML = `📅 今日任务：答对 ${DAILY_GOAL} 题 <span class="bar"><i style="width:${Math.min(100, d.n/DAILY_GOAL*100)}%"></i></span> ${Math.min(d.n, DAILY_GOAL)}/${DAILY_GOAL} ${d.done ? '✅' : '🎁'}
    ${state.streak ? `<span>🔥 连续 ${state.streak} 天</span>` : ''}`;
  $('curLevel').textContent = `第 ${state.ziFocus+1} 关 · ${LEVELS[state.ziFocus].name}`;
  $('poemInfo').textContent = `已学会 ${Object.keys(state.poems).length} / ${POEMS.length} 首`;
  updateUserBtn();
}
function setLevel(v){ state.level = v === 'auto' ? 'auto' : +v; state.streakOK = 0; save(); refresh(); say(v === 'auto' ? '自动难度，会跟着你一起变厉害！' : `数到${zh(+v)}`); }
function goHome(){ hush(); qid++; show('home'); }
function openMenu(id){
  hush(); qid++;
  if (id === 'poems') renderPoemList();
  if (id === 'levels') renderLevels();
  show(id);
  say({ math:'数学乐园，选一个游戏吧！', chinese:'语文乐园，我们来认字、学古诗吧！', poems:'想学哪一首古诗呢？', levels:'识字闯关，看看你学会了多少字！' }[id] || '');
}
function goBack(){ openMenu(PARENT[game] || 'home'); }

// =====================================================
// 奖励：星星 → 精灵球 → 宝可梦（收服新伙伴 / 进化 / 闪光）
// =====================================================
const monName = (i, s) => POKE[i].st[s][1];
const maxStage = i => POKE[i].st.length - 1;
function monHTML(i, sOver){
  const st = state.mons[i] || { s:0 }, s = sOver ?? st.s, n = POKE[i].st.length;
  const cls = POKE[i].L ? 'legend' : (s === 0 || n === 1 ? 's0' : (s === n-1 ? 's2' : 's1'));
  return `<span class="mon-e ${cls} ${st.sh && sOver === undefined ? 'shiny' : ''}"><img class="pkimg" src="img/p${i}.jpg" alt="${POKE[i].st[s][1]}"></span>`;
}
const ballHTML = (cls='') => `<span class="pb ${cls}"></span>`;
function hatch(){
  state.hatched++;
  const owned = Object.keys(state.mons).map(Number);
  const unowned = POKE.map((_,i)=>i).filter(i=>!state.mons[i]);
  const evolvable = owned.filter(i=>state.mons[i].s < maxStage(i));
  if (unowned.length && (!evolvable.length || Math.random() < 0.6)){
    const i = pick(unowned.slice(0, 3)); state.mons[i] = { s:0 }; return { i, type:'new' };
  }
  if (evolvable.length){ const i = pick(evolvable); state.mons[i].s++; return { i, type:'evolve' }; }
  const shinyable = owned.filter(i=>!state.mons[i].sh);
  if (shinyable.length){ const i = pick(shinyable); state.mons[i].sh = 1; return { i, type:'shiny' }; }
  state.medals++; return { i: pick(owned), type:'medal' };
}
// 收服 / 进化 动画
function showHatch(r, opt={}){
  const i = r.i, s = state.mons[i].s, name = monName(i, s);
  const T = (ms, f) => setTimeout(f, ms);
  $('mName').textContent = ''; $('mBtn').style.visibility = 'hidden'; $('modal').classList.add('show');
  const done = (text) => { $('mBig').innerHTML = monHTML(i); $('mName').textContent = text; $('mBtn').style.visibility = 'visible'; confetti(); sGood(); say(text, false); };
  const ballCls = opt.daily ? 'master' : '';
  if (r.type === 'new'){
    if (opt.battle){
      $('mTop').textContent = '去吧，精灵球！'; $('mBig').innerHTML = ballHTML('shakeBall ' + ballCls);
      say('去吧，精灵球！', false); [300,800,1300].forEach(t=>T(t, ()=>tone(260, .1, 0, 'square')));
      T(1900, ()=>done(`抓到啦！${name}加入了你的队伍！`));
    } else {
      $('mTop').textContent = opt.daily ? '🎁 今日任务完成！奖励一个大师球！' : '🌿 草丛里有动静……';
      $('mBig').innerHTML = monHTML(i);
      say(`${opt.daily ? '今日任务完成！' : ''}野生的${name}出现了！`, false);
      T(1600, ()=>{ $('mTop').textContent = '去吧，精灵球！'; $('mBig').innerHTML = ballHTML('shakeBall ' + ballCls); [200,700,1200].forEach(t=>T(t, ()=>tone(260, .1, 0, 'square'))); });
      T(3400, ()=>done(`抓到啦！${name}加入了你的队伍！`));
    }
  } else if (r.type === 'evolve'){
    const old = monName(i, s-1);
    $('mTop').textContent = opt.daily ? '🎁 今日任务完成！' : '咦？';
    $('mBig').innerHTML = `<span class="evo">${monHTML(i, s-1)}</span>`;
    say(`咦？${old}的样子……`, false);
    [0,400,800,1200,1600].forEach(t=>T(t, ()=>tone(400 + t/2, .15, 0, 'triangle')));
    T(2200, ()=>{ $('mTop').textContent = '✨ 进化啦！'; done(`恭喜！${old}进化成了${name}！`); });
  } else if (r.type === 'shiny'){
    $('mTop').textContent = '✨ 闪闪发光……'; $('mBig').innerHTML = `<span class="evo">${monHTML(i)}</span>`;
    T(1600, ()=>done(`${name}变成了闪光宝可梦！`));
  } else {
    $('mTop').textContent = '🏆'; done(`所有宝可梦都满级啦！获得金牌 🏅 ×${state.medals}`);
  }
}
function closeModal(){ $('modal').classList.remove('show'); next(); }

// 每答对一题：计入今日任务（完成时奖励一个大师球）
let dailyJust = false;
function countCorrect(){
  dayRec().c++; (state.stat[game] = state.stat[game] || { c:0, w:0 }).c++;
  const d = daily(); d.n++;
  if (!d.done && d.n >= DAILY_GOAL){
    d.done = true; dailyJust = true;
    state.streak = state.lastDone === dayKey(-1) ? state.streak + 1 : 1;
    state.lastDone = dayKey();
    state.egg += eggCost();
    toast('🎁 今日任务完成！');
  }
}
let battleCatch = null;
function award(n=1, wait=3000){
  locked = true; sGood(); confetti();
  const my = qid;
  state.stars += n; state.egg += n;
  countCorrect(); save(); refresh();
  setTimeout(()=>{
    if (my !== qid || !$('game').classList.contains('active')) return;
    if (battleCatch !== null){ const i = battleCatch; battleCatch = null; save(); refresh(); showHatch({ i, type:'new' }, { battle:true }); return; }
    if (state.egg >= eggCost()){ state.egg -= eggCost(); const r = hatch(); const daily = dailyJust; dailyJust = false; save(); refresh(); showHatch(r, { daily }); }
    else next();
  }, wait);
}
function markWrong(){ dayRec().w++; (state.stat[game] = state.stat[game] || { c:0, w:0 }).w++; save(); }

// =====================================================
// 题目流程
// =====================================================
function startGame(type){ game = type; show('game'); next(); }
function next(){
  locked = false; countN = 0; after = null; qid++; firstTry = true; wrongsQ = 0;
  $('options').innerHTML = '';
  ({ add:qAdd, sub:qSub, odd:qOdd, jump:qJump, cave:qCave, share:qShare, pair:qPair, ten:qTen, ultraMath:qUltraMath,
     hear:qHear, pic:qPic, mem:qMem, ultraZi:qUltraZi, poem:qPoem, battle:qBattle })[game]();
}
const isZiQ = () => game === 'hear' || game === 'pic' || game === 'ultraZi' || (game === 'battle' && bType === 'zi');
function answer(btn, val){
  if (locked || btn.disabled) return;
  if (val === ans){
    locked = true; btn.classList.add('right');
    if (PARENT[game] === 'math' || (game === 'battle' && bType !== 'zi')) adapt();
    if (isZiQ()) ziResult(ans, firstTry);
    const r = after ? after() : null;
    if (r === 'continue'){ sDing(); return; }
    award();
  } else {
    btn.classList.add('wrong'); btn.disabled = true; sBad(); markWrong();
    if (firstTry && isZiQ()) ziWrong(ans);
    firstTry = false; wrongsQ++;
    if (game === 'battle'){ battleHit(); return; }
    say(PARENT[game] === 'math' ? pick(['再数一数哦！','差一点点，再试试！','没关系，再想想！']) : pick(['不是这个哦，再试试！','差一点点，再看看！']), false);
  }
}
// 自动难度：连续答对 4 题变难，一题错 2 次变简单
function adapt(){
  if (state.level !== 'auto') return;
  if (wrongsQ === 0){
    state.streakOK++;
    if (state.streakOK >= 4 && state.autoMax < 20){ state.autoMax++; state.streakOK = 0; toast(`💪 变难一点点！现在数到 ${state.autoMax}`); }
  } else {
    state.streakOK = 0;
    if (wrongsQ >= 2 && state.autoMax > 5){ state.autoMax--; toast('🙂 换简单一点的题'); }
  }
  save();
}

function items(emoji, n, cols){
  cols = cols || Math.min(n, n > 10 ? 10 : 5);
  let h = `<div class="group ${n>10?'many':''}" style="grid-template-columns:repeat(${Math.max(cols,1)},1fr)">`;
  for (let i=0;i<n;i++) h += `<div class="item" onclick="tapCount(this)">${typeof emoji==='function'?emoji(i):emoji}</div>`;
  return h + '</div>';
}
function tapCount(el){
  if (el.classList.contains('counted')) return;
  countN++; el.dataset.n = countN; el.classList.add('counted','pop'); sTap(); say(zh(countN), false);
}
function numberOptions(correct, min, max){
  const s = new Set([correct]); let guard = 0;
  while (s.size < 3 && guard++ < 60){ const v = correct + pick([-2,-1,1,2]); if (v>=min && v<=max) s.add(v); }
  let k = 1; while (s.size < 3){ if (!s.has(correct+k) ) s.add(correct+k); k++; }
  return shuffle([...s]);
}
function renderOptions(list, wide, cls){
  $('options').innerHTML = '';
  list.forEach(o=>{
    const b = document.createElement('button');
    b.className = 'btn opt' + (wide?' wide':'') + (cls?' '+cls:'');
    b.innerHTML = o.label ?? o;
    b.onclick = () => answer(b, o.value ?? o);
    $('options').appendChild(b);
  });
}

// =====================================================
// 数学游戏
// =====================================================
function qAdd(){
  $('gtitle').textContent = '🥚 恐龙蛋孵化';
  const max = M(), a = rand(1, max-1), b = rand(1, max-a);
  ans = a + b;
  $('stage').innerHTML = `
    <div class="eq">${items('🥚',a)}<div class="op">+</div>${items('🥚',b).replace('class="group','class="group g2')}</div>
    <div class="formula">${a} + ${b} = <span class="q" id="qmark">?</span></div>
    <div class="hint">👆 点一点恐龙蛋，一起数一数</div>`;
  renderOptions(numberOptions(ans, 1, max));
  after = () => {
    $('qmark').textContent = ans;
    document.querySelectorAll('#stage .item').forEach((e,i)=>setTimeout(()=>{ e.textContent = pick(DINOS); e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }, i*90));
    say(`哇，对啦！${zh(a)}加${zh(b)}，等于${zh(ans)}！小恐龙都孵出来啦！`);
  };
  say(`这里有${zhm(a)}个恐龙蛋，又来了${zhm(b)}个恐龙蛋。一共有几个蛋呢？`);
}

function qSub(){
  $('gtitle').textContent = '🦖 贪吃小恐龙';
  const max = M(), a = rand(2, max), b = rand(1, a-1);
  ans = a - b;
  const fruit = pick(['🍎','🍓','🍌','🍉','🍇','🥕']);
  $('stage').innerHTML = `
    <div class="eq"><span class="dino" id="dino">🦖</span>${items(fruit,a)}</div>
    <div class="formula">${a} − ${b} = <span class="q" id="qmark">?</span></div>
    <div class="hint">👆 数一数还剩下几个（打叉的被吃掉啦）</div>`;
  renderOptions(numberOptions(ans, 0, max));
  say(`小恐龙有${zhm(a)}个水果，啊呜，它吃掉了${zhm(b)}个。还剩几个呢？`);
  const my = qid;
  setTimeout(()=>{
    if (my !== qid) return;
    $('dino').classList.add('chomp');
    [...document.querySelectorAll('#stage .item')].slice(a-b).forEach((e,i)=>setTimeout(()=>{ e.classList.add('eaten'); tone(300,.1,0,'square'); }, 300 + i*300));
  }, 2600);
  after = () => { $('qmark').textContent = ans; say(`真棒！${zh(a)}减${zh(b)}，等于${zh(ans)}！`); };
}

let oddN = 0, oddEmoji = '';
function qOdd(){
  $('gtitle').textContent = '🐉 宝可梦找朋友';
  const max = M() <= 5 ? 6 : (M() <= 10 ? 12 : 20);
  oddN = rand(1, max); oddEmoji = pick(PALS);
  ans = oddN % 2 === 0 ? 'even' : 'odd';
  $('stage').innerHTML = `
    <div class="bigNum">${oddN}</div>
    <div id="oddArea">${items(oddEmoji, oddN)}</div>
    <div class="formula" style="font-size:40px" id="oddText"><b>${oddN}</b> 是单数还是双数？</div>
    <button class="btn helper" onclick="makePairs()">🤝 让它们两个两个手拉手</button>`;
  renderOptions([{ label:'👫<br>双数（偶数）', value:'even' }, { label:'🧍<br>单数（奇数）', value:'odd' }], true);
  say(`${zh(oddN)}，有${zhm(oddN)}个宝可梦。${zh(oddN)}是单数还是双数？`);
  after = () => { makePairs(true); say(ans==='even' ? `答对啦！${zh(oddN)}是双数，每个宝可梦都有好朋友！` : `答对啦！${zh(oddN)}是单数，有一个宝可梦落单了。`); };
}
function makePairs(silent){
  let h = '<div class="pairs">';
  for (let i=0;i+1<oddN;i+=2) h += `<div class="pair"><span class="item">${oddEmoji}</span><span class="item">${oddEmoji}</span></div>`;
  if (oddN % 2) h += `<div class="pair alone"><span class="item">${oddEmoji}</span><small>没有朋友😢</small></div>`;
  $('oddArea').innerHTML = h + '</div>';
  $('oddText').innerHTML = `<b>${oddN}</b> 是${oddN%2 ? '单数（奇数）' : '双数（偶数）'}`;
  if (!silent) say(oddN%2 ? '看！有一个宝可梦落单了！' : '看！每个宝可梦都有好朋友！');
}

function qJump(){
  $('gtitle').textContent = '🦕 跳跳龙过河';
  const max = M(), plus = Math.random() < .5;
  let a, b;
  if (plus){ a = rand(0, max-1); b = rand(1, Math.min(max > 10 ? 6 : 4, max-a)); ans = a + b; }
  else     { a = rand(1, max);   b = rand(1, Math.min(max > 10 ? 6 : 4, a));     ans = a - b; }
  let stones = '';
  for (let i=0;i<=max;i++) stones += `<div class="stone ${i===a?'start':''}" id="st${i}">${i}</div>`;
  $('stage').innerHTML = `
    <div style="font-size:24px;text-align:center">小恐龙站在 <b style="color:#2563eb">${a}</b> 号石头上，要往${plus?'前 ➡️':'后 ⬅️'}跳 <b style="color:#e11d48">${b}</b> 步</div>
    <div class="lineWrap"><div class="line ${max>10?'many':''}" id="line">${stones}<span class="jumper" id="jumper">🦕</span></div></div>
    <div class="formula">${a} ${plus?'+':'−'} ${b} = <span class="q" id="qmark">?</span></div>
    <button class="btn helper" id="jumpBtn">🐾 跳一跳看看</button>`;
  let pos = a, steps = 0;
  requestAnimationFrame(()=>placeJumper(a));
  $('jumpBtn').onclick = () => { if (steps >= b) return; steps++; pos += plus ? 1 : -1; hopTo(pos); say(zh(steps), false); };
  window.onresize = () => placeJumper(pos);
  renderOptions(numberOptions(ans, 0, max));
  say(`小恐龙站在${zh(a)}号石头上，要往${plus?'前':'后'}跳${zh(b)}步。它会跳到几号石头呢？`);
  after = () => {
    $('qmark').textContent = ans;
    const dir = plus ? 1 : -1;
    const t = setInterval(()=>{ if (pos === ans || !$('jumper')){ clearInterval(t); return; } pos += dir; hopTo(pos); }, 400);
    say(`跳对啦！${zh(a)}${plus?'加':'减'}${zh(b)}，等于${zh(ans)}！`);
  };
}
function placeJumper(n){ const st = $('st'+n), j = $('jumper'); if (st && j) j.style.left = (st.offsetLeft + st.offsetWidth/2) + 'px'; }
function hopTo(n){
  const j = $('jumper'); if (!j) return;
  placeJumper(n); j.classList.remove('hop'); void j.offsetWidth; j.classList.add('hop'); sTap();
  const st = $('st'+n); if (st){ st.classList.add('visited'); st.scrollIntoView({ block:'nearest', inline:'center', behavior:'smooth' }); }
}

function tree(top, l, r){
  const line = x => `<line x1="114" y1="2" x2="${x}" y2="44" stroke="#9ca3af" stroke-width="5" stroke-linecap="round"/>`;
  return `<div class="tree"><div class="tnum top">${top}</div>
    <svg viewBox="0 0 228 46" style="width:228px;height:46px">${line(37)}${line(191)}</svg>
    <div class="row"><div class="tnum">${l}</div><div class="tnum ${r==='?'?'q':''}" id="qmark">${r}</div></div></div>`;
}
function qCave(){
  $('gtitle').textContent = '🕳️ 山洞捉迷藏';
  const top = Math.min(M(), 10);
  const N = rand(Math.min(4, top), top), a = rand(1, N-1);
  ans = N - a;
  const pal = pick(PALS);
  $('stage').innerHTML = `
    ${tree(N, a, '?')}
    <div class="eq">${items(pal, N)}<div class="cave" id="cave"><span class="qq">?</span></div></div>
    <div class="hint">👀 看清楚哦，有几个宝可梦跑进山洞了？</div>`;
  renderOptions(numberOptions(ans, 1, top));
  say(`${zhm(N)}个宝可梦在玩捉迷藏。看，有的跑进山洞啦！外面还剩${zhm(a)}个，山洞里藏着几个呢？`);
  const my = qid;
  setTimeout(()=>{
    if (my !== qid) return;
    [...document.querySelectorAll('#stage .group .item')].slice(a).forEach((e,i)=>setTimeout(()=>{
      e.classList.add('gone'); tone(700 - i*40, .12, 0, 'triangle'); setTimeout(()=>{ e.style.display = 'none'; }, 600);
    }, i*450));
  }, 2400);
  after = () => {
    $('qmark').textContent = ans; $('qmark').classList.remove('q');
    $('cave').innerHTML = Array(ans).fill(`<span class="item">${pal}</span>`).join('');
    say(`找到啦！${zh(N)}可以分成${zh(a)}和${zh(ans)}！`);
  };
}

let shareN = 0, sides = [], found = new Set(), sharePal = '';
function qShare(){
  $('gtitle').textContent = '🍖 恐龙分肉肉';
  const top = Math.min(M(), 10);
  shareN = rand(Math.min(3, top), top);
  sides = Array(shareN).fill('L'); found = new Set();
  sharePal = pick(['🍖','🍗','🥩','🍎','🍓']);
  $('stage').innerHTML = `
    <div style="font-size:24px;text-align:center;margin-bottom:8px">把 <b style="color:#e11d48;font-size:36px">${shareN}</b> 个${sharePal}分给两只恐龙，<br>点一下，它就会跑到另一边！</div>
    <div class="share">
      <div class="side L"><div class="dino">🦖</div><div class="plate" id="plateL"></div><div class="cnt" id="cntL"></div></div>
      <div class="side R"><div class="dino">🦕</div><div class="plate" id="plateR"></div><div class="cnt" id="cntR"></div></div>
    </div>
    <div style="font-size:24px;margin-top:14px">找出所有分法：<b id="foundN">0</b> / ${shareN-1}</div>
    <div class="found" id="found"></div>`;
  renderShare();
  say(`这里有${zhm(shareN)}个好吃的，要分给霸王龙和长脖子龙，每只都要有哦。点一点，找出所有的分法吧！`);
}
function renderShare(){
  ['L','R'].forEach(s=>{ $('plate'+s).innerHTML = sides.map((v,i)=> v===s ? `<span class="item" onclick="flipMeat(${i})">${sharePal}</span>` : '').join(''); });
  const a = sides.filter(v=>v==='L').length;
  $('cntL').textContent = a; $('cntR').textContent = shareN - a;
  let h = '';
  for (let x=1; x<shareN; x++) h += found.has(x) ? `<div class="chip">${shareN} = ${x} + ${shareN-x}</div>` : `<div class="chip empty">${shareN} = ? + ?</div>`;
  $('found').innerHTML = h; $('foundN').textContent = found.size;
}
function flipMeat(i){
  if (locked) return;
  sides[i] = sides[i]==='L' ? 'R' : 'L'; sTap();
  const a = sides.filter(v=>v==='L').length, b = shareN - a;
  const isNew = a>0 && b>0 && !found.has(a);
  if (isNew) found.add(a);
  renderShare();
  if (isNew){
    if (found.size === shareN-1){ say(`太棒了！${zh(shareN)}的所有分法，你都找到啦！`); award(2, 4000); }
    else { sDing(); say(`${zh(shareN)}可以分成${zh(a)}和${zh(b)}！`); }
  } else if (a===0) say('霸王龙没有吃的啦，它要哭了！');
  else if (b===0) say('长脖子龙还没有吃的呢！');
  else say('这个找过啦，换一种分法试试！');
}

let pairSel = null, pairLeft = 0;
function qPair(){
  $('gtitle').textContent = '⚡ 合体宝可梦';
  const N = rand(Math.min(5, M()), M());
  ans = N; pairSel = null;
  const k = M() <= 5 ? 3 : 4; pairLeft = k;
  const nums = [];
  for (let i=0;i<k;i++){ const a = rand(1, N-1); nums.push(a, N-a); }
  const cols = k === 3 ? 3 : 4;
  $('stage').innerHTML = `
    <div class="target">⚡ 两张卡合起来是 <b>${N}</b></div>
    <div class="pcards" style="grid-template-columns:repeat(${cols},1fr)">${shuffle(nums).map(n=>`<div class="pcard" data-n="${n}" data-pal="${pick(PALS)}" onclick="tapCard(this)"><div class="num">${n}</div><div class="dots">${'●'.repeat(Math.min(n,10))}${n>10?'<br>'+'●'.repeat(n-10):''}</div></div>`).join('')}</div>
    <div class="hint">👆 先点一张，再点一张，合起来是 ${N} 就能合体！</div>`;
  say(`找一找，哪两张卡片合起来是${zh(N)}？找对了，宝可梦就会合体！`);
}
function tapCard(el){
  if (locked) return;
  if (pairSel === el){ el.classList.remove('sel'); pairSel = null; return; }
  sTap();
  if (!pairSel){ pairSel = el; el.classList.add('sel'); say(zh(+el.dataset.n), false); return; }
  const first = pairSel, a = +first.dataset.n, b = +el.dataset.n;
  pairSel = null; first.classList.remove('sel');
  if (a + b === ans){
    el.dataset.pal = first.dataset.pal;
    first.classList.add('done'); el.classList.add('done'); pairLeft--;
    if (pairLeft === 0){ say(`${zh(a)}和${zh(b)}合起来是${zh(ans)}！全部合体成功啦！`); award(1, 3500); }
    else { sDing(); say(`合体！${zh(a)}和${zh(b)}合起来是${zh(ans)}！`); }
  } else {
    [first, el].forEach(c=>{ c.classList.remove('bad'); void c.offsetWidth; c.classList.add('bad'); });
    sBad(); markWrong(); say(`${zh(a)}和${zh(b)}合起来是${zh(a+b)}，不是${zh(ans)}哦，再找找！`);
  }
}

// 凑十魔法：数到 12 以下练“几和几凑成 10”；更高练进位加法（两步）
function frame(filled, emoji){
  let h = '<div class="frame">';
  for (let i=0;i<10;i++) h += `<div class="cell ${i<filled?'':'empty'}" id="cell${i}">${i<filled?emoji:''}</div>`;
  return h + '</div>';
}
function qTen(){
  $('gtitle').textContent = '🔟 凑十魔法';
  const max = M();
  if (max < 12 || Math.random() < .3){
    const a = rand(1, 9); ans = 10 - a;
    $('stage').innerHTML = `${frame(a, '🥚')}
      <div class="formula">${a} + <span class="q" id="qmark">?</span> = 10</div>
      <div class="hint">空格子里还要放几个蛋，才能凑满 10 个？</div>`;
    renderOptions(numberOptions(ans, 1, 9));
    say(`有${zhm(a)}个蛋，还要几个，才能凑满十个呢？`);
    after = () => {
      $('qmark').textContent = ans;
      for (let i=a;i<10;i++) setTimeout(()=>{ const c = $('cell'+i); if (c){ c.textContent = '🐣'; c.classList.remove('empty'); c.classList.add('pop'); } }, (i-a)*150);
      say(`对啦！${zh(a)}和${zh(ans)}凑成十！`);
    };
    return;
  }
  const a = rand(6, 9), b = rand(11-a, Math.min(9, max-a)), need = 10 - a, rest = b - need;
  ans = need;
  $('stage').innerHTML = `
    <div class="eq">${frame(a, '🥚')}<div class="op">+</div>${items('🐣', b, 5)}</div>
    <div class="formula" id="tenF">${a} + ${b} = ?</div>
    <div class="hint" id="tenH">第一步：${a} 还差几个凑成 10？</div>`;
  renderOptions(numberOptions(need, 1, 9));
  say(`${zh(a)}加${zh(b)}，我们用凑十魔法！第一步：${zh(a)}还差几个，凑成十？`);
  after = () => {
    const my = qid;
    const chicks = [...document.querySelectorAll('#stage .group .item')];
    chicks.slice(0, need).forEach((e,k)=>setTimeout(()=>{ e.classList.add('gone'); const c = $('cell'+(a+k)); if (c){ c.textContent = '🐣'; c.classList.remove('empty'); c.classList.add('pop'); } }, k*300));
    say(`对！${zh(a)}还差${zh(need)}凑成十。从${zh(b)}里拿${zh(need)}个过来，变成十！`);
    setTimeout(()=>{
      if (my !== qid) return;
      chicks.slice(0, need).forEach(e=>e.style.display = 'none');
      ans = a + b; locked = false; firstTry = true; wrongsQ = 0;
      $('tenF').innerHTML = `10 + ${rest} = <span class="q" id="qmark">?</span>`;
      $('tenH').textContent = `第二步：10 加上剩下的 ${rest} 个，是多少？`;
      renderOptions(numberOptions(a+b, 10, 20));
      say(`第二步：十加${zh(rest)}，等于几？`);
      after = () => { $('tenF').textContent = `${a} + ${b} = ${a+b}`; say(`太棒了！${zh(a)}加${zh(b)}等于${zh(a+b)}！`); };
    }, 2400 + need*300);
    return 'continue';
  };
}

// =====================================================
// 语文：识字（间隔复习）
// =====================================================
// 记录：state.zi[字] = [熟练度0-5, 下次复习时间, 答错次数]
const BOX_MS = [0, 3*60e3, 20*3600e3, 3*86400e3, 7*86400e3, 15*86400e3];
const zhIntro = c => `${c[0]}，${c[1]}的${c[0]}`;
const box = ch => (state.zi[ch] || [0])[0];
function ziResult(ch, ok){
  const r = state.zi[ch] || [0, 0, 0];
  if (ok){ r[0] = Math.min(5, r[0]+1); r[1] = Date.now() + BOX_MS[r[0]]; }
  else   { r[0] = 0; r[1] = Date.now() + 60e3; }
  state.zi[ch] = r; checkZiLevel(); save();
}
function ziWrong(ch){ const r = state.zi[ch] || [0, Date.now(), 0]; r[2] = (r[2]||0) + 1; state.zi[ch] = r; save(); }
function checkZiLevel(){
  if (state.ziLevel >= LEVELS.length-1) return;
  const ok = LEVELS[state.ziLevel].chars.filter(c=>box(c[0]) >= 2).length;
  if (ok >= 16){
    const b = BADGES[state.ziLevel];
    state.ziLevel++; state.ziFocus = state.ziLevel;
    toast(`🏅 获得${b[0]}！解锁第 ${state.ziLevel+1} 关`);
    setTimeout(()=>say(`太厉害了！你获得了${b[0]}！`, false), 2800);
  }
}
const unlockedZi = () => LEVELS.slice(0, state.ziLevel+1).flatMap(l=>l.chars);
function pickZi(filter = ()=>true){
  const now = Date.now();
  const pool = unlockedZi().filter(filter);
  const rec = c => state.zi[c[0]];
  const due = pool.filter(c=>rec(c) && rec(c)[1] <= now).sort((x,y)=>rec(x)[0]-rec(y)[0]);
  const fresh = LEVELS[state.ziFocus].chars.filter(filter).filter(c=>!rec(c));
  const freshAny = fresh.length ? fresh : pool.filter(c=>!rec(c));
  const learning = pool.filter(c=>rec(c) && rec(c)[0] < 2);
  if (due.length && (Math.random() < 0.65 || !freshAny.length)) return pick(due.slice(0, 4));
  if (freshAny.length && learning.length < 6) return freshAny[0];
  if (due.length) return pick(due.slice(0, 4));
  if (learning.length) return pick(learning);
  return pick(pool.length ? pool : ALLZI.filter(filter));
}
function charOptions(correct, n=3, avoid='', pool=null){
  const src = (pool || ALLZI.map(c=>c[0])).filter(c=>c !== correct && !avoid.includes(c));
  const extra = ALLZI.map(c=>c[0]).filter(c=>c !== correct && !avoid.includes(c));
  const pickFrom = shuffle([...new Set(src.length >= n-1 ? src : src.concat(extra))]);
  return shuffle([correct, ...pickFrom.slice(0, n-1)]);
}
const ziPool = () => unlockedZi().map(c=>c[0]);

function qHear(){
  $('gtitle').textContent = `👂 听音找字 · 第${state.ziFocus+1}关`;
  const c = pickZi(); ans = c[0];
  const isNew = !state.zi[c[0]];
  $('stage').innerHTML = isNew ? `
      <div class="newTag">🆕 新字宝宝</div>
      <div class="tzg bigzi">${c[0]}</div>
      <div class="bigEmoji small" id="reveal">${c[2]}</div>
      <div class="word hz" id="word">${c[1]}</div>
      <div class="hint">认识新朋友！在下面找到它</div>`
    : `
      <div class="bigEmoji" id="reveal" onclick="repeatVoice()" style="cursor:pointer">🔊</div>
      <div id="word" class="word hz"></div>
      <div class="hint">听一听，是哪个字？听不清就点 🔊</div>`;
  renderOptions(charOptions(ans, 3, '', ziPool()), false, 'tzg');
  say(isNew ? `认识一个新字：${zhIntro(c)}。在下面找到“${c[0]}”字吧！` : `${zhIntro(c)}。哪个是“${c[0]}”字？`);
  after = () => { $('reveal').textContent = c[2] || '✅'; $('word').textContent = c[1]; say(`对啦！这是${zhIntro(c)}！`); };
}
function qPic(){
  $('gtitle').textContent = '🖼️ 看图找字';
  const c = pickZi(x=>x[2]); ans = c[0];
  $('stage').innerHTML = `
    <div class="bigEmoji">${c[2]}</div>
    <div id="word" class="word hz">${c[1].replace(c[0], '<span style="border-bottom:5px solid #e11d48">？</span>')}</div>
    <div class="hint">看看图片，下面哪个字宝宝是它？</div>`;
  renderOptions(charOptions(ans, 3, c[1], ziPool()), false, 'tzg');
  say(`看看图片，这是${c[1]}。哪个是“${c[0]}”字呢？`);
  after = () => { $('word').textContent = c[1]; say(`对啦！${zhIntro(c)}！`); };
}

let memFirst = null, memLeft = 0, memBusy = false;
function qMem(){
  $('gtitle').textContent = '🥚 字宝宝翻翻乐';
  const k = M() <= 5 ? 3 : 4;
  let pool = unlockedZi().filter(c=>c[2]);
  if (pool.length < k) pool = ALLZI.filter(c=>c[2]);
  const learned = shuffle(pool.filter(c=>state.zi[c[0]]));
  const picks = learned.concat(shuffle(pool.filter(c=>!state.zi[c[0]]))).slice(0, k);
  memFirst = null; memLeft = k; memBusy = false;
  const cards = shuffle(picks.flatMap(c=>[[c[0],'zi'],[c[0],'pic']]));
  $('stage').innerHTML = `
    <div class="mgrid" style="grid-template-columns:repeat(${k===3?3:4},1fr)">${cards.map(([z,t])=>
      `<div class="mcard" data-c="${z}" data-t="${t}" onclick="flipMem(this)"><span class="back">🥚</span><span class="front ${t==='zi'?'hz':''}">${t==='zi'?z:CH[z][2]}</span></div>`).join('')}</div>
    <div class="hint">翻开恐龙蛋，把字和它的图片配成一对！</div>`;
  say('翻开恐龙蛋，把字宝宝和它的图片，配成一对吧！');
}
function flipMem(el){
  if (memBusy || locked || el.classList.contains('open')) return;
  el.classList.add('open'); sTap();
  const c = CH[el.dataset.c];
  say(el.dataset.t === 'zi' ? c[0] : c[1], false);
  if (!memFirst){ memFirst = el; return; }
  const f = memFirst; memFirst = null;
  if (f.dataset.c === el.dataset.c){
    f.classList.add('matched'); el.classList.add('matched'); memLeft--;
    if (memLeft === 0){ setTimeout(()=>say(`${zhIntro(c)}！全部配对成功啦！`, false), 400); award(1, 3500); }
    else { sDing(); setTimeout(()=>say(`配对成功！${zhIntro(c)}！`, false), 500); }
  } else {
    memBusy = true;
    setTimeout(()=>{ f.classList.remove('open'); el.classList.remove('open'); memBusy = false; }, 1200);
  }
}

function renderLevels(){
  const total = ALLZI.length;
  const mastered = ALLZI.filter(c=>box(c[0]) >= 3).length, learning = ALLZI.filter(c=>state.zi[c[0]] && box(c[0]) < 3).length;
  $('ziSummary').textContent = `🟩 学会 ${mastered} 个 · 🟨 正在学 ${learning} 个 · 一共 ${total} 个字`;
  $('levelList').innerHTML = LEVELS.map((l,i)=>{
    const lockedL = i > state.ziLevel;
    const ok = l.chars.filter(c=>box(c[0]) >= 2).length;
    return `<div class="card lvl-card c${(i%8)+1} ${lockedL?'locked':''} ${i===state.ziFocus?'focus':''}" onclick="${lockedL ? "say('这一关还没解锁，先把前面的字学会吧！')" : `chooseLevel(${i})`}">
      ${lockedL ? '<span class="badge">🔒</span>' : (i < state.ziLevel || ok >= 16 ? `<span class="badge">${badgeHTML(i)}</span>` : '')}
      <h2>第 ${i+1} 关 · ${l.name}</h2>
      <p>学会 ${ok} / ${l.chars.length} · 过关奖励：${BADGES[i][0]}</p>
      <div class="zis">${l.chars.map(c=>`<span class="zi b${state.zi[c[0]] ? Math.max(1, box(c[0])) : 0}">${c[0]}</span>`).join('')}</div>
    </div>`;
  }).join('');
}
function chooseLevel(i){ state.ziFocus = i; save(); startGame('hear'); }

// =====================================================
// 语文：古诗
// =====================================================
let poemIdx = 0, poemStep = -1;
function renderPoemList(){
  let h = '', g = 0;
  POEMS.forEach((p,i)=>{
    if (p.g !== g){ g = p.g; h += `<div class="section">${g===1 ? '⭐ 入门：短短的五言诗' : '⭐⭐ 进阶：七言诗'}</div>`; }
    h += `<div class="card c${(i%8)+1}" onclick="openPoem(${i})">${state.poems[p.title] ? '<span class="badge">🏅</span>' : ''}
      <div class="icon">${p.pic}</div><h2 class="hz">${p.title}</h2><p>${p.dyn} · ${p.author}</p></div>`;
  });
  $('poemList').innerHTML = h;
}
function openPoem(i){ poemIdx = i; poemStep = -1; game = 'poem'; show('game'); next(); }
function poemHTML(p, mode){
  return `<div class="poemPic">${p.pic}</div><div class="ptitle hz">${p.title}</div><div class="pauthor">${p.dyn} · ${p.author}</div>
    <div class="poem hz">${p.lines.map((l,i)=>{
      let txt = l, cls = '';
      if (mode !== 'learn'){
        if (i === mode){ const k = l.indexOf(p.keys[i]); txt = l.slice(0,k) + `<span class="blank" id="blank">？</span>` + l.slice(k+1); }
        else if (i > mode) cls = 'dim';
      }
      return `<div class="pline ${cls}" id="pl${i}" onclick="readLine(${i})">${txt}</div>`;
    }).join('')}</div>`;
}
const plain = s => s.replace(/，/g, '');
function hl(i){ document.querySelectorAll('.pline').forEach((e,j)=>e.classList.toggle('reading', j===i)); }
function readLine(i){ hl(i); say(plain(POEMS[poemIdx].lines[i]), false, ()=>hl(-1), 0.8); }
function readPoem(){
  const p = POEMS[poemIdx], my = qid;
  const line = i => { if (my !== qid) return; if (i >= p.lines.length){ hl(-1); return; } hl(i); say(plain(p.lines[i]), false, ()=>setTimeout(()=>line(i+1), 250), 0.8); };
  hl(-1);
  say(`${p.title}，${p.dyn}，${p.author}`, true, ()=>setTimeout(()=>line(0), 300), 0.85);
}
function qPoem(){
  const p = POEMS[poemIdx];
  if (poemStep < 0){
    $('gtitle').textContent = '📜 ' + p.title;
    $('stage').innerHTML = poemHTML(p, 'learn') + `
      <div style="display:flex;gap:14px;flex-wrap:wrap;justify-content:center">
        <button class="btn helper" onclick="readPoem()">▶ 读给我听</button>
        <button class="btn helper" style="background:#fbbf24" onclick="poemStep=0;next()">🎮 填字挑战</button>
      </div>
      <div class="hint">👆 点一句诗，就会读这一句</div>`;
    readPoem(); return;
  }
  if (poemStep >= p.lines.length){
    state.poems[p.title] = true; save(); refresh();
    $('gtitle').textContent = '🏅 学会啦！';
    $('stage').innerHTML = `<div style="font-size:34px;font-weight:bold;color:#e11d48;text-align:center">🎉 你学会了《${p.title}》！🎉</div>` + poemHTML(p, 'learn') + `
      <div style="display:flex;gap:14px;flex-wrap:wrap;justify-content:center">
        <button class="btn helper" onclick="readPoem()">▶ 再读一遍</button>
        <button class="btn helper" style="background:#fbbf24" onclick="openMenu('poems')">📚 换一首</button>
      </div>`;
    confetti(); readPoem(); return;
  }
  const line = p.lines[poemStep], key = p.keys[poemStep];
  ans = key;
  $('gtitle').textContent = `📜 ${p.title}（${poemStep+1}/${p.lines.length}）`;
  $('stage').innerHTML = poemHTML(p, poemStep) + `<div class="hint">听一听，这一句缺了哪个字？</div>`;
  hl(poemStep);
  renderOptions(charOptions(key, 3, line), false, 'tzg');
  say(`听一听：${plain(line)}。缺了哪个字呢？`, true, null, 0.85);
  after = () => { const b = $('blank'); b.textContent = key; b.classList.add('filled'); say(`对啦！${plain(line)}！`, false, null, 0.85); poemStep++; };
}

// =====================================================
// 宝可梦对战：答对就攻击，打败野生宝可梦就能收服它
// =====================================================
let foe = -1, foeHP = 0, foeMax = 5, myHP = 3, bType = '', partner = null;
function bestPartner(){
  const owned = Object.keys(state.mons).map(Number);
  if (!owned.length) return { i:0, s:1, mine:false };
  owned.sort((a,b)=> state.mons[b].s - state.mons[a].s || a - b);
  return { i: owned[0], s: state.mons[owned[0]].s, mine:true };
}
function qBattle(){
  if (foe < 0 || foeHP <= 0) startBattle();
  else renderArena();
  battleQuestion(foeHP === foeMax ? `野生的${monName(foe,0)}出现了！答对题目，${monName(partner.i, partner.s)}就会发动攻击！` : '');
}
function startBattle(){
  const unowned = POKE.map((_,i)=>i).filter(i=>!state.mons[i]);
  const normal = unowned.filter(i=>!POKE[i].L);
  const legendOK = Object.keys(state.mons).length >= 20;   // 收服 20 只以后才会遇到传说宝可梦
  const pool = normal.length ? (legendOK && Math.random() < .25 && unowned.some(i=>POKE[i].L) ? unowned.filter(i=>POKE[i].L) : normal.slice(0, 6)) : (unowned.length ? unowned : POKE.map((_,i)=>i));
  foe = pick(pool);
  foeMax = POKE[foe].L ? 7 : 4 + Math.min(2, Math.floor(Object.keys(state.mons).length / 10));
  foeHP = foeMax; myHP = 3; partner = bestPartner();
  renderArena();
}
function renderArena(){
  partner = partner || bestPartner();
  const f = POKE[foe], pName = monName(partner.i, partner.s);
  $('gtitle').textContent = '⚔️ 宝可梦对战';
  $('stage').innerHTML = `
    <div class="arena">
      <div class="side-foe">
        <div class="hpbox"><b>${f.L ? '传说的' : '野生的'} ${monName(foe,0)}</b> <span class="type" style="background:${TYPES[f.t][0]}">${f.t}</span>
          <div class="hp"><i id="foeHp" style="width:${foeHP/foeMax*100}%"></i></div></div>
        <div class="pk" id="foeE"><img class="pkimg" src="img/p${foe}.jpg" alt="${monName(foe,0)}"></div>
      </div>
      <div class="side-me">
        <div class="pk" id="meE"><span class="flip">${partner.mine ? monHTML(partner.i) : `<img class="pkimg" src="img/p${partner.i}.jpg" alt="${pName}">`}</span></div>
        <div class="hpbox"><b>${partner.mine ? '我的' : '借来的'} ${pName}</b> <span class="type" style="background:${TYPES[POKE[partner.i].t][0]}">${POKE[partner.i].t}</span>
          <div class="hearts" id="hearts">${'❤️'.repeat(myHP)}${'🤍'.repeat(3-myHP)}</div></div>
      </div>
    </div>
    <div id="bq" style="width:100%;display:flex;flex-direction:column;align-items:center"></div>`;
}
const dots = n => `<span class="bdot">${'●'.repeat(n)}</span>`;
function battleQuestion(prefix=''){
  locked = false; firstTry = true; wrongsQ = 0;
  const box = $('bq');
  bType = pick(['add','sub','odd','zi','zi']);
  let q = '';
  const max = M();
  if (bType === 'add'){
    const a = rand(1, max-1), b = rand(1, max-a); ans = a + b;
    box.innerHTML = `<div class="formula">${a} + ${b} = <span class="q">?</span></div>${max<=10 ? `<div class="hint">${dots(a)} + ${dots(b)}</div>` : ''}`;
    renderOptions(numberOptions(ans, 1, max)); q = `${zh(a)}加${zh(b)}，等于几？`;
  } else if (bType === 'sub'){
    const a = rand(2, max), b = rand(1, a-1); ans = a - b;
    box.innerHTML = `<div class="formula">${a} − ${b} = <span class="q">?</span></div>${max<=10 ? `<div class="hint">${dots(a)}，拿走 ${b} 个</div>` : ''}`;
    renderOptions(numberOptions(ans, 0, max)); q = `${zh(a)}减${zh(b)}，等于几？`;
  } else if (bType === 'odd'){
    const n = rand(1, max <= 10 ? 12 : 20); ans = n % 2 ? 'odd' : 'even';
    box.innerHTML = `<div style="font-size:24px;margin:6px">${n} 个精灵球：</div><div>${'<span class="pb" style="font-size:34px;margin:2px"></span>'.repeat(n)}</div>`;
    renderOptions([{ label:'👫 双数', value:'even' }, { label:'🧍 单数', value:'odd' }], true); q = `${zhm(n)}个精灵球，是单数还是双数？`;
  } else {
    const c = pickZi(); ans = c[0];
    const isNew = !state.zi[c[0]];
    box.innerHTML = isNew ? `<div class="newTag">🆕 新字宝宝</div><div class="tzg bigzi" style="width:120px;height:120px;font-size:90px !important">${c[0]}</div>`
                          : `<div class="bigEmoji small" onclick="repeatVoice()" style="cursor:pointer">🔊</div>`;
    renderOptions(charOptions(ans, 3, '', ziPool()), false, 'tzg');
    q = isNew ? `新字：${zhIntro(c)}。找到“${c[0]}”字！` : `${zhIntro(c)}。哪个是“${c[0]}”字？`;
  }
  say(prefix + q);
  after = () => { battleAttack(); return 'continue'; };
}
function battleAttack(){
  const my = qid, me = $('meE'), fe = $('foeE');
  const pType = POKE[partner.i].t, move = TYPES[pType][1], pName = monName(partner.i, partner.s);
  me.classList.add('atk');
  setTimeout(()=>{ fe.classList.add('hit'); tone(150, .25, 0, 'sawtooth'); tone(90, .3, .1, 'square'); }, 300);
  foeHP--; if (foeHP > 0){ countCorrect(); save(); }
  setTimeout(()=>{ const hp = $('foeHp'); if (hp){ hp.style.width = (foeHP/foeMax*100) + '%'; if (foeHP/foeMax <= .3) hp.style.background = '#ef4444'; else if (foeHP/foeMax <= .6) hp.style.background = '#f59e0b'; } }, 400);
  say(foeHP > 0 ? `${pName}，使用${move}！` : `${pName}，使用${move}！打败了${monName(foe,0)}！`, false);
  setTimeout(()=>{
    if (my !== qid || !$('foeE')) return;
    me.classList.remove('atk'); fe.classList.remove('hit');
    if (foeHP > 0){ battleQuestion(); return; }
    fe.classList.add('faint');
    if (!state.mons[foe]) { state.mons[foe] = { s:0 }; battleCatch = foe; }
    award(3, 2200);
  }, 1500);
}
function battleHit(){
  const me = $('meE'), fe = $('foeE'); if (!me) return;
  fe.classList.add('atk2'); setTimeout(()=>{ me.classList.add('hit'); tone(200, .2, 0, 'square'); }, 250);
  setTimeout(()=>{ me.classList.remove('hit'); fe.classList.remove('atk2'); }, 900);
  myHP--;
  const h = () => { const el = $('hearts'); if (el) el.textContent = '❤️'.repeat(myHP) + '🤍'.repeat(3-myHP); };
  h();
  if (myHP <= 0){
    say(`${monName(partner.i, partner.s)}累了！别担心，宝可梦中心帮你恢复体力！再想一想哦。`, false);
    setTimeout(()=>{ myHP = 3; h(); sDing(); }, 1800);
  } else say(`${monName(foe,0)}反击了！再想一想哦！`, false);
}

// =====================================================
// 奥特曼打怪兽（数学填缺数 + 语文识字光线）
// =====================================================
const ULTRAS = [['u0','奥特曼'],['u1','迪迦奥特曼'],['u2','赛罗奥特曼']];
const KAIJUS = [['u3','钳子小怪兽'],['u4','角角小怪兽']];
function fireBeam(){
  const b = $('ubeam'), k = $('ukaiju'); if (!b || !k) return;
  b.classList.add('fire');
  [0,120,240].forEach(t=>setTimeout(()=>tone(700+t*2, .12, 0, 'sawtooth'), t));
  setTimeout(()=>{ k.classList.add('hit'); }, 220);
  setTimeout(()=>{ k.classList.add('faint'); }, 650);
}
function qUltraMath(){
  $('gtitle').textContent = '🦸 奥特曼打怪兽';
  const max = Math.min(M(), 10), total = rand(Math.min(4, max), max), a = rand(1, total-1);
  ans = total - a;
  const plus = Math.random() < .6, u = pick(ULTRAS), k = pick(KAIJUS);
  $('stage').innerHTML = `
    <div class="uarena">
      <div><img class="pkimg" src="img/${u[0]}.jpg" alt="${u[1]}"></div>
      <div class="beam" id="ubeam"></div>
      <div id="ukaiju"><img class="pkimg" src="img/${k[0]}.jpg" alt="${k[1]}"></div>
    </div>
    <div class="formula">${plus ? `${a} + <span class="q" id="qmark">?</span> = ${total}` : `${total} − <span class="q" id="qmark">?</span> = ${a}`}</div>
    <div class="hint">${'⚡'.repeat(a)} + ${'❓'.repeat(ans)} = ${total} 格能量</div>`;
  renderOptions(numberOptions(ans, 1, total));
  say(plus ? `${k[1]}来了！奥特曼已经有${zhm(a)}格能量，要凑够${zh(total)}格才能发射光线，还要充几格能量？`
           : `${k[1]}有${zh(total)}格护盾，打掉几格以后，还剩${zhm(a)}格呢？`);
  after = () => {
    $('qmark').textContent = ans; fireBeam();
    say(`咻！${u[1]}发射光线！${plus ? `${zh(a)}加${zh(ans)}等于${zh(total)}` : `${zh(total)}减${zh(ans)}等于${zh(a)}`}，打败${k[1]}啦！`);
  };
}
function qUltraZi(){
  $('gtitle').textContent = `🦸 奥特曼识字光线 · 第${state.ziFocus+1}关`;
  const c = pickZi(); ans = c[0];
  const isNew = !state.zi[c[0]], u = pick(ULTRAS), k = pick(KAIJUS);
  $('stage').innerHTML = `
    <div class="uarena">
      <div><img class="pkimg" src="img/${u[0]}.jpg" alt="${u[1]}"></div>
      <div class="beam" id="ubeam"></div>
      <div id="ukaiju"><img class="pkimg" src="img/${k[0]}.jpg" alt="${k[1]}"></div>
    </div>
    ${isNew ? `<div class="newTag">🆕 新字宝宝</div><div class="tzg bigzi" style="width:120px;height:120px;font-size:90px !important">${c[0]}</div><div class="word hz" id="word" style="font-size:40px">${c[1]}</div>`
            : `<div class="bigEmoji small" id="reveal" onclick="repeatVoice()" style="cursor:pointer">🔊</div><div id="word" class="word hz" style="font-size:44px"></div>`}
    <div class="hint">点中正确的字，${u[1]}就会发射光线打败${k[1]}！</div>`;
  renderOptions(charOptions(ans, 3, '', ziPool()), false, 'tzg');
  say(isNew ? `${k[1]}带着新字来了：${zhIntro(c)}！点中“${c[0]}”字，发射光线！` : `${k[1]}来了！听一听：${zhIntro(c)}。哪个是“${c[0]}”字？`);
  after = () => {
    fireBeam();
    if ($('reveal')) $('reveal').textContent = c[2] || '✨';
    $('word').textContent = c[1];
    say(`光线命中！这是${zhIntro(c)}，${k[1]}被打败啦！`);
  };
}

// =====================================================
// 宝可梦图鉴 + 徽章盒
// =====================================================
function openCollection(){
  const owned = Object.keys(state.mons).length;
  const evo = Object.values(state.mons).reduce((s,m)=>s+m.s, 0), shiny = Object.values(state.mons).filter(m=>m.sh).length;
  const badges = BADGES.slice(0, state.ziLevel).map((b,i)=>badgeHTML(i)).join('') || '<span style="color:#999">识字闯关每过一关，就能拿到一枚道馆徽章！</span>';
  $('monSummary').innerHTML = `📕 图鉴：已收服 ${owned}/${POKE.length} · 进化 ${evo} 次 · 闪光 ${shiny} ${state.medals ? '· 🏅×'+state.medals : ''}<br>
    <span style="font-size:16px;color:#666">再攒 ${Math.max(0, eggCost()-state.egg)} 颗星 ⭐ 就能扔一个精灵球 · 每天完成任务送大师球</span>
    <div style="margin-top:8px">🏅 徽章盒：${badges}</div>`;
  $('collection').innerHTML = POKE.map((p,i)=>{
    const st = state.mons[i], no = '#' + String(i+1).padStart(3,'0');
    const type = `<span class="type" style="background:${TYPES[p.t][0]}">${p.t}</span>`;
    return st
      ? `<div class="mon" onclick="say('${monName(i, st.s)}，${p.t}属性')"><div class="no">${no}</div><span class="e">${monHTML(i)}</span><div class="n">${monName(i, st.s)}</div>
          <div class="lv">${type} ${'●'.repeat(st.s+1)}${'○'.repeat(maxStage(i)-st.s)}${st.sh?' ✨':''}</div></div>`
      : `<div class="mon locked"><div class="no">${no}</div><span class="e"><img class="pkimg" src="img/p${i}.jpg" alt="?"></span><div class="n">${p.L ? '传说宝可梦' : '？？？'}</div><div class="lv">&nbsp;</div></div>`;
  }).join('');
  show('collect');
  say(owned ? `你已经收服了${zhm(owned)}只宝可梦啦！` : '快去答题，扔出精灵球吧！');
}
const badgeHTML = i => `<span class="badgeIcon" title="${BADGES[i][0]}" style="background:${BADGES[i][2]}">${BADGES[i][1]}</span>`;

// =====================================================
// 家长中心
// =====================================================
let gateAns = 0;
function openGate(){
  const a = rand(6, 9), b = rand(6, 9); gateAns = a * b;
  $('gateQ').textContent = `${a} × ${b} = ?`; $('gateIn').value = '';
  $('gateModal').classList.add('show'); setTimeout(()=>$('gateIn').focus(), 100);
  say('请爸爸妈妈来回答', false);
}
function checkGate(){
  if (+$('gateIn').value === gateAns){ $('gateModal').classList.remove('show'); hush(); renderParent(); show('parent'); }
  else { $('gateIn').value = ''; $('gateIn').style.borderColor = '#ef4444'; }
}
function renderParent(){
  const t = dayRec(), days7 = [...Array(7)].map((_,i)=>{ const k = dayKey(i-6); return { k, ...(state.days[k] || { m:0, c:0, w:0 }) }; });
  const maxM = Math.max(5, ...days7.map(d=>d.m));
  const total = ALLZI.length, mastered = ALLZI.filter(c=>box(c[0]) >= 3).length, learning = ALLZI.filter(c=>state.zi[c[0]] && box(c[0]) < 3).length;
  const wrongs = Object.entries(state.zi).filter(([c,r])=>r[2] > 0 && CH[c]).sort((a,b)=>b[1][2]-a[1][2]).slice(0, 15);
  const allDays = Object.values(state.days), totalMin = allDays.reduce((s,d)=>s+d.m, 0);
  const statRows = Object.keys(GNAMES).filter(g=>state.stat[g]).map(g=>{ const s = state.stat[g]; const pct = Math.round(s.c / Math.max(1, s.c+s.w) * 100); return `<tr><td>${GNAMES[g]}</td><td>${s.c}</td><td>${s.w}</td><td>${pct}%</td></tr>`; }).join('');
  const lvBtn = (v, label) => `<button class="btn sbtn ${String(state.level)===String(v)?'on':''}" onclick="setLevel(${typeof v==='string'?`'${v}'`:v});renderParent()">${label}</button>`;
  const restBtn = (v) => `<button class="btn sbtn ${state.restMin===v?'on':''}" onclick="state.restMin=${v};save();renderParent()">${v ? v+' 分钟' : '关闭'}</button>`;
  $('parentBody').innerHTML = `
    <div class="panel"><h3>📅 今天</h3><div class="kpis">
      <div class="kpi"><b>${Math.round(t.m)}</b>分钟</div><div class="kpi"><b>${t.c}</b>答对</div><div class="kpi"><b>${t.w}</b>答错</div>
      <div class="kpi"><b>${state.streak}</b>连续完成任务天数</div><div class="kpi"><b>${Math.round(totalMin)}</b>累计分钟</div></div></div>
    <div class="panel"><h3>📊 最近 7 天（学习分钟）</h3><div class="chart">${days7.map(d=>`<div class="col"><span>${Math.round(d.m)}</span><i style="height:${d.m/maxM*100}%"></i><span>${d.k.slice(5)}</span></div>`).join('')}</div></div>
    <div class="panel"><h3>🔤 识字</h3><div class="kpis">
      <div class="kpi"><b>${mastered}</b>学会（复习过多次）</div><div class="kpi"><b>${learning}</b>正在学</div><div class="kpi"><b>${total-mastered-learning}</b>还没学</div>
      <div class="kpi"><b>${state.ziLevel+1}/${LEVELS.length}</b>已解锁关卡</div></div>
      <p>当前学习：第 ${state.ziFocus+1} 关「${LEVELS[state.ziFocus].name}」 <button class="btn sbtn" onclick="openMenu('levels')">查看 / 切换关卡</button>
        <button class="btn sbtn" onclick="if(confirm('把所有关卡都解锁吗？（适合已经认识很多字的孩子）')){state.ziLevel=LEVELS.length-1;save();renderParent()}">解锁全部关卡</button></p>
      <p><b>常错的字</b>（点一下听读音）：<br>${wrongs.length ? wrongs.map(([c,r])=>`<span class="wz" onclick="say('${zhIntro(CH[c])}')"><span>${c}</span><small>错 ${r[2]} 次</small></span>`).join('') : '暂无，太棒了！'}</p></div>
    <div class="panel"><h3>🔢 数学</h3>
      <p>难度：${lvBtn('auto','🤖 自动')}${lvBtn(5,'5 以内')}${lvBtn(10,'10 以内')}${lvBtn(20,'20 以内')} ${state.level==='auto' ? `（自动难度现在是 <b>${state.autoMax} 以内</b>）` : ''}</p>
      <table class="st"><tr><th>游戏</th><th>答对</th><th>答错</th><th>正确率</th></tr>${statRows || '<tr><td colspan="4">还没有记录</td></tr>'}</table></div>
    <div class="panel"><h3>📜 古诗（已学会 ${Object.keys(state.poems).length} / ${POEMS.length}）</h3>
      <p>${POEMS.map(p=>`<span style="display:inline-block;margin:3px 8px;${state.poems[p.title]?'color:#16a34a;font-weight:bold':'color:#aaa'}">${state.poems[p.title]?'✅':'⬜'} ${p.title}</span>`).join('')}</p></div>
    <div class="panel"><h3>⚡ 宝可梦奖励</h3><p>星星 ${state.stars} · 扔出精灵球 ${state.hatched} 次 · 图鉴 ${Object.keys(state.mons).length}/${POKE.length} · 道馆徽章 ${state.ziLevel}/${BADGES.length} · 下一个精灵球需要 ${eggCost()} 颗星（扔得越多，需要的星星越多，最多 10 颗）</p></div>
    <div class="panel"><h3>⚙️ 设置</h3>
      <p>休息提醒（连续玩多久后提醒休息眼睛）：${restBtn(0)}${restBtn(15)}${restBtn(20)}${restBtn(30)}</p>
      <p><button class="btn sbtn" style="background:#fecaca" onclick="if(confirm('确定要清空所有学习记录和宝可梦吗？不能恢复哦！')){localStorage.removeItem('dinoMath');location.reload()}">清空所有进度</button></p></div>`;
}

// =====================================================
// 学习时间 & 休息提醒
// =====================================================
let sessionMin = 0;
setInterval(()=>{
  if (document.hidden || !$('game').classList.contains('active')) return;
  dayRec().m += 0.5; sessionMin += 0.5; save();
  if (state.restMin && sessionMin >= state.restMin){ sessionMin = 0; hush(); $('restModal').classList.add('show'); say('玩了好一会儿啦，让小眼睛休息一下吧！', false); }
}, 30000);

refresh();
syncOnLoad();
