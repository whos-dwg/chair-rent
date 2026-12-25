// 相機掃描：認出家具，貼上房租牌，收進清單後帶回平面圖。
// 模型只回答「這是什麼」，大小一律用 index.html 裡的常見尺寸，點價格牌可以改。

import{KIND,AID,ROOMS,roomScore,roomOf,nameFor}from'./names.js';
const INK='#160f0e',RED='#ee4638',HI='#ffd83d',FONT='"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif',SERIF='"Noto Serif TC","Songti TC","PMingLiU",serif';
const CSS=`#scanner{position:fixed;inset:0;z-index:9;display:flex;flex-direction:column;background:#0d0a0a;color:${INK};color-scheme:light;font:16px/1.5 ${FONT}}
#scanner .view{flex:1;position:relative;min-height:0}#scanner canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:manipulation}
#scanner .stat{position:absolute;left:12px;top:12px;margin:0;padding:4px 10px;background:${INK};color:#fff;font-size:14px;max-width:calc(100% - 90px)}
#scanner .room{position:absolute;left:12px;top:50px;min-height:40px;max-width:230px;padding:0 8px;border:2px solid ${INK};border-radius:0;background:#fff;color:${INK};font:700 16px ${FONT}}
#scanner .x{position:absolute;right:12px;top:12px;background:#fff}
#scanner .bar2{background:${RED};padding:12px 16px max(14px,env(safe-area-inset-bottom));display:grid;gap:10px}
#scanner .sum{display:flex;align-items:baseline;gap:10px;justify-content:space-between}#scanner .sum b{font:900 30px/1.1 ${SERIF};white-space:nowrap}
#scanner .got{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}#scanner .got button{flex:none;font-size:14px;font-weight:400;padding:0 10px;border-width:1.5px;background:${HI}}
#scanner .acts{display:grid;grid-template-columns:1fr 1fr 1.5fr 1fr;gap:8px}#scanner .acts .on{background:#fff}#scanner .reel{position:absolute;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none}#scanner .acts button{padding:0 4px}#scanner .acts .main{background:${INK};color:#fff;font-size:20px;min-height:56px}#scanner .acts .main:disabled{background:none;color:${INK}}
#scanner .card{position:absolute;left:0;right:0;bottom:0;margin:auto;max-width:560px;max-height:100%;overflow:auto;background:#fff;padding:18px 16px;display:grid;gap:12px}
#scanner .intro{top:0;bottom:auto;inset:0;align-content:center;max-width:none;background:${RED};padding-inline:max(16px,calc(50% - 240px))}
#scanner .err:empty{display:none}
#scanner h2{font:900 clamp(26px,7vw,38px)/1.15 ${SERIF};margin:0}#scanner p{margin:0}
#scanner .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#scanner .opts{display:flex;flex-wrap:wrap;gap:6px}#scanner .opts button{font-size:15px;padding:0 10px;border-width:1.5px;font-weight:400}#scanner .opts button[aria-pressed=true]{background:${HI};font-weight:700}
#scanner .go2{background:${INK};color:#fff;min-height:54px;font-size:18px}#scanner button.go2:hover{color:${INK}}
@media(min-width:900px){#scanner .bar2{padding-inline:calc(50% - 360px)}}`;

