// 先判斷空間，再替家具命名。
// 模型只分得出「桌子、櫃子、椅子」，是餐桌還是書桌，要看房間和旁邊擺了什麼。
// 編號是 Objects365 的類別。

export const ROOMS={eat:'餐廳廚房',live:'客廳',bed:'臥室',work:'書房',bath:'浴室',wash:'洗衣間',door:'玄關'};

// 類別 → 可能是哪些家具，第一個是判斷不出來時的叫法
export const KIND={1:['roomie','me'],3:['chair','dchair','ochair','clothes','gaming','armchair','stool'],7:['lamp'],10:['gtable','table','desk','coffee','vanity','side'],13:['gcab','wardrobe','shelf','cupboard','wallcab','drawers','shoe','tv','bathcab','rackshelf','kitchen'],21:['bin','box'],25:['bench'],26:['plant','xmas'],38:['tvset','monitor'],42:['speaker'],45:['trash'],47:['bike','spin'],48:['stool','side'],51:['sofa','lsofa','armchair','sofabed','bag'],53:['sidebin','basket','bin'],60:['guitar'],61:['rug','yoga'],71:['toy'],76:['bed','sofabed','crib'],80:['mirror'],82:['sink','kitchen'],84:['ac'],93:['dog'],99:['table','gtable','desk','coffee'],111:['fan'],121:['suitcase'],122:['night','side','drawers'],131:['stroller'],134:['fridge'],135:['oven','kitchen'],140:['kitty'],143:['piano'],150:['kitchen'],154:['toilet'],160:['pc'],164:['micro'],168:['coffee','side'],169:['side','night'],176:['heater'],192:['tub'],221:['washer','dish'],223:['printer'],311:['dish'],323:['bell'],332:['tread'],349:['bell']};

// 看到什麼，代表多像哪個空間
const HINT={
eat:{99:.9,150:2,202:2,134:1.5,135:1.5,164:1.2,315:1.5,269:1.5,311:1.5,96:1.2,210:.9,214:1,278:1.2,236:1,167:1.2,16:.9,27:.7,36:.8,89:.8,94:.6,163:1,85:.6,123:.6,98:.6,144:.8,63:.5,129:.4,11:.2,9:.2,82:.4,103:.4},
live:{51:2,168:1.5,38:.8,133:.7,61:.3,42:.4,169:.4,219:.5,29:.3},
bed:{76:3,122:1.5,29:.5,101:.5,80:.4,71:.2},
work:{107:1.8,116:1.5,74:1.3,160:1.5,223:1.2,206:.5,38:.5,126:.4,55:.4,19:.2},
bath:{154:3,192:3,326:3,302:2,227:1.2,161:1.3,70:.7,82:.8,294:.7,245:.3,77:.5,112:.5,80:.2},
wash:{221:3,101:.6,53:.2},
door:{4:.8,2:.8,23:.8,46:.6,52:.7,58:.8,30:.8,40:.7}
};
export const AID=[...new Set([...Object.values(HINT).flatMap(h=>Object.keys(h).map(Number)),19])].filter(c=>!KIND[c]);

const R=Object.keys(ROOMS),mid=b=>[b.x+b.w/2,b.y+b.h/2];
// near 有給的話，離它越近的線索越重要
function score(all,near,skip){
  const out={},best={};
  for(const b of all){
    if(b===skip||b.s<.3)continue;let f=1;
    if(near){const[x,y]=mid(b),dx=Math.max(near.x-x,0,x-near.x-near.w),dy=Math.max(near.y-y,0,y-near.y-near.h);f=1/(1+(Math.hypot(dx,dy)/.14)**2)}
    for(const r of R){const v=(HINT[r][b.c]||0)*b.s*f;if(v>(best[r+b.c]||0))best[r+b.c]=v}
  }
  for(const r of R)out[r]=0;for(const k in best)out[k.replace(/\d+/,'')]+=best[k];
  return out;
}
const pick=(s,min,lead)=>{const o=Object.entries(s).sort((a,b)=>b[1]-a[1]);return o[0][1]>=min&&o[0][1]>o[1][1]*lead?o[0][0]:null};
export const roomScore=all=>{
  const s=score(all);
  // 一張桌子配兩張以上的椅子，又沒有電腦：多半是吃飯的地方
  for(const t of all)if((t.c===10||t.c===99)&&t.s>.4&&chairs(t,all)>1&&!on(t,all,[107,74,116,38]))s.eat+=.8;
  return s;
};
export const roomOf=s=>pick(s,1,1.15);

