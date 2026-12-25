// 在背景執行家具辨識，畫面不會卡住。影像只在這台裝置上處理。
// 模型：D-FINE small（Objects365），Apache-2.0，https://github.com/Peterande/D-FINE
// 執行環境：onnxruntime-web，MIT
import * as ort from './ort.wasm.bundle.min.mjs';
const N=640,SIZE={'ort-wasm-simd-threaded.wasm':14239897,'model.bin':11333821};
let session,keep,aid;

async function get(name,seen){
  const r=await fetch(new URL(name,import.meta.url));
  if(!r.ok)throw Error(name+' '+r.status);
  const rd=r.body.getReader(),parts=[];let n=0;
  for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;seen(name,n)}
  const out=new Uint8Array(n);let at=0;for(const p of parts){out.set(p,at);at+=p.length}
  return out;
}
async function init(classes,extra=[],model='model.bin'){
  keep=[...classes,...extra];aid=new Set(extra);
  const got={},all=Object.values(SIZE).reduce((a,b)=>a+b);
  const seen=(k,n)=>{got[k]=n;postMessage({t:'load',p:Math.min(.99,Object.values(got).reduce((a,b)=>a+b)/all)})};
  const[wasm,net]=await Promise.all([get('ort-wasm-simd-threaded.wasm',seen),get(model,seen)]);
  ort.env.wasm.wasmBinary=wasm.buffer;
  ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;
  session=await ort.InferenceSession.create(net,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  postMessage({t:'ready'});
}
async function run({id,px}){
  const n=N*N,x=new Float32Array(3*n),t=performance.now();
  for(let i=0;i<n;i++){x[i]=px[i*4]/255;x[i+n]=px[i*4+1]/255;x[i+2*n]=px[i*4+2]/255}
  const out=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',x,[1,3,N,N])});
  const L=out.logits,B=out.pred_boxes.data,C=L.dims[2],raw=[];
  for(let q=0;q<L.dims[1];q++){
    let c=0,m=-99;for(const k of keep){const v=L.data[q*C+k];if(v>m){m=v;c=k}}
    const s=1/(1+Math.exp(-m));if(s<.3)continue;
    const[cx,cy,w,h]=B.subarray(q*4,q*4+4);raw.push({c,s,x:cx-w/2,y:cy-h/2,w,h});
  }
  // 同一件東西只留分數最高的框
  raw.sort((a,b)=>b.s-a.s);const res=[],more=[];
  // more：不貼價格牌，只用來判斷空間（鍵盤、碗盤、牙刷…）
  for(const b of raw){if(aid.has(b.c)){if(more.length<60)more.push(b)}else if(!res.some(r=>{const w=Math.min(r.x+r.w,b.x+b.w)-Math.max(r.x,b.x),h=Math.min(r.y+r.h,b.y+b.h)-Math.max(r.y,b.y);return w>0&&h>0&&w*h/(r.w*r.h+b.w*b.h-w*h)>.6}))res.push(b)}
  postMessage({t:'found',id,res,more,ms:performance.now()-t});
}
onmessage=e=>{const d=e.data;(d.t==='init'?init(d.classes,d.extra,d.model):run(d)).catch(x=>postMessage({t:'error',m:String(x?.message||x)}))};
