// Walk forward one candle at a time. No outcomes are attributed to a level
// before the right-hand pivot candles have closed.
(function(root){
'use strict';
const core=typeof module==='object'?require('./core.js'):root.AngelCore;
const ev=typeof module==='object'?require('./evidence-v11.js'):root.OmniEvidence;
const settings={'1m':5,'5m':5,'15m':4,'1h':4,'4h':3,'1d':3,'1w':2};
const week=7*86400000;
function boundary(now,ms){
  const offset=ms===week?4*86400000:0;
  return Math.floor((now-offset)/ms)*ms+offset;
}
function ranked(pool,close,atr,i){
  const score=z=>Math.min(z.hits,3)*1.6+Math.min(z.touches-1,3)*0.6-
    Math.min(z.tests-z.hits,4)*0.8-(i-z.last)/90-Math.abs(close-z.p)/atr*.55;
  // Keep the nearest eligible zone plus a well-supported alternative.
  const near=pool.slice().sort((a,b)=>Math.abs(a.p-close)-Math.abs(b.p-close));
  if(!near.length)return [];
  const a=near[0];
  const alt=near.slice(1).filter(z=>Math.abs(z.p-a.p)>z.half+a.half)
    .sort((x,y)=>score(y)-score(x))[0];
  return [a,alt].filter(Boolean);
}
function build(rows,tf,ms,now,tickSize=0){
  const span=settings[tf],asOf=boundary(now,ms);
  const b=core.contiguousTail(rows.filter(x=>x.ct<now),ms).slice(-480);
  if(!span||b.length<35||b.at(-1).t+ms!==asOf)return null;
  const tick=Number(tickSize)||0;
  const atr=core.wilderAtr(b,14);
  const stats={sup:{tests:0,hits:0},res:{tests:0,hits:0}};
  const books={sup:ev.ledger(),res:ev.ledger()};
  const out={asOf,stats,sup:[],res:[],count:b.length,books};
  const cache=new Map();
  const at=i=>{
    if(!cache.has(i))cache.set(i,ev.snapshot(b,i,ms));
    return cache.get(i);
  };
  const current=at(b.length-1);
  out.regime=current?.regime;
  out.profile=current?.vp?{poc:current.vp.poc,vah:current.vp.vah,val:current.vp.val}:null;
  for(const dir of [1,-1]){
    const key=dir===1?'l':'h',side=dir===1?'sup':'res';
    let pool=[],selected=[],pending=null;
    function settle(success){
      const z=pending.z;
      ev.record(books[side],pending.obs,success);
      stats[side].tests++;z.tests++;
      if(success){stats[side].hits++;z.hits++;}
      pending=null;
    }
    for(let i=15;i<b.length;i++){
      const x=b[i],a=Math.max(atr[i],tick);
      if(!(a>0))continue;
      const broken=z=>dir*(x.c-z.p)<-z.half;
      // The test concerns only the nearest zone selected BEFORE this candle.
      // At most one pending observation per side. Confirm only on a later close.
      if(pending){
        if(broken(pending.z))settle(false);
        else if(dir*(x.c-pending.z.p)>=pending.move)settle(true);
        else if(i>=pending.end)settle(false);
      }else{
        const z=selected[0];
        if(z && dir*(b[i-1].c-z.p)>z.half &&
           (broken(z)||(x.l<=z.p+z.half && x.h>=z.p-z.half))){
          pending={z,end:i+3,move:Math.max(0.75*atr[i-1],2*z.half)};
          if(broken(z))settle(false);
          else pending.obs=ev.evidence(at(i),z);
        }
      }
      pool=pool.filter(z=>!broken(z));
      const j=i-span,p=b[j][key];
      const pivot=b.slice(j-span,i+1).every((v,k)=>k===span ||
        (k<span?dir*(v[key]-p)>0:dir*(v[key]-p)>=0));
      if(pivot){
        const half=Math.max(tick,0.2*a);
        const same=pool.find(z=>Math.abs(z.p-p)<=z.half+half);
        if(same){
          // Repeated pivots strengthen a zone without moving its historical price.
          if(i-same.last>=span+1){same.touches++;same.last=i;}
        }else if(dir*(x.c-p)>=-half && p>0){
          pool.push({dir,p,half,t:x.ct+1,last:i,touches:1,hits:0,tests:0});
        }
      }
      selected=ranked(pool,x.c,a,i);
    }
    out[side]=selected.map((z,k)=>{
      const obs=ev.evidence(current,z);
      const observed=k===0 && pending?.z===z && pending.end===b.length+2;
      const featured=observed && ev.highlight(books[side],obs);
      return {...z,strong:z.hits>=2 && z.hits/z.tests>=0.6,obs,observed,featured};
    });
  }
  return out;
}
function overlap(z,other){
  return other.some(x=>Math.abs(z.p-x.p)<=z.half+x.half);
}
const api={build,settings,boundary,overlap};
if(typeof module==='object')module.exports=api;else root.OmniLevels=api;
})(globalThis);