// 優先錄成 MP4（H.264），IG 才收得到；不支援時退回瀏覽器有的格式
const FILM=typeof MediaRecorder!=='undefined'&&HTMLCanvasElement.prototype.captureStream?['video/mp4;codecs=avc1.42E01F','video/mp4;codecs=avc1.42E02A','video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t)):'';
const LIMIT=30;

let worker,ready=false,failed='',onmsg=()=>{};
function boot(){
  if(worker)return;failed='';
  worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  worker.onmessage=e=>{if(e.data.t==='ready')ready=true;if(e.data.t==='error')failed=e.data.m;onmsg(e.data)};
  worker.onerror=e=>{failed=e.message||'worker';onmsg({t:'error',m:failed})};
  worker.postMessage({t:'init',classes:Object.keys(KIND).map(Number),extra:AID});
}
const wipe=()=>{worker?.terminate();worker=null;ready=false};

export function open(api){
  const{K,V,WALL,nf,CREDIT,LINK}=api;let{rent,ping}=api;
  if(document.getElementById('scanner'))return;
  if(!document.getElementById('scan-css')){const s=document.createElement('style');s.id='scan-css';s.textContent=CSS;document.head.append(s)}
  const el=document.createElement('div');el.id='scanner';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','掃描家具');
  el.innerHTML=`<div class="view"><canvas></canvas><p class="stat" role="status" hidden></p><select class="room" id="scanroom" aria-label="這裡是什麼空間" hidden></select><button class="x" type="button" data-a="close">關閉</button>
<div class="card pick" hidden></div>
<form class="card intro"><h2>繞家裡走一圈，看誰在白住</h2>
<p>鏡頭認出家具後，會貼上它每月該付的房租。</p>
<div class="two"><label for="srent">月租（元）<input id="srent" type="number" inputmode="numeric" min="0" max="9999999" value="${+rent}"></label><label for="sping">室內坪數<input id="sping" type="number" inputmode="decimal" min="1" max="200" step="0.5" value="${+ping}"></label></div>
<button class="go2" type="submit">打開相機</button><button type="button" data-a="photo">改用一張照片</button><input type="file" accept="image/*" hidden>
<p class="err" role="alert"></p>
<p>金額用常見尺寸估算，相機量不出實際大小，點價格牌可以改。第一次要下載約 11 MB。影像只在這台裝置上辨識，不會上傳。</p>
<button type="button" data-a="close">先不要</button></form></div>
<div class="bar2" hidden><div class="sum"><span></span><b></b></div><div class="got"></div><div class="acts"><button type="button" data-a="photo" class="swap" hidden>換照片</button><button type="button" data-a="snap">拍照</button><button type="button" data-a="rec">錄影</button><button class="main" type="button" data-a="take">收租</button><button type="button" data-a="done">完成</button></div></div>`;
  const past=document.activeElement;document.body.append(el);document.body.style.overflow='hidden';
  const $=q=>el.querySelector(q),cv=$('canvas'),cx=cv.getContext('2d'),file=$('input[type=file]'),stat=$('.stat');
  let src=null,still=false,stream=null,alive=true,raf=0,tracks=[],got=[],next=1,shift={x:0,y:0},flying=null,job=0,box={x:0,y:0,w:1,h:1},picked=null,seen=false,timer=0,dirty=true,base={},room=null,fixed='';
  const sel=$('.room');sel.innerHTML=`<option value="">判斷空間中</option>${Object.entries(ROOMS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}`;
  sel.onchange=()=>{fixed=sel.value;rename();tally()};
  const cost=o=>WALL[o.k]?0:Math.round(o.w*o.d/1e4/(ping*3.305785)*rent);
  const kinds=c=>KIND[c].flatMap(k=>V[k]?V[k].map(v=>({k,n:v[4]||K[k][0],size:v[0],w:v[1],d:v[2],p:v[3]})):[{k,n:K[k][0],size:'',w:K[k][1],d:K[k][2],p:K[k][3]}]);
  const first=(c,k=KIND[c][0])=>{return kinds(c).find(o=>o.k===k&&o.w===K[k][1]&&o.d===K[k][2])||kinds(c)[0]};
  const tell=t=>{stat.hidden=!t;if(stat.textContent!==t)stat.textContent=t};
  const size=()=>[src.videoWidth||src.width,src.videoHeight||src.height];

  // ── 送辨識：整張壓成 640×640 ──
  const big=new OffscreenCanvas(640,640).getContext('2d',{willReadFrequently:true}),G=64,small=new OffscreenCanvas(G,G).getContext('2d',{willReadFrequently:true});let prev=null;
  function ask(){
    if(!alive||!src||!ready||flying||document.hidden)return;
    big.drawImage(src,0,0,640,640);const px=big.getImageData(0,0,640,640).data;
    flying={id:++job,x:shift.x,y:shift.y};worker.postMessage({t:'run',id:job,px},[px.buffer]);
  }
  // 兩次辨識之間，用縮圖比對估算鏡頭移動，讓價格牌跟著走
  function follow(){
    small.drawImage(src,0,0,G,G);const d=small.getImageData(0,0,G,G).data,g=new Uint8Array(G*G);
    for(let i=0;i<g.length;i++)g[i]=(d[i*4]*3+d[i*4+1]*6+d[i*4+2])/10;
    if(prev){
      let best=1e9,bx=0,by=0;const M=6;
      for(let y=-M;y<=M;y++)for(let x=-M;x<=M;x++){
        let s=0,n=0;for(let j=M;j<G-M;j+=2)for(let i=M;i<G-M;i+=2){s+=Math.abs(g[(j+y)*G+i+x]-prev[j*G+i]);n++}
        s=s/n+(Math.abs(x)+Math.abs(y))*.05;if(s<best){best=s;bx=x;by=y}}
      if(best<22&&(bx||by)){shift.x+=bx/G;shift.y+=by/G;for(const t of tracks){t.x+=bx/G;t.y+=by/G}}
    }
    prev=g;
  }
  let clues=[];
  function vote(t,all,w=1){const[a,b]=size(),k=nameFor(t,all,base,fixed,a/b);t.v[k]=(t.v[k]||0)+w;const n=Object.entries(t.v).sort((x,y)=>y[1]-x[1])[0][0];if(!t.set&&!t.got&&n!==t.o.k)t.o=first(t.c,n)}
  function rename(){for(const t of tracks){t.v={};vote(t,clues)}}
  function found(m){
    if(!flying||m.id!==flying.id)return;
    const dx=shift.x-flying.x,dy=shift.y-flying.y;flying=null;seen=true;
    const move=b=>({...b,x:b.x+dx,y:b.y+dy}),all=[...m.res,...m.more].map(move),now=roomScore(all);clues=all;
    for(const k in now)base[k]=still||!(k in base)?now[k]:base[k]*.7+now[k]*.3;
    room=roomOf(base);sel.options[0].textContent=room?`自動：${ROOMS[room]}`:'自動：還看不出來';
    const list=m.res.filter(b=>b.w*b.h>(still?.002:.006)&&!(b.w*b.h>.9&&b.s<.6)).map(move),used=new Set;
    for(const t of tracks){
      let hit=null,top=.2;for(const b of list){if(used.has(b)||KIND[b.c][0]!==KIND[t.c][0]&&!KIND[t.c].includes(KIND[b.c][0]))continue;
        const w=Math.min(t.x+t.w,b.x+b.w)-Math.max(t.x,b.x),h=Math.min(t.y+t.h,b.y+b.h)-Math.max(t.y,b.y),o=w>0&&h>0?w*h/(t.w*t.h+b.w*b.h-w*h):0;if(o>top){top=o;hit=b}}
      if(!hit&&t.got){let near=.22;for(const b of list){if(used.has(b)||b.c!==t.c)continue;const q=Math.hypot(t.x+t.w/2-b.x-b.w/2,t.y+t.h/2-b.y-b.h/2);if(q<near){near=q;hit=b}}}
      const mx=t.x+t.w/2,my=t.y+t.h/2,away=t.got&&(mx<.04||mx>.96||my<.04||my>.96);
      if(hit){used.add(hit);t.miss=0;t.s=hit.s;for(const k of['x','y','w','h'])t[k]+=(hit[k]-t[k])*.7;for(const k in t.v)t.v[k]*=.8;vote(t,all)}else t.miss=away?3:t.miss+1;
    }
    tracks=tracks.filter(t=>t.miss<(t.got?9:3)||t===picked);
    for(const b of list)if(!used.has(b)&&b.s>=(still?.45:.5))tracks.push({id:next++,c:b.c,s:b.s,x:b.x,y:b.y,w:b.w,h:b.h,miss:0,o:first(b.c),got:null,v:{},set:false});
    for(const t of tracks)if(!Object.keys(t.v).length)vote(t,all);
    if(!still)timer=setTimeout(ask,60);
    tally();
  }
  const rank=t=>(t.got?9:0)+t.s*Math.sqrt(t.w*t.h)*(WALL[t.o.k]?.5:1);
  // 畫面太擠時只留最明顯的幾件；已收的一定顯示
  const visible=(c=cv)=>tracks.filter(t=>{if(t.miss>2&&t!==picked)return false;const x=t.x+t.w/2,y=t.y+t.h/2,[w,h]=size(),l=-box.x/box.w,u=-box.y/box.h,W=c.width/box.w,H=c.height/box.h;return x>l&&x<l+W&&y>u&&y<u+H}).sort((a,b)=>rank(b)-rank(a)).slice(0,still?12:7);

  // ── 畫面 ──
  function paint(x=cx,film=null){
    const shot=x!==cx&&!film,W=x.canvas.width,H=x.canvas.height,[w,h]=size(),k=(still?Math.min:Math.max)(W/w,H/h);
    box={w:w*k,h:h*k,x:(W-w*k)/2,y:(H-h*k)/2};
    x.fillStyle='#0d0a0a';x.fillRect(0,0,W,H);x.drawImage(src,box.x,box.y,box.w,box.h);
    const u=Math.max(1,Math.min(W/390,H/560)),f=Math.min(16*u,W/20),taken=[];
    // 牌子不出照片邊界，也不壓到上方的文字和關閉鈕
    const x0=Math.max(0,box.x)+6,y0=Math.max(0,box.y)+6,x1=Math.min(W,box.x+box.w)-6,y1=Math.min(H,box.y+box.h)-6;
    if(film)taken.push(...film);
    else if(!shot){const v=cv.getBoundingClientRect(),q=W/v.width;for(const e of[$('.x'),stat,sel])if(!e.hidden){const r=e.getBoundingClientRect();taken.push({x:(r.left-v.left)*q,y:(r.top-v.top)*q,w:r.width*q,h:r.height*q})}}
    // 先畫完所有框線，再畫牌子，字才不會被蓋到
    const shown=visible(x.canvas);
    for(const pass of[0,1])for(const t of shown){
      const bx=box.x+t.x*box.w,by=box.y+t.y*box.h,bw=t.w*box.w,bh=t.h*box.h,on=!!t.got&&!shot,c=Math.min(bw,bh,26*u*2)*.35;
      if(!pass){x.lineWidth=3*u;x.strokeStyle=on?HI:'#fff';x.lineJoin='miter';x.beginPath();
      for(const[a,b,p,q]of[[bx,by,1,1],[bx+bw,by,-1,1],[bx+bw,by+bh,-1,-1],[bx,by+bh,1,-1]]){x.moveTo(a+p*c,b);x.lineTo(a,b);x.lineTo(a,b+q*c)}x.stroke();continue}
      const amt=`${nf(cost(t.o))} 元`;x.font=`400 ${f*.85}px ${FONT}`;const nw=x.measureText(t.o.n).width;x.font=`900 ${f*1.35}px ${SERIF}`;const aw=x.measureText(amt).width;
      const tw=Math.max(nw,aw)+f*1.1,th=f*2.95,cxy=(a,lo,hi)=>Math.max(lo,Math.min(hi,a)),lx=a=>cxy(a,x0,x1-tw),ly=a=>cxy(a,y0,y1-th);let tx=lx(bx+bw/2-tw/2),ty=ly(by+bh/2-th/2);
      // 牌子互相讓位
      const free=(a,b)=>!taken.some(r=>a<r.x+r.w+4&&a+tw+4>r.x&&b<r.y+r.h+4&&b+th+4>r.y);
      if(!free(tx,ty)){let best=1e9,q=[tx,ty];for(let j=-5;j<=5;j++)for(let i=-3;i<=3;i++){const a=lx(tx+i*tw*.4),b=ly(ty+j*th*.55),z=Math.hypot(a-tx,b-ty);if(z<best&&free(a,b)){best=z;q=[a,b]}}[tx,ty]=q}
      taken.push({x:tx,y:ty,w:tw,h:th});t.tag=taken.at(-1);
      x.fillStyle=on?HI:RED;x.fillRect(tx,ty,tw,th);x.lineWidth=(t===picked?4:1.5)*u;x.strokeStyle=INK;x.strokeRect(tx,ty,tw,th);
      x.fillStyle=INK;x.textAlign='center';x.font=`400 ${f*.85}px ${FONT}`;x.fillText(on?t.o.n+' 已收':t.o.n,tx+tw/2,ty+f*1.05,tw-6);
      x.font=`900 ${f*1.35}px ${SERIF}`;x.fillText(amt,tx+tw/2,ty+f*2.5);
    }
  }
  function fit(){const r=Math.min(2,devicePixelRatio||1),v=$('.view');cv.width=Math.max(1,Math.round(v.clientWidth*r));cv.height=Math.max(1,Math.round(v.clientHeight*r));dirty=true;if(src)paint()}
  let stamp=-1;
  function loop(){
    if(!alive)return;raf=requestAnimationFrame(loop);
    if(!src||!still&&src.readyState<2)return;
    if(!still&&src.currentTime!==stamp){stamp=src.currentTime;follow()}
    if(still&&!dirty)return;dirty=false;if(reel)frame();paint();
  }
  function tally(){
    dirty=true;
    const v=src&&(seen||!still)?visible():[],left=v.filter(t=>!t.got),sum=got.reduce((a,o)=>a+cost(o),0);
    $('.sum span').textContent=got.length?`已收 ${got.length} 件，每月`:'還沒收到任何人的租';$('.sum b').textContent=got.length?`${nf(sum)} 元`:'';
    $('.got').hidden=!got.length;$('.got').replaceChildren(...got.map(o=>{const b=document.createElement('button');b.type='button';b.textContent=`${o.n} ${nf(cost(o))} ×`;b.setAttribute('aria-label',`移除${o.n}`);b.onclick=()=>{got=got.filter(g=>g!==o);for(const t of tracks)if(t.got===o)t.got=null;tally()};return b}));
    $('[data-a=take]').disabled=!left.length;$('[data-a=take]').textContent=left.length?`收租 ${left.length} 件`:'收租';$('[data-a=done]').disabled=!got.length;$('[data-a=snap]').disabled=!v.length;
    if(failed)tell('辨識程式載入失敗，請關閉後再試一次');
    else if(ready&&seen)tell(v.length?'點價格牌可以改大小':still?'這張照片裡沒認出家具，換一張試試':'把鏡頭對準家具，退後一點更好認');
    else if(ready)tell('正在認家具…');
  }
  const collect=t=>{if(!t.got&&got.length<60){t.got={...t.o};got.push(t.got)}};
  function choose(t){
    picked=t;dirty=true;const p=$('.pick');p.hidden=!t;if(!t)return;
    p.innerHTML=`<h2></h2><p></p><div class="opts k" role="group" aria-label="種類"></div><div class="opts v" role="group" aria-label="大小"></div><div class="two"><button type="button" data-a="skip">不是這個</button><button class="go2" type="button" data-a="one"></button></div>`;
    const list=kinds(t.c),show=()=>{p.querySelector('h2').textContent=`${t.o.n}，每月 ${nf(cost(t.o))} 元`;p.querySelector('p').textContent=`${K[t.o.k][4]}${WALL[t.o.k]?'（沒佔到地板，不算錢）':`（以 ${t.o.w}×${t.o.d} 公分計算）`}`;p.querySelector('[data-a=one]').textContent=t.got?'改好了':'收租';
      const put=(q,l,lab,on)=>{const e=p.querySelector(q);e.hidden=l.length<2;e.replaceChildren(...l.map(o=>{const b=document.createElement('button');b.type='button';b.textContent=lab(o);b.setAttribute('aria-pressed',on(o));b.onclick=()=>{t.o=o;t.set=true;if(t.got)Object.assign(t.got,o);show();tally()};return b}))};
      put('.k',KIND[t.c].map(k=>list.find(o=>o.k===k&&o.w===K[k][1]&&o.d===K[k][2])||list.find(o=>o.k===k)),o=>K[o.k][0],o=>o.k===t.o.k);
      put('.v',list.filter(o=>o.k===t.o.k),o=>o.size,o=>o.w===t.o.w&&o.d===t.o.d)};
    show();
  }
  cv.onclick=e=>{const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)*cv.width/r.width,y=(e.clientY-r.top)*cv.height/r.height,pad=8;
    const v=src?visible():[];choose(v.find(t=>t.tag&&x>t.tag.x-pad&&x<t.tag.x+t.tag.w+pad&&y>t.tag.y-pad&&y<t.tag.y+t.tag.h+pad)||[...v].sort((a,b)=>a.w*a.h-b.w*b.h).find(t=>{const a=(x-box.x)/box.w,b=(y-box.y)/box.h;return a>t.x&&a<t.x+t.w&&b>t.y&&b<t.y+t.h})||null)};

  // 拍照：現在的畫面加上紅色底條和署名
  async function snap(){
    choose(null);const[sw,sh]=size(),W=still?Math.max(1080,sw):1080,H=Math.round(still?W*sh/sw:W*cv.height/cv.width),pic=document.createElement('canvas');pic.width=W;pic.height=H;
    const old=box,px=pic.getContext('2d');paint(px);const v=visible(pic),sum=v.reduce((a,t)=>a+cost(t.o),0);box=old;dirty=true;for(const t of v)t.tag=null;paint();
    const bar=Math.round(W*.2),c=document.createElement('canvas');c.width=W;c.height=H+bar;const x=c.getContext('2d');
    x.drawImage(pic,0,0);x.fillStyle=RED;x.fillRect(0,H,W,bar);x.fillStyle=INK;
    const g=W*.04,t=`這 ${v.length} 件每月要付 ${nf(sum)} 元房租`;let f=bar*.42;do x.font=`900 ${f}px ${SERIF}`;while(x.measureText(t).width>W-2*g&&(f-=1)>10);
    x.fillText(t,g,H+bar*.5);x.font=`400 ${bar*.17}px ${FONT}`;x.fillText('依常見尺寸估算',g,H+bar*.83);x.textAlign='right';x.font=`700 ${bar*.17}px ${FONT}`;x.fillText(`製圖 ${CREDIT}`,W-g,H+bar*.83);
    const out=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));if(out)await api.show(out,`我家這 ${v.length} 件東西，每月要付 ${nf(sum)} 元房租。`);
  }

  // ── 錄影：另外畫一份 720×1280 的直式畫面，不含按鈕 ──
  // 文字放在上方四分之一，避開限動和 Reels 蓋住的上下兩端
  let reel=null;
  function frame(){
    const now=performance.now();if(now-reel.last<30)return;reel.last=now;
    const x=reel.x,W=720,g=36;let v=visible(),live=!got.length,n=live?v.length:got.length,sum=live?v.reduce((a,t)=>a+cost(t.o),0):got.reduce((a,o)=>a+cost(o),0);
    const top=n?`${live?'這':'已收'} ${n} 件，每月 ${nf(sum)} 元`:'看家裡誰在白住';
    let f=50;do x.font=`900 ${f}px ${SERIF}`;while(x.measureText(top).width>W-2*g-40&&(f-=1)>20);
    const w=x.measureText(top).width+40;x.font=`700 24px ${FONT}`;const lw=x.measureText(LINK).width+32;
    paint(x,[{x:g,y:176,w,h:86},{x:g,y:262,w:lw,h:46}]);
    x.textAlign='left';x.lineWidth=3;x.strokeStyle=INK;x.fillStyle=RED;x.fillRect(g,176,w,86);x.strokeRect(g,176,w,86);x.fillStyle=HI;x.fillRect(g,262,lw,46);x.strokeRect(g,262,lw,46);
    x.fillStyle=INK;x.font=`900 ${f}px ${SERIF}`;x.fillText(top,g+20,176+43+f*.36);x.font=`700 24px ${FONT}`;x.fillText(LINK,g+16,262+32);
    const s=(now-reel.t0)/1000;if(s>=LIMIT)film();else if((s|0)!==reel.s){reel.s=s|0;clock()}
  }
  function clock(){const b=$('[data-a=rec]');b.classList.toggle('on',!!reel);b.textContent=reel?`停 0:${String(reel.s).padStart(2,'0')}`:'錄影';b.setAttribute('aria-label',reel?'停止錄影':'開始錄影')}
  function film(keep=true){
    if(reel){const o=reel;reel=null;o.keep=keep;clock();if(o.mr.state!=='inactive')o.mr.stop();return}
    if(!src||still||!keep)return;
    const c=document.createElement('canvas');c.width=720;c.height=1280;c.className='reel';el.append(c);
    const o={x:c.getContext('2d'),t0:performance.now(),last:0,s:0,keep:true},parts=[];let count=0,sum=0;
    try{
      const st=c.captureStream(30);o.mr=new MediaRecorder(st,{mimeType:FILM,videoBitsPerSecond:6e6});
      o.mr.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
      o.mr.onstop=()=>{st.getTracks().forEach(t=>t.stop());c.remove();if(!o.keep||!alive)return;
        if(!parts.length){tell('這次沒錄到，請再試一次');return}
        const l=got.length?got:visible().map(t=>t.o);count=l.length;sum=l.reduce((a,b)=>a+cost(b),0);
        api.show(new Blob(parts,{type:FILM.split(';')[0]}),count?`我家這 ${count} 件東西，每月要付 ${nf(sum)} 元房租。`:'看家裡誰在白住。')};
      o.mr.onerror=()=>{if(reel===o)film(false);c.remove();tell('錄影中斷了，請再試一次')};
      reel=o;frame();paint();o.mr.start(1000);clock();
    }catch{reel=null;c.remove();clock();tell('這個瀏覽器不能錄影，請改用手機的螢幕錄影')}
  }

  // ── 開始 ──
  function begin(){
    $('.intro').hidden=true;$('.bar2').hidden=false;$('[data-a=rec]').hidden=still||!FILM;$('.swap').hidden=!still;sel.hidden=false;base={};$('[data-a=snap]').textContent=still?'存圖':'拍照';boot();fit();tell(ready?'正在認家具…':'下載辨識程式…');tally();
    document.fonts?.load(`900 20px "Noto Serif TC"`,'每月元房租這件要付已收看家裡誰在白住，0123456789,').catch(()=>{});
    if(!raf)loop();if(ready)ask();
  }
  const money=()=>{const a=parseFloat($('#srent').value),b=parseFloat($('#sping').value);if(a>=0)rent=Math.min(a,9999999);if(b>0)ping=Math.min(200,Math.max(1,b));api.room(rent,ping)};
  const err=t=>$('.err').textContent=t;
  async function camera(){
    err('');money();
    if(!navigator.mediaDevices?.getUserMedia){err('這裡打不開相機。請用 https 網址開啟，或改用照片。');return}
    boot();const go=$('.go2[type=submit]');go.disabled=true;
    try{
      const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
      if(!alive){s.getTracks().forEach(t=>t.stop());return}
      stream=s;const v=document.createElement('video');v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.srcObject=s;await v.play();
      if(!alive)return;src=v;still=false;begin();
    }catch(e){err(e.name==='NotAllowedError'?'沒有相機權限。請在瀏覽器設定允許，或改用照片。':e.name==='NotFoundError'?'這台裝置沒有相機，請改用照片。':'相機打不開，請改用照片。')}
    finally{go.disabled=false}
  }
  file.onchange=async()=>{
    const f=file.files[0];file.value='';if(!f)return;err('');money();const u=URL.createObjectURL(f),im=new Image;im.src=u;
    try{await im.decode();if(!alive)return;const k=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
      stream?.getTracks().forEach(t=>t.stop());stream=null;src=c;still=true;tracks=[];seen=false;flying=null;choose(null);begin()}catch{err('這張照片讀不出來，換一張 JPG 或 PNG 試試。')}finally{URL.revokeObjectURL(u)}
  };
  onmsg=m=>{if(!alive)return;
    if(m.t==='load'&&src)tell(`下載辨識程式 ${Math.round(m.p*100)}%`);
    if(m.t==='ready'){tally();ask()}
    if(m.t==='found')found(m);
    if(m.t==='error'){flying=null;tally()}};
  function close(){
    if(!alive)return;if(reel)film(false);alive=false;cancelAnimationFrame(raf);clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());onmsg=()=>{};
    // 還在下載或還在算就整個停掉，下次重來
    if(!ready||flying||failed)wipe();
    ro.disconnect();removeEventListener('keydown',key);document.removeEventListener('visibilitychange',back);document.body.style.overflow='';el.remove();past?.focus?.();
  }
  const key=e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')){if(picked)choose(null);else close()}};
  const back=()=>{if(document.hidden&&reel)film();if(!document.hidden&&src&&!still){src.play().catch(()=>{});ask()}};
  $('.intro').onsubmit=e=>{e.preventDefault();camera()};
  el.addEventListener('click',e=>{const a=e.target.closest('[data-a]')?.dataset.a;
    if(a==='close')close();
    if(a==='photo')file.click();
    if(a==='take'){visible().forEach(collect);choose(null);tally()}
    if(a==='one'){collect(picked);choose(null);tally()}
    if(a==='skip'){got=got.filter(g=>g!==picked.got);tracks=tracks.filter(t=>t!==picked);choose(null);tally()}
    if(a==='snap')snap();
    if(a==='rec')film();
    if(a==='done'){const l=got;close();api.done(l)}});
  addEventListener('keydown',key);document.addEventListener('visibilitychange',back);
  const ro=new ResizeObserver(fit);ro.observe($('.view'));$('.go2').focus();
}
