// Features available at the retest close. No prices from its outcome window.
(function(root){
'use strict';
const core=typeof module==='object'?require('./core.js'):root.AngelCore;
const blank=()=>({tests:0,hits:0});
const sample=()=>({base:blank(),filtered:blank()});
const ledger=()=>({...sample(),regimes:{},byTag:{}});
function addSample(s,qualified,hit){
  for(const key of qualified?['base','filtered']:['base']){
    s[key].tests++;
    if(hit)s[key].hits++;
  }
}
function record(book,obs,hit){
  if(!obs)return;
  addSample(book,obs.qualified,hit);
  const byRegime=book.regimes[obs.regime]??=sample();
  addSample(byRegime,obs.qualified,hit);
  for(const tag of obs.tags){
    const key=tag.startsWith('Fib')?'피보나치':/^(POC|VAH|VAL)/.test(tag)?'매물대':tag;
    const row=book.byTag[key]??=blank();
    row.tests++;if(hit)row.hits++;
  }
}
function compare(s){
  if(!s||s.filtered.tests<20||s.base.tests-s.filtered.tests<20)return null;
  return 100*(s.filtered.hits/s.filtered.tests-s.base.hits/s.base.tests);
}
// Keep only unfilled gaps and blocks whose far edge has not been closed through.
function zones(b,atr){
  let active=[];
  for(let i=Math.max(2,b.length-60);i<b.length;i++){
    const x=b[i],a=b[i-2],prior=b[i-1],scale=atr[i-1];
    active=active.filter(z=>z.kind==='FVG'?
      (z.dir===1?x.l>z.lo:x.h<z.hi):(z.dir===1?x.c>=z.lo:x.c<=z.hi));
    for(const z of active)if(z.kind==='FVG'){
      if(z.dir===1)z.hi=Math.min(z.hi,x.l);
      else z.lo=Math.max(z.lo,x.h);
    }
    if(!(scale>0))continue;
    if(x.l-a.h>=0.15*scale)active.push({dir:1,lo:a.h,hi:x.l,kind:'FVG'});
    if(a.l-x.h>=0.15*scale)active.push({dir:-1,lo:x.h,hi:a.l,kind:'FVG'});
    const dir=Math.sign(x.c-x.o);
    if(Math.abs(x.c-x.o)>=1.2*scale && dir*(prior.c-prior.o)<0 &&
       dir*(x.c-(dir===1?prior.h:prior.l))>0)
      active.push({dir,lo:prior.l,hi:prior.h,kind:'오더블록'});
  }
  return active;
}
function snapshot(rows,i,ms){
  if(i<49)return null;
  const b=rows.slice(Math.max(0,i-199),i+1);
  const x=b.at(-1),atr=core.wilderAtr(b,14),scale=atr.at(-1);
  const prior=b.slice(-21,-1),meanV=prior.reduce((n,y)=>n+y.v,0)/20;
  const context=core.frameContext(b,ms,x.t+ms);
  if(!context||!(scale>0))return null;
  return {x,scale,meanV,regime:context.regime,flow:context.flow,
    vp:core.volumeProfile(b),fib:core.fibAnchors(b),zones:zones(b,atr),
    high:Math.max(...prior.map(y=>y.h)),low:Math.min(...prior.map(y=>y.l))};
}
function evidence(s,z){
  if(!s)return null;
  const {x,scale,meanV,regime,flow,vp,fib,high,low}=s;
  const {p,half,dir}=z;
  const near=v=>Math.abs(v-p)<=half;
  const tags=[];
  if(vp){
    const names=['poc','vah','val'].filter(k=>near(vp[k]));
    if(names.length)tags.push(names.join('/').toUpperCase());
  }
  if(fib && fib.hi-fib.lo>=scale && fib.up===(dir===1)){
    const names=['50','618','786'].filter(k=>near(fib['g'+k]));
    if(names.length)tags.push('Fib '+names.map(k=>'0.'+k).join('/'));
  }
  for(const kind of ['오더블록','FVG']){
    if(s.zones.some(a=>a.kind===kind&&a.dir===dir&&a.lo<=p+half&&a.hi>=p-half))tags.push(kind);
  }
  const touch=x.l<=p+half&&x.h>=p-half;
  if(touch){
    if(dir===1?x.l<low && x.c>low:x.h>high && x.c<high)tags.push('스윕 복귀');
    if(flow?.divergence && dir*flow.delta>0)tags.push('CVD 역행');
    if(meanV>0 && x.v>=1.5*meanV && dir*(x.c-x.o)>0 && dir*(x.c-p)>0)tags.push('거래량 반응');
  }
  return {tags,regime,qualified:tags.length>=2,flowAvailable:!!flow};
}
function highlight(book,obs){
  if(!obs?.qualified)return false;
  const delta=compare(book),local=compare(book.regimes[obs.regime]);
  return delta!==null && delta>=5 && local!==null && local>=5;
}
const api={ledger,record,compare,zones,snapshot,evidence,highlight};
if(typeof module==='object')module.exports=api;else root.OmniEvidence=api;
})(globalThis);