// 某類東西是否擺在它上面（中心落在框內，或緊貼在上緣）
const on=(t,all,cs,up=.35,min=.35)=>all.filter(b=>{if(b===t||!cs.includes(b.c)||b.s<min)return false;const[x]=mid(b),y=b.y+b.h;return x>t.x-.02&&x<t.x+t.w+.02&&y>t.y-t.h*up*.2-.02&&b.y+b.h/2<t.y+t.h&&b.y+b.h/2>t.y-Math.max(t.h*up,b.h)}).length;
// 吊櫃：底部懸空，下方隔一段距離才是檯面、爐子或矮櫃；
// 或者底部遠高於畫面裡其他落地的東西。落地櫃被前面的家具擋住時，中間不會有空隙
const BASE=[10,13,82,99,135,150,154,164,192,221,311,269],STAND=[3,10,48,51,76,99,134,135,154,192,221];
function hangs(t,all,room){
  const end=t.y+t.h,cx=t.x+t.w/2;if(end>.62)return false;
  const under=all.filter(b=>b!==t&&BASE.includes(b.c)&&b.s>.3&&Math.min(b.x+b.w,t.x+t.w)-Math.max(b.x,t.x)>Math.min(b.w,t.w)*.35&&b.y+b.h>end+.08);
  // 有東西從它的底緣跨過去，代表它可能只是被擋住
  if(under.some(b=>b.y<end-.015&&b.y+b.h>end+.12&&b.c!==13))return false;
  if(under.some(b=>b.y-end>.03))return true;
  if(!['eat','bath','wash'].includes(room))return false;
  const floor=Math.min(1,...all.filter(b=>b!==t&&STAND.includes(b.c)&&b.s>.4).map(b=>b.y+b.h));
  return end<Math.min(.5,floor-.12);
}
const chairs=(t,all)=>all.filter(b=>(b.c===3||b.c===48)&&b.s>.35&&b.x<t.x+t.w+.05&&b.x+b.w>t.x-.05&&b.y<t.y+t.h+.08&&b.y+b.h>t.y-.05).length;

const NAME={
10:{eat:'table',live:'coffee',bed:'desk',work:'desk',bath:'sink',wash:'side',door:'side'},
99:{eat:'table',live:'coffee',bed:'desk',work:'desk'},
13:{eat:'cupboard',live:'gcab',bed:'wardrobe',work:'shelf',bath:'bathcab',wash:'rackshelf',door:'shoe'},
3:{eat:'dchair',work:'ochair'},
38:{work:'monitor'},
53:{bed:'basket',bath:'basket',wash:'basket'},
82:{eat:'kitchen'}
};
// t：要命名的框；all：同一張畫面的所有線索；base：整體空間分數；fixed：使用者指定的空間；wide：畫面寬高比
export function nameFor(t,all,base,fixed,wide=1){
  const list=KIND[t.c],ok=k=>list.includes(k)?k:list[0],flat=t.w*wide/t.h;
  // 直接證據優先於房間：電腦、碗盤、書、電視就擺在上面
  if(t.c===10||t.c===99){
    if(on(t,all,[107,116,74]))return'desk';
    if(on(t,all,[16,27,36,89,163,94]))return ok('table');
    if(on(t,all,[38],2))return fixed==='live'||!fixed&&(base.live||0)>=(base.work||0)?ok('tv'):'desk';
    if(chairs(t,all)>1)return ok('table');
  }
  if(t.c===13){
    if(hangs(t,all,fixed||roomOf(base)))return'wallcab';
    if(on(t,all,[19],0,.3)>1)return'shelf';
    if(flat>.6&&on(t,all,[38],2))return'tv';
    if(on(t,all,[4,2,23,58,30],0))return'shoe';
  }
  const near=score(all,t,t),sum={};for(const r of R)sum[r]=(base[r]||0)*.6+near[r]*1.6;
  const room=fixed||pick(sum,.9,1.1),n=room&&NAME[t.c]?.[room];
  if(t.c===13&&room==='bed'&&flat>1.05)return'drawers';
  return n?(list.includes(n)?n:list[0]):list[0];
}
