
(() => {
  // ===== 今回の設定 =====
  const MAX_MISS = 5;
  const MATCH_QUESTIONS = 15;    // 1戦の通常問題数
  const DAY_QUESTIONS = 45;      // 1日分＝15問×3戦
  const PROGRESS_KEY = 'samurai_sub_boss_v1';
  const WRONG_LOG_KEY = 'hikizan_boss_wrong_log_v1';
  const WRONG_LOG_LIMIT = 100;

  // promotion: 3問連続でこの秒数未満なら次へ。
  // hit: この秒数以上、または誤答なら1回被弾。
  const BOSSES = [
    {promotion:5.0, hit:5.0},
    {promotion:4.2, hit:5.0},
    {promotion:3.0, hit:4.2},
    {promotion:1.8, hit:3.0},
    {promotion:1.2, hit:1.8}
  ];

  // 5段階ボス画像（1～5の順）
  const BOSS_IMAGES = [
    'https://i.postimg.cc/fR9Pkw4p/19D4561A-0180-4521-918A-F9BAE3A9BEE0.png',
    'https://i.postimg.cc/kD3bsrsz/29698AAA-1BFA-4A34-8AE7-558DE5B33A6F.png',
    'https://i.postimg.cc/MpwsZgxk/0AD973D7-7595-4C02-A10F-82A638835E94.png',
    'https://i.postimg.cc/gkVD74h3/954DE87F-39B9-459F-958F-0E88FDB2846D.png',
    'https://i.postimg.cc/2Sj4KYrb/06598A36-666A-41A4-8C5D-FF8A884EF67D.png'
  ];
  const ME_IMAGE =
    'https://i.postimg.cc/kML9k4TL/8ED7DC5C-C8E1-4668-8041-12739B5BAA9B.png';

  // 倒したボスの数に対応するCLEAR画像。0体時は既存のCLEAR画像を維持。
  const CLEAR_IMAGES = [
    'https://i.postimg.cc/fWs1hv5L/25766A05-A364-4FE0-BBBA-85CB908E4169.png',
    'https://i.postimg.cc/CKmX12yx/8A2B2BAD-4224-4267-8381-9A898EB32529.png',
    'https://i.postimg.cc/Fsb4vDKt/EFD7803B-1D5D-494C-B656-975DB7703878.png',
    'https://i.postimg.cc/kgjLMZ3k/2022101A-A660-4683-A339-18D0533D03A5.png',
    'https://i.postimg.cc/yxXrMpTK/A4B57701-5AF1-469F-8A0F-26D2BF94B15F.png',
    'https://i.postimg.cc/Z5qDQcBL/5490C874-D706-4856-9A7A-3013B06A176D.png'
  ];

  // 結果画面の画像はゲーム開始時に先読みして表示待ちを減らす。
  const resultImagesCache=new Map();
  function preloadResultImages(){
    const loseUrl=document.querySelector('#ovLose .loseImage').src;
    for(const url of [loseUrl,...CLEAR_IMAGES.slice(1)]){
      if(resultImagesCache.has(url))continue;
      const image=new Image();
      image.decoding='async';
      image.src=url;
      resultImagesCache.set(url,image);
    }
  }

  // ===== ひきざんざむらいの問題定義をそのまま移植 =====
  const LEVELS = {
    '1-1': ['2-1','3-1','4-1','5-1'],
    '1-2': ['3-2','4-2','4-3','5-2','5-3','5-4'],
    '2': ['9-5','8-5','7-5','6-5'],
    '3': Array.from({length:10}, (_,i)=>`${i+1}-${i+1}`),
    '4': ['6-1','7-1','8-1','9-1','7-2','8-2','9-2','8-3','9-3','9-4'],
    '5': ['6-2','6-3','6-4','7-3','7-4','8-4'],
    '6': ['7-6','8-6','8-7','9-6','9-7','9-8'],
    '7': Array.from({length:9}, (_,i)=>`${i+11}-10`),
    '8': ['11-5','12-5','13-5','14-5'],
    '9': (()=>{
      const arr=[];
      for(let a=11;a<=19;a++) for(let b=1;b<=9;b++){
        if(a-b>=10) arr.push(`${a}-${b}`);
      }
      return arr;
    })(),
    '10-1': Array.from({length:5}, (_,i)=>`10-${i+1}`),
    '10-2': Array.from({length:4}, (_,i)=>`10-${i+6}`),
    '11': Array.from({length:14}, (_,i)=>`${i+6}-0`),
    '12': [
      ...Array.from({length:7}, (_,i)=>`${i+11}-8`),
      ...Array.from({length:8}, (_,i)=>`${i+11}-9`)
    ],
    '13': ['11-2','11-3','12-3','11-4','12-4','13-4'],
    '14': [
      ...Array.from({length:5}, (_,i)=>`${i+11}-6`),
      ...Array.from({length:6}, (_,i)=>`${i+11}-7`)
    ]
  };

  // Lv3（同数を引く）／Lv7（-10）／Lv11（-0）は通常出題から除外。
  const FOCUS = ['10-1','10-2','12','13','14']
    .flatMap(lv=>LEVELS[lv]); // 41問：2日ごとに1周
  const OTHER = ['1-1','1-2','2','4','5','6','8','9']
    .flatMap(lv=>LEVELS[lv]); // 85問：4日で1周

  // 元のひきざんざむらいのレベル別「引く順番」を維持する。
  const SUB_PATTERN_BY_LV = {
    '1-1':'common', '1-2':'common',
    '2':'row1_block', '3':'common', '4':'common',
    '5':'row1_all_then_common', '6':'row1_all_then_common',
    '7':'ten_block_first', '8':'row2_block', '9':'ones_row_only',
    '10-1':'ten_block_first', '10-2':'ten_block_first',
    '11':'none', '12':'ten_block_first',
    '13':'row2_block', '14':'ten_block_only'
  };
  const EXPR_LEVEL = {};
  for(const [lv, expressions] of Object.entries(LEVELS)){
    for(const expr of expressions) EXPR_LEVEL[expr]=lv;
  }

  function shuffled(items){
    const arr=[...items];
    for(let i=arr.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [arr[i],arr[j]]=[arr[j],arr[i]];
    }
    return arr;
  }
  // ===== Private account storage and revision-checked cloud sync =====
  const SYNC_KEYS=[PROGRESS_KEY,WRONG_LOG_KEY];
  const SYNC_PREFIX='hikizan-boss:cloud:';
  const config={apiKey:"AIzaSyClX1vzLw0IwXLQdPqXutwUf2LRWK9khyU",authDomain:"learning-games-52903.firebaseapp.com",projectId:"learning-games-52903",storageBucket:"learning-games-52903.firebasestorage.app",messagingSenderId:"549307980261",appId:"1:549307980261:web:ce91736f108649539df70c"};
  let sdk=null,auth=null,db=null,account=null,ready=false,action=false,timer=0,starting=false;
  const el=id=>document.getElementById(id);
  const cacheKey=uid=>SYNC_PREFIX+uid;
  function clean(v){
    if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid save');
    const x={};
    for(const k of SYNC_KEYS)if(Object.prototype.hasOwnProperty.call(v,k)){
      if(typeof v[k]!=='string')throw Error('Invalid value');
      JSON.parse(v[k]);x[k]=v[k];
    }
    return x;
  }
  function guest(){const x={};for(const k of SYNC_KEYS){try{const v=localStorage.getItem(k);if(v!==null)x[k]=v;}catch(_){}}return x;}
  function readCache(uid){try{const x=JSON.parse(localStorage.getItem(cacheKey(uid))||'null');return x&&Number.isInteger(x.rev)&&x.rev>=0?{rev:x.rev,dirty:!!x.dirty,values:clean(x.values)}:null;}catch(_){return null;}}
  function persist(a){try{localStorage.setItem(cacheKey(a.uid),JSON.stringify({rev:a.rev,dirty:a.dirty,values:a.values}));a.localError=false;}catch(e){a.localError=true;console.warn(e);}}
  const learningStorage={
    getItem(k){return account?(account.values[k]??null):localStorage.getItem(k);},
    setItem(k,v){
      const a=account;
      if(!a){localStorage.setItem(k,v);return;}
      if(!a.ready)throw Error('Cloud data not ready');
      if(a.values[k]===v)return;
      a.values[k]=v;a.dirty=true;a.seq++;persist(a);
      if(!a.conflict){clearTimeout(timer);timer=setTimeout(flush,300);}
      syncUI();
    }
  };
  function syncUI(){
    const a=account;
    el('sync-account').textContent=a?(a.email||'Googleアカウントでログイン中'):'同じGoogleアカウントで学習記録を引き継げます。';
    el('sync-status').textContent=!ready?'接続確認中…':!a?(sdk?'未ログイン・この端末に保存':'クラウド接続不可・この端末に保存'):a.conflict?'別端末と記録が異なります。バックアップしてクラウドの記録を読み込んでください。':a.loading?'記録を確認中…':a.localError?'端末への保存に失敗しました。':a.error?'同期に失敗しました。今すぐ同期を押してください。':!a.ready?'学習記録を読み込み中…':a.dirty||a.flushing?'クラウドに保存中…':'✓ クラウド同期済み';
    el('sync-login').hidden=!!a;el('sync-login').disabled=!ready||!sdk||action;
    el('sync-logout').hidden=!a;el('sync-logout').disabled=action||!!a?.flushing||!!a?.loading;
    el('sync-retry').hidden=!a;el('sync-retry').disabled=action||!!a?.loading||!!a?.flushing||!!a?.conflict;
    el('sync-recover').hidden=!a?.conflict;el('sync-recover').disabled=action||!!a?.flushing;
    el('sync-backup').disabled=!ready||action||!!a?.loading;
  }
  const docRef=a=>sdk.doc(db,'users',a.uid,'apps','hikizan-boss');
  function decode(snap){const d=snap.data();if(!d||!Number.isInteger(d.rev)||d.rev<1||typeof d.payload!=='string')throw Error('Invalid cloud record');return {rev:d.rev,values:clean(JSON.parse(d.payload))};}
  function hasProgress(v){
    try{const p=JSON.parse(v[PROGRESS_KEY]||'null');return !!(p&&(p.cursor||p.dayIndex||p.bestBoss||Object.keys(p.weak||{}).length)||JSON.parse(v[WRONG_LOG_KEY]||'[]').length);}catch(_){return true;}
  }
  async function load(a){
    if(a!==account||a.loading||a.flushing)return false;
    a.loading=true;a.error=false;syncUI();
    try{
      const s=await sdk.getDocFromServer(docRef(a));if(a!==account)return false;
      if(s.exists()){
        const remote=decode(s);
        if(a.dirty&&a.rev!==remote.rev){a.conflict=true;a.ready=true;return false;}
        if(!a.dirty){a.values=remote.values;a.rev=remote.rev;}
      }else if(a.rev!==0){a.conflict=true;a.ready=true;return false;}
      else if(!a.dirty){
        const g=guest();
        if(!a.cached&&hasProgress(g)&&confirm('この端末の学習記録を引き継ぎますか？\nキャンセルすると新しい記録で開始します。元の記録は端末に残ります。'))a.values=g;
        a.dirty=true;a.seq++;
      }
      a.ready=true;a.cached=true;plan=loadPlan();savePlan();persist(a);return true;
    }catch(e){a.error=true;console.warn(e);return false;}
    finally{a.loading=false;if(a===account)syncUI();}
  }
  async function flush(){
    const a=account;if(!a)return true;if(a.flushing)return a.flushing;if(!a.ready||a.conflict)return false;if(!a.dirty)return !a.error;
    clearTimeout(timer);a.error=false;
    a.flushing=(async()=>{
      try{
        while(a===account&&a.dirty&&!a.conflict){
          const rev=a.rev,seq=a.seq,payload=JSON.stringify(a.values);
          if(new TextEncoder().encode(payload).length>900000)throw Error('Record too large');
          const next=await sdk.runTransaction(db,async tx=>{
            const ref=docRef(a),s=await tx.get(ref),actual=s.exists()?decode(s).rev:0;
            if(actual!==rev)throw Error('boss-sync-conflict');
            tx.set(ref,{rev:rev+1,payload,updatedAt:sdk.serverTimestamp()});return rev+1;
          });
          if(a!==account)return false;a.rev=next;a.dirty=a.seq!==seq;persist(a);
        }
        return !a.conflict;
      }catch(e){if(e.message==='boss-sync-conflict')a.conflict=true;else a.error=true;persist(a);console.warn(e);return false;}
    })();
    syncUI();try{return await a.flushing;}finally{a.flushing=null;if(a===account)syncUI();}
  }
  async function syncNow(){
    const a=account;if(!a)return ready;if(a.conflict||a.loading)return false;
    if(a.flushing)await a.flushing;if(a!==account||a.conflict)return false;
    if(!a.ready||!a.dirty){if(!await load(a))return false;}
    if(a!==account)return false;if(a.dirty&&!await flush())return false;return !a.error&&!a.conflict;
  }
  async function authState(user){
    if(ready&&account&&user?.uid===account.uid){action=false;syncUI();return;}
    clearTimeout(timer);
    if(state.inGame||starting)showHome();
    if(!user){account=null;ready=true;action=false;plan=loadPlan();savePlan();syncUI();return;}
    const cached=readCache(user.uid);
    const a={uid:user.uid,email:user.email,values:cached?.values||{},rev:cached?.rev||0,dirty:!!cached?.dirty,cached:!!cached,seq:0,ready:false,loading:false,error:false,localError:false,conflict:false,flushing:null};
    account=a;ready=true;syncUI();
    if(await load(a)&&a.dirty)await flush();if(a===account){action=false;syncUI();}
  }
  function backup(values){
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify({app:'hikizan-boss',version:1,values},null,2)],{type:'application/json'}));
    a.href=url;a.download='hikizan-boss-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function openSync(){closeMenu();el('sync-panel').classList.remove('hidden');syncUI();}
  async function launch(restart=false){
    if(starting||state.inGame||action)return;
    if(!ready){alert('接続確認中です。ログイン・同期をご確認ください。');return;}
    resumeAudio();
    const a=account;starting=true;
    try{
      if(a&&!await syncNow()){openSync();alert('同期を確認してください。');return;}
      if(a!==account)return;
      if(restart)resetAll();else showBattle();
    }finally{starting=false;}
  }
  async function initSync(){
    syncUI();
    el('menu-sync').onclick=openSync;el('sync-close').onclick=()=>el('sync-panel').classList.add('hidden');
    el('sync-login').onclick=async()=>{
      if(!sdk||!ready||action||state.inGame||starting)return;action=true;syncUI();
      try{await sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider());}
      catch(e){action=false;syncUI();alert('Googleログインに失敗しました。Safariのポップアップ設定をご確認ください。\n'+(e.code||''));}
    };
    el('sync-retry').onclick=async()=>{if(action||state.inGame||starting)return;action=true;syncUI();try{await syncNow();}finally{action=false;syncUI();}};
    el('sync-logout').onclick=async()=>{
      if(!account||action||state.inGame||starting||!confirm('ログアウトしますか？ 学習記録はクラウドに残ります。'))return;action=true;syncUI();
      try{if(!await syncNow()){alert('記録を保護するため同期後にログアウトしてください。');return;}await sdk.signOut(auth);}catch(e){alert('ログアウトに失敗しました。');}finally{action=false;syncUI();}
    };
    el('sync-backup').onclick=()=>backup(account?account.values:guest());
    el('sync-recover').onclick=async()=>{
      const a=account;if(!a?.conflict||action||state.inGame||starting)return;
      if(!confirm('端末の未同期記録をバックアップし、クラウドに合わせますか？ 自動統合はされません。'))return;action=true;syncUI();
      try{
        const s=await sdk.getDocFromServer(docRef(a));if(a!==account)return;const r=s.exists()?decode(s):{rev:0,values:{}};
        localStorage.setItem(cacheKey(a.uid)+':conflict:'+Date.now(),JSON.stringify(a.values));backup(a.values);
        a.values=r.values;a.rev=r.rev;a.dirty=!s.exists();a.conflict=false;a.ready=true;a.error=false;a.seq++;plan=loadPlan();savePlan();persist(a);if(a.dirty)await flush();
      }catch(e){console.warn(e);alert('記録の保護のため読み込みを中止しました。');}finally{action=false;syncUI();}
    };
    try{
      const root='https://www.gstatic.com/firebasejs/12.11.0/';
      const [app,authLib,storeLib]=await Promise.all([import(root+'firebase-app.js'),import(root+'firebase-auth.js'),import(root+'firebase-firestore.js')]);
      sdk={...authLib,...storeLib};const instance=app.initializeApp(config);auth=sdk.getAuth(instance);db=sdk.getFirestore(instance);
      sdk.onAuthStateChanged(auth,u=>authState(u).catch(e=>{console.warn(e);ready=true;action=false;syncUI();}),e=>{console.warn(e);sdk=null;ready=true;syncUI();});
    }catch(e){console.warn(e);sdk=null;ready=true;syncUI();}
  }
  window.addEventListener('online',()=>{if(account?.dirty)flush();else if(account&&!state.inGame&&!starting&&!action)syncNow();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&account&&!state.inGame&&!starting&&!action&&!account.conflict)syncNow();});

  function readJSON(key, fallback){
    try{
      const x=JSON.parse(learningStorage.getItem(key));
      return x===null ? fallback : x;
    }catch(_){return fallback;}
  }
  function store(key, value){
    try{learningStorage.setItem(key,JSON.stringify(value));}catch(_){}
  }
  function parseExpr(expr){
    const match=String(expr).match(/^(\d+)-(\d+)$/);
    if(!match) return null;
    const a=Number(match[1]), b=Number(match[2]);
    return {expr, a, b, ans:a-b};
  }

  // ===== 4日分の出題順を保存 =====
  // 重点：20+21問を2周、その他：22+21+21+21問を1周、弱点：3+3+4+3問。
  function makeFourDayPlan(weak={}){
    const first=shuffled(FOCUS);
    const second=shuffled(FOCUS);
    const other=shuffled(OTHER);
    const focusParts=[first.slice(0,20),first.slice(20),second.slice(0,20),second.slice(20)];
    const otherParts=[other.slice(0,22),other.slice(22,43),other.slice(43,64),other.slice(64)];
    const bonusCounts=[3,3,4,3];
    const days=[];

    for(let d=0;d<4;d++){
      const base=[...focusParts[d],...otherParts[d]];
      const used=new Set(base);
      const candidates=shuffled(FOCUS.filter(q=>!used.has(q)));
      // 直近の誤答数・所要時間を優先。未記録はランダム。
      const bonus=candidates.sort((x,y)=>{
        const score=q=>{
          const h=weak[q]||{};
          const avg=h.count ? h.timeSum/h.count : 0;
          return (h.wrong||0)*10 + avg/1000;
        };
        return score(y)-score(x);
      }).slice(0,bonusCounts[d]);
      days.push(shuffled([...base,...bonus]));
    }
    return {version:1,days,dayIndex:0,cursor:0,dayWrong:[],weak};
  }

  function loadPlan(){
    const saved=readJSON(PROGRESS_KEY,null);
    if(saved && saved.version===1 && Array.isArray(saved.days) &&
       saved.days.length===4 && saved.days.every(day=>day.length===45) &&
       Number.isInteger(saved.dayIndex) && saved.dayIndex>=0 && saved.dayIndex<4 &&
       Number.isInteger(saved.cursor) && saved.cursor>=0 && saved.cursor<=45){
      saved.dayWrong=Array.isArray(saved.dayWrong) ? saved.dayWrong : [];
      saved.weak=saved.weak||{};
      return saved;
    }
    return makeFourDayPlan();
  }
  let plan=loadPlan();
  function savePlan(){store(PROGRESS_KEY,plan);}
  function recordPerformance(expr, sec, wrong){
    const hist=plan.weak[expr] || {count:0,timeSum:0,wrong:0};
    hist.count++;
    if(Number.isFinite(sec)) hist.timeSum+=sec*1000;
    if(wrong) hist.wrong++;
    plan.weak[expr]=hist;
  }
  function markDayWrong(expr){
    if(!plan.dayWrong.includes(expr)) plan.dayWrong.push(expr);
  }
  function nextDay(){
    if(plan.dayIndex===3){
      // 4日分終了 → 次の4日サイクルへ。弱点履歴は引き継ぐ。
      plan=makeFourDayPlan(plan.weak);
    }else{
      plan.dayIndex++;
      plan.cursor=0;
      plan.dayWrong=[];
    }
    savePlan();
  }

  // ===== 元の画面切替・記録コピー =====
  const homeShell=document.getElementById('home-shell');
  const battleShell=document.getElementById('battle-shell');
  const btnStart=document.getElementById('btn-start');
  const menu=document.getElementById('nav-menu');
  const hamburger=document.getElementById('hamburgerBtn');
  const battleHamburger=document.getElementById('battleHamburgerBtn');
  const battleMenu=document.getElementById('battle-nav-menu');
  const clearImage=document.getElementById('clearImage');
  const resultLine=document.getElementById('resultLine');
  const elements={
    arena:document.getElementById('arena'),
    enemyChar:document.getElementById('enemyChar'),
    enemyImg:document.getElementById('enemyImg'),
    meImg:document.getElementById('meImg'),
    enemyHp:document.getElementById('enemyHp'),
    meHp:document.getElementById('meHp'),
    bossLevel:document.getElementById('bossLevelLabel'),
    bossTime:document.getElementById('bossTimeLabel'),
    eqCard:document.getElementById('eqCard'),
    eqText:document.getElementById('eqText'),
    retryGrid:document.getElementById('grid25'),
    ovWin:document.getElementById('ovWin'),
    ovLose:document.getElementById('ovLose')
  };
  elements.meImg.src=ME_IMAGE;
  elements.enemyImg.src=BOSS_IMAGES[0];

  let sessionToken=0;
  const state={
    inGame:false, input:'', justJudged:false,
    stage:0, streak:0, miss:0, normalCount:0,
    current:null, mode:'normal', resumeMode:'normal',
    pendingLoss:false, reviewIndex:0, finalMastered:false
  };
  let startedAt=0;
  let frame=0;
  let accepting=false;
  function delay(fn,ms=420){
    const token=sessionToken;
    setTimeout(()=>{if(token===sessionToken)fn();},ms);
  }

  function closeBattleMenu(){
    battleMenu.classList.remove('open');
    battleMenu.setAttribute('aria-hidden','true');
    battleHamburger.setAttribute('aria-expanded','false');
  }
  function closeMenu(){
    menu.classList.remove('open');
    menu.setAttribute('aria-hidden','true');
    closeBattleMenu();
  }
  function showHome(){
    sessionToken++;
    state.inGame=false;
    accepting=false;
    cancelAnimationFrame(frame);
    document.body.classList.add('is-home');
    homeShell.classList.remove('hidden');
    battleShell.classList.add('hidden');
    closeMenu();
    stopBgm();
  }
  function showBattle(){
    preloadResultImages();
    document.body.classList.remove('is-home');
    homeShell.classList.add('hidden');
    battleShell.classList.remove('hidden');
    closeMenu();
    resetAll();
  }
  hamburger.addEventListener('click',()=>{
    if(menu.classList.contains('open')) closeMenu();
    else {menu.classList.add('open');menu.setAttribute('aria-hidden','false');}
  });
  menu.addEventListener('click',e=>{if(e.target===menu)closeMenu();});
  battleHamburger.addEventListener('click',()=>{
    const open=battleMenu.classList.toggle('open');
    battleMenu.setAttribute('aria-hidden',String(!open));
    battleHamburger.setAttribute('aria-expanded',String(open));
  });
  battleMenu.addEventListener('click',e=>{
    if(e.target===battleMenu)closeBattleMenu();
  });
  document.getElementById('battle-menu-home').addEventListener('click',()=>{
    closeBattleMenu();
    showHome();
  });
  document.getElementById('menu-home').addEventListener('click',()=>{
    closeMenu();
    showHome();
  });
  btnStart.addEventListener('click',()=>launch(false));

  function wrongLogsToTsv(logs){
    const clean=x=>String(x??'').replace(/\t/g,' ').replace(/\r?\n/g,' ');
    const rows=[['日付','モード','問題','間違った答え','種類']];
    for(const r of logs) rows.push([r.date,r.mode,r.problem,r.wrongAnswer,r.type]);
    return rows.map(a=>a.map(clean).join('\t')).join('\n');
  }
  function logWrong(expr, answer, type){
    const d=new Date(), pad=x=>String(x).padStart(2,'0');
    const date=`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    const logs=readJSON(WRONG_LOG_KEY,[]);
    if(!Array.isArray(logs)) return;
    logs.unshift({date,mode:'ボス戦',problem:expr,wrongAnswer:String(answer),type});
    store(WRONG_LOG_KEY,logs.slice(0,WRONG_LOG_LIMIT));
  }
  async function copyLog(){
    const logs=readJSON(WRONG_LOG_KEY,[]);
    if(!Array.isArray(logs) || !logs.length){alert('まだ間違い記録がないよ');return;}
    const text=wrongLogsToTsv(logs);
    try{
      if(navigator.clipboard && window.isSecureContext){
        await navigator.clipboard.writeText(text);
      }else{
        const ta=document.createElement('textarea');
        ta.value=text;document.body.appendChild(ta);ta.select();
        document.execCommand('copy');ta.remove();
      }
      alert(`${logs.length}件コピーしたよ`);
    }catch(_){alert('コピーに失敗したよ。もう一回ためしてみて');}
  }
  document.getElementById('btnCopyWrongLog').addEventListener('click',copyLog);

  // ===== 元のBGM・ファンファーレ・効果音を維持 =====
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  const actx=AudioCtx ? new AudioCtx() : null;
  const BGM_URL='https://otologic.jp/sounds/bgm/pre/GB-RPG-A13-1(Battle2).mp3';
  const FANFARE_URL='https://otologic.jp/sounds/bgm/pre/GB-RPG-B14-1(Victory).mp3';
  let bgmAudio=null;
  let fanfareAudio=null;
  function resumeAudio(){
    if(actx && actx.state!=='running') actx.resume().catch(()=>{});
  }
  function startBgm(){
    if(!bgmAudio){
      bgmAudio=new Audio(BGM_URL);
      bgmAudio.loop=true;
      bgmAudio.preload='auto';
      bgmAudio.volume=.6;
    }
    if(!bgmAudio.paused) return;
    bgmAudio.currentTime=0;
    const p=bgmAudio.play();
    if(p && p.catch) p.catch(()=>{});
  }
  function stopBgm(){
    if(bgmAudio){bgmAudio.pause();bgmAudio.currentTime=0;}
  }
  function stopFanfare(){
    if(fanfareAudio){fanfareAudio.pause();fanfareAudio.currentTime=0;}
  }
  function seClear(){
    stopBgm();stopFanfare();
    if(!fanfareAudio){
      fanfareAudio=new Audio(FANFARE_URL);
      fanfareAudio.loop=false;
      fanfareAudio.volume=.9;
    }
    const p=fanfareAudio.play();
    if(p && p.catch) p.catch(()=>{});
    setTimeout(stopFanfare,2500);
  }
  function beep({f=600,t=.06,gain=.06,type='square',noise=false,sweep=0}={}){
    if(!actx)return;
    const now=actx.currentTime;
    const out=actx.createGain();
    out.gain.setValueAtTime(.0001,now);
    out.gain.exponentialRampToValueAtTime(gain,now+.005);
    out.gain.exponentialRampToValueAtTime(.0001,now+t);
    out.connect(actx.destination);
    if(noise){
      const n=Math.max(1,Math.floor(actx.sampleRate*t));
      const buf=actx.createBuffer(1,n,actx.sampleRate);
      const v=buf.getChannelData(0);
      for(let i=0;i<n;i++)v[i]=(Math.random()*2-1)*.8;
      const src=actx.createBufferSource();src.buffer=buf;
      const filter=actx.createBiquadFilter();filter.type='highpass';
      filter.frequency.value=f;
      src.connect(filter);filter.connect(out);src.start(now);return;
    }
    const osc=actx.createOscillator();osc.type=type;
    osc.frequency.setValueAtTime(f,now);
    if(sweep) osc.frequency.exponentialRampToValueAtTime(Math.max(40,f+sweep),now+t);
    osc.connect(out);osc.start(now);osc.stop(now+t);
  }
  function sePress(){beep({noise:true,f:1200,t:.035,gain:.028});}
  function seMiss(){beep({type:'sawtooth',f:180,t:.11,gain:.06,sweep:-40});}

  // 前の試作と同じ短い「ザシュッ」。泡の演出は作らない。
  let slashBuffer=null;
  function seSlash(){
    if(!actx)return;
    const now=actx.currentTime;
    if(!slashBuffer){
      slashBuffer=actx.createBuffer(1,Math.ceil(actx.sampleRate*.22),actx.sampleRate);
      const samples=slashBuffer.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    }
    const whoosh=actx.createBufferSource();whoosh.buffer=slashBuffer;
    const filter=actx.createBiquadFilter();filter.type='bandpass';filter.Q.value=.75;
    filter.frequency.setValueAtTime(3200,now);
    filter.frequency.exponentialRampToValueAtTime(800,now+.17);
    const g=actx.createGain();
    g.gain.setValueAtTime(.0001,now);
    g.gain.exponentialRampToValueAtTime(.23,now+.018);
    g.gain.exponentialRampToValueAtTime(.065,now+.075);
    g.gain.exponentialRampToValueAtTime(.0001,now+.19);
    whoosh.connect(filter);filter.connect(g);g.connect(actx.destination);
    whoosh.start(now);whoosh.stop(now+.20);

    const hitAt=now+.035;
    const impact=actx.createBufferSource();impact.buffer=slashBuffer;
    const hp=actx.createBiquadFilter();hp.type='highpass';hp.frequency.value=900;
    const ig=actx.createGain();
    ig.gain.setValueAtTime(.0001,hitAt);
    ig.gain.exponentialRampToValueAtTime(.16,hitAt+.005);
    ig.gain.exponentialRampToValueAtTime(.0001,hitAt+.07);
    impact.connect(hp);hp.connect(ig);ig.connect(actx.destination);
    impact.start(hitAt);impact.stop(hitAt+.08);

    const blade=actx.createOscillator();blade.type='triangle';
    blade.frequency.setValueAtTime(260,hitAt);
    blade.frequency.exponentialRampToValueAtTime(110,hitAt+.08);
    const bg=actx.createGain();
    bg.gain.setValueAtTime(.0001,hitAt);
    bg.gain.exponentialRampToValueAtTime(.06,hitAt+.005);
    bg.gain.exponentialRampToValueAtTime(.0001,hitAt+.09);
    blade.connect(bg);bg.connect(actx.destination);
    blade.start(hitAt);blade.stop(hitAt+.10);
  }

  // ===== 元のHP・斬撃アニメーション =====
  function setHpColor(fill,ratio){
    fill.style.background=`hsl(${120*Math.max(0,Math.min(1,ratio))},85%,45%)`;
  }
  function setBars(){
    const bossRatio=Math.max(0,(3-state.streak)/3);
    const myRatio=Math.max(0,(MAX_MISS-state.miss)/MAX_MISS);
    elements.enemyHp.style.transform=`scaleX(${bossRatio})`;
    elements.meHp.style.transform=`scaleX(${myRatio})`;
    setHpColor(elements.enemyHp,bossRatio);
    setHpColor(elements.meHp,myRatio);
  }
  function updateBoss(){
    const boss=BOSSES[state.stage];
    elements.enemyImg.src=BOSS_IMAGES[state.stage];
    elements.bossLevel.textContent=`BOSS ${state.stage+1} / 5`;
    elements.bossTime.textContent=`${boss.promotion.toFixed(1)}秒 × 3`;
    setBars();
  }
  function enemyShake(){
    elements.enemyChar.classList.remove('hitShake');
    void elements.enemyChar.offsetWidth;
    elements.enemyChar.classList.add('hitShake');
  }
  function screenHit(){
    elements.arena.classList.remove('shake');
    void elements.arena.offsetWidth;
    elements.arena.classList.add('shake');
    if(navigator.vibrate)navigator.vibrate([55,35,55]);
  }
  function slashEqCard(){
    const card=elements.eqCard,wrap=card.parentElement;
    wrap.querySelectorAll('.slash-piece,.slash-streak').forEach(x=>x.remove());
    const scale=card.style.getPropertyValue('--eqScale')||'1';
    for(const part of ['slash-upper','slash-lower']){
      const piece=card.cloneNode(true);
      piece.removeAttribute('id');
      const text=piece.querySelector('#eqText');
      if(text)text.removeAttribute('id');
      piece.classList.remove('shatter','dangerPulse','slash-source-hidden');
      piece.classList.add('slash-piece',part);
      piece.style.setProperty('--slash-scale',scale);
      piece.style.setProperty('--eqScale','1');
      piece.style.setProperty('--eqOpacity','1');
      piece.style.setProperty('--eqBlur','0px');
      wrap.appendChild(piece);
    }
    const streak=document.createElement('div');
    streak.className='slash-streak';wrap.appendChild(streak);
    card.classList.add('slash-source-hidden');
  }
  function setExpr(){
    if(!state.current) return;
    const answer=state.input===''?'<span class="q">?</span>':state.input;
    elements.eqText.classList.toggle('isLong',state.current.ans>=10);
    elements.eqText.innerHTML=`${state.current.a} − ${state.current.b} = ${answer}`;
  }
  // ===== 元のひきざんざむらいの5×5配置・引く順番・消去処理 =====
  let qToken=0;
  function clamp(n,min,max){ return Math.max(min, Math.min(max,n)); }
  const ROW_COUNT = 5;
  const COL_COUNT = 5;

  function buildGrid(){
    const host = document.getElementById('grid25');
    if(!host) return;
    host.innerHTML = '';
    for(let row=ROW_COUNT; row>=1; row--){
      for(let col=0; col<COL_COUNT; col++){
        const d = document.createElement('div');
        d.className = 'cell';
        d.dataset.row = row;
        d.dataset.col = col;
        host.appendChild(d);
      }
    }
  }
  function resetGrid(){
    const host = document.getElementById('grid25');
    if(!host) return;
    host.querySelectorAll('.cell').forEach(c=> c.innerHTML='');
  }
  function getCell(row, col){
    const host = document.getElementById('grid25');
    if(!host) return null;
    const displayRowFromTop = ROW_COUNT - row;
    const index = displayRowFromTop * COL_COUNT + col;
    return host.children[index] || null;
  }

  function sub_placeDots(A){
    resetGrid();
    const n = clamp(A, 0, ROW_COUNT * COL_COUNT);
    for(let i=0;i<n;i++){
      const row = Math.floor(i / COL_COUNT) + 1; // 段1から
      const col = i % COL_COUNT;
      const cell = getCell(row, col);
      if(!cell) continue;
      const dot = document.createElement('div');
      dot.className = 'dotR'; // 既存CSSの赤丸を流用
      cell.appendChild(dot);
    }
    // 紐
    for(let row=1; row<=ROW_COUNT; row++){
      let cnt=0;
      for(let col=0; col<COL_COUNT; col++){
        const cell = getCell(row,col);
        if(cell && cell.querySelector('.dotR')) cnt++;
      }
      if(cnt === COL_COUNT){
        const first = getCell(row,0);
        if(first){
          const rope = document.createElement('div');
          rope.className = 'rope-line red'; // 既存CSSを流用
          first.appendChild(rope);
        }
      }
    }
  }

  function sub_collectCommon(){
    const list=[];
    for(let row=ROW_COUNT; row>=1; row--){
      for(let col=COL_COUNT-1; col>=0; col--){
        const cell = getCell(row,col);
        const dot = cell ? cell.querySelector('.dotR') : null;
        if(dot) list.push({row,col,dot});
      }
    }
    return list;
  }
  function sub_collectRow(row){
    const list=[];
    for(let col=COL_COUNT-1; col>=0; col--){
      const cell = getCell(row,col);
      const dot = cell ? cell.querySelector('.dotR') : null;
      if(dot) list.push({row,col,dot});
    }
    return list;
  }

  function sub_makeEraseOrder(pattern){
    const common = sub_collectCommon();

    if(pattern === 'common') return common;

    if(pattern === 'row1_block'){
      const row1 = sub_collectRow(1);
      const rest = common.filter(p=>p.row!==1);
      return row1.concat(rest);
    }
    if(pattern === 'row2_block'){
      const row2 = sub_collectRow(2);
      const rest = common.filter(p=>p.row!==2);
      return row2.concat(rest);
    }
    if(pattern === 'row1_all_then_common'){
      const row1 = sub_collectRow(1);
      const rest = common.filter(p=>p.row!==1);
      return row1.concat(rest);
    }
    if(pattern === 'ten_block_first'){
      const row2 = sub_collectRow(2);
      const row1 = sub_collectRow(1);
      const rest = common.filter(p=>p.row!==1 && p.row!==2);
      return row2.concat(row1, rest);
    }
    if(pattern === 'ones_row_only'){
      const ones = common.filter(p=>p.row>=3);
      const rest = common.filter(p=>p.row<3);
      return ones.concat(rest);
    }
    if(pattern === 'ten_block_only'){
      const ten = common.filter(p=>p.row===1 || p.row===2);
      const rest = common.filter(p=>p.row!==1 && p.row!==2);
      return ten.concat(rest);
    }
    if(pattern === 'none'){
      return [];
    }
    return common;
  }

  // ピカッ → 紐を先に消す → 引いた丸を薄いグレーにする（トークンで古いタイマー無効化）
  function sub_flashAndErase(dots, token){
    if(!dots.length) return;
    const rowsToCheck = new Set();

    dots.forEach(dot=>{
      dot.classList.add('flash-erase');
      const cell = dot.parentElement;
      const r = cell && cell.dataset ? parseInt(cell.dataset.row,10) : null;
      if(r) rowsToCheck.add(r);
    });

    const ANIM_MS = 600;

    // 紐だけ先に消す
    setTimeout(()=>{
      if(token !== qToken) return;
      rowsToCheck.forEach(row=>{
        const ropeCell = getCell(row,0);
        if(!ropeCell) return;
        const rope = ropeCell.querySelector('.rope-line.red');
        if(rope) rope.remove();
      });
    }, ANIM_MS * 0.8);

    // 丸は消さず、光る演出のあと薄いグレーで残す。
    setTimeout(()=>{
      if(token !== qToken) return;
      dots.forEach(dot=>{
        if(!dot) return;
        dot.classList.remove('flash-erase');
        dot.classList.add('subtracted');
      });
    }, ANIM_MS + 20);
  }

  function renderSubQuestion(A, B, pattern, showMode, token){
    // showMode互換（枠はそのまま）
    if(showMode === 'none' || showMode === 'gridOnly'){
      resetGrid();
      return;
    }

    sub_placeDots(A);

    if(B<=0) return;

    const order = sub_makeEraseOrder(pattern);
    const targets = order.slice(0, B).map(p=>p.dot).filter(Boolean);

    setTimeout(()=>{
      if(token !== qToken) return;
      sub_flashAndErase(targets, token);
    }, 600);

    if(showMode === 'timedBoth'){
      setTimeout(()=>{
        if(token !== qToken) return;
        resetGrid();
      }, TIMED_BOTH_DURATION_MS);
    }
  }

  function showGuide(on){
    const host=elements.retryGrid;
    host.classList.toggle('hidden',!on);
    host.setAttribute('aria-hidden',String(!on));

    // 前問の丸消しタイマーを無効化する。
    qToken++;
    const token=qToken;
    if(!on || !state.current){
      resetGrid();
      return;
    }

    const lv=EXPR_LEVEL[state.current.expr];
    const pattern=SUB_PATTERN_BY_LV[lv] || 'common';
    renderSubQuestion(
      state.current.a,
      state.current.b,
      pattern,
      'both',
      token
    );
  }
  function prepareCard(){
    cancelAnimationFrame(frame);
    elements.eqCard.parentElement.querySelectorAll('.slash-piece,.slash-streak')
      .forEach(x=>x.remove());
    elements.eqCard.classList.remove('shatter','dangerPulse','slash-source-hidden');
    elements.eqCard.style.setProperty('--eqScale','1');
    elements.eqCard.style.setProperty('--eqOpacity','1');
    elements.eqCard.style.setProperty('--eqBlur','0px');
    state.input='';state.justJudged=false;
    accepting=true;
    setExpr();
    showGuide(state.mode==='guided');
    startedAt=performance.now();
    if(state.mode==='normal')frame=requestAnimationFrame(timerLoop);
  }
  function showProblem(expr,mode='normal'){
    state.current=parseExpr(expr);
    state.mode=mode;
    prepareCard();
  }
  function timerLoop(now){
    if(!state.inGame || state.mode!=='normal' || !accepting)return;
    const duration=BOSSES[state.stage].hit*1000;
    const ratio=Math.max(0,Math.min(1,(now-startedAt)/duration));
    elements.eqCard.style.setProperty('--eqScale',(1+ratio*1.15).toFixed(3));
    elements.eqCard.style.setProperty('--eqOpacity',
      (1-Math.max(0,(ratio-.92)/.08)*.35).toFixed(3));
    elements.eqCard.style.setProperty('--eqBlur',
      (Math.max(0,(ratio-.88)/.12)*3.2).toFixed(2)+'px');
    elements.eqCard.classList.toggle('dangerPulse',ratio>=.82);
    if(ratio>=1){
      onWrong('時間切れ','時間切れ');
      return;
    }
    frame=requestAnimationFrame(timerLoop);
  }

  // ===== 15問／戦の進行 =====
  function nextNormalQuestion(){
    if(!state.inGame)return;
    if(plan.cursor>=DAY_QUESTIONS){
      if(plan.dayWrong.length){beginDayReview();}
      else{nextDay();endWin();}
      return;
    }
    showProblem(plan.days[plan.dayIndex][plan.cursor],'normal');
  }
  function commitNormal(sec,wrong){
    recordPerformance(state.current.expr,sec,wrong);
    plan.cursor++;
    state.normalCount++;
    savePlan();
  }
  function onNormalCorrect(sec){
    accepting=false;cancelAnimationFrame(frame);
    seSlash();slashEqCard();enemyShake();
    commitNormal(sec,false);
    const boss=BOSSES[state.stage];
    if(sec<boss.promotion)state.streak++;
    else state.streak=0;

    if(state.streak>=3){
      if(state.stage<4){
        state.stage++;
        state.streak=0;
      }else{
        state.finalMastered=true;
      }
    }
    updateBoss();
    // 最終問題のみ結果画面への切り替えを早める（通常の斬撃は420ms維持）。
    const isLast=state.normalCount>=MATCH_QUESTIONS || plan.cursor>=DAY_QUESTIONS;
    delay(afterNormal,isLast?260:420);
  }
  function onWrong(answer,type){
    if(!accepting)return;
    accepting=false;cancelAnimationFrame(frame);
    seMiss();
    if(state.mode==='normal'){
      const sec=(performance.now()-startedAt)/1000;
      logWrong(state.current.expr,answer,type);
      markDayWrong(state.current.expr);
      commitNormal(sec,true);
      state.miss++;
      state.streak=0;
      setBars();screenHit();
      if(state.miss>=MAX_MISS)state.pendingLoss=true;
      state.resumeMode='normal';
    }else{
      // 復習での誤答はHPを減らさず、再びマスありへ戻す。
      state.resumeMode=state.mode==='endday'?'endday':state.resumeMode;
    }
    delay(()=>showProblem(state.current.expr,'guided'),420);
  }
  function onReviewCorrect(){
    accepting=false;cancelAnimationFrame(frame);
    seSlash();slashEqCard();
    if(state.mode==='guided'){
      // マスあり正解 → 同じ問題をマスなしで繰り返さず、次へ。
      delay(()=>{
        if(state.resumeMode==='endday')advanceEndDay();
        else afterNormal();
      },420);
      return;
    }
    if(state.mode==='endday'){
      const lastReview=state.reviewIndex+1>=plan.dayWrong.length;
      delay(advanceEndDay,lastReview?260:420);
    }
  }
  function afterNormal(){
    if(!state.inGame)return;
    if(state.pendingLoss){endLose();return;}
    if(plan.cursor>=DAY_QUESTIONS){
      if(plan.dayWrong.length)beginDayReview();
      else{nextDay();endWin();}
    }else if(state.normalCount>=MATCH_QUESTIONS){
      endWin();
    }else{
      nextNormalQuestion();
    }
  }

  // ===== その日の最後の復習（通常45問とは別枠） =====
  function beginDayReview(){
    state.reviewIndex=0;
    state.resumeMode='endday';
    showProblem(plan.dayWrong[0],'endday');
  }
  function advanceEndDay(){
    state.reviewIndex++;
    if(state.reviewIndex>=plan.dayWrong.length){
      nextDay();endWin();
    }else{
      state.resumeMode='endday';
      showProblem(plan.dayWrong[state.reviewIndex],'endday');
    }
  }

  function endWin(){
    // stageは現在対戦中のボス（0始まり）。
    // stage=2なら1・2体目を倒した状態。5体目はfinalMasteredで判定する。
    const defeated=state.finalMastered ? 5 : state.stage;
    const best=plan.bestBoss||0;
    plan.bestBoss=Math.max(best,defeated);
    savePlan();

    clearImage.src=CLEAR_IMAGES[defeated];
    clearImage.alt=defeated>0 ? `CLEAR ${defeated}/5` : 'CLEAR';
    if(defeated===0){
      resultLine.textContent='CLEAR';
      resultLine.classList.remove('hidden');
    }else{
      // 専用のCLEAR画像に文字があるため、上から重複して載せない。
      resultLine.classList.add('hidden');
    }

    state.inGame=false;accepting=false;
    cancelAnimationFrame(frame);
    stopBgm();seClear();
    elements.ovWin.classList.add('show');
  }
  function endLose(){
    document.getElementById('loseRecord').textContent=`BOSS ${state.stage+1} まで とうたつ`;
    state.inGame=false;accepting=false;
    cancelAnimationFrame(frame);
    stopBgm();
    elements.ovLose.classList.add('show');
  }
  function resetAll(){
    sessionToken++;
    elements.ovWin.classList.remove('show');
    elements.ovLose.classList.remove('show');
    state.inGame=true;
    state.input='';state.justJudged=false;
    state.stage=0;state.streak=0;state.miss=0;state.normalCount=0;
    state.pendingLoss=false;state.reviewIndex=0;state.finalMastered=false;
    state.resumeMode='normal';
    updateBoss();startBgm();
    if(plan.cursor>=DAY_QUESTIONS){
      if(plan.dayWrong.length)beginDayReview();
      else{nextDay();nextNormalQuestion();}
    }else{
      nextNormalQuestion();
    }
  }
  document.getElementById('btnAgainWin').addEventListener('click',()=>launch(true));
  document.getElementById('btnAgainLose').addEventListener('click',()=>launch(true));
  document.getElementById('btnBackHome').addEventListener('click',showHome);
  document.getElementById('btnBackHome2').addEventListener('click',showHome);

  // ===== 元の数字テンキー =====
  function typeDigit(k){
    resumeAudio();startBgm();sePress();
    if(!state.inGame || !accepting || state.justJudged)return;
    if(k==='⌫')state.input=state.input.slice(0,-1);
    else{
      if(state.input.length>=2)state.input='';
      state.input+=k;
    }
    setExpr();
    if(state.input==='')return;
    const digits=String(state.current.ans).length;
    if(state.input.length<digits)return;
    state.justJudged=true;
    const correct=Number(state.input)===state.current.ans;
    if(correct){
      if(state.mode==='normal'){
        const sec=(performance.now()-startedAt)/1000;
        if(sec>=BOSSES[state.stage].hit)onWrong('時間切れ','時間切れ');
        else onNormalCorrect(sec);
      }else{onReviewCorrect();}
    }else{
      onWrong(state.input,'誤答');
    }
  }
  const pad=document.getElementById('mini-pad');
  for(const k of ['1','2','3','4','5','6','7','8','9','0','⌫']){
    const b=document.createElement('button');
    b.className='btn mini';b.textContent=k;
    b.addEventListener('click',()=>typeDigit(k));
    pad.appendChild(b);
  }
  window.addEventListener('keydown',e=>{
    if(!state.inGame)return;
    if(e.key>='0' && e.key<='9')typeDigit(e.key);
    else if(e.key==='Backspace')typeDigit('⌫');
  });

  // ===== 起動 =====
  buildGrid();
  setBars();
  showHome();
  initSync();
})();
