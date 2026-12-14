// Pure computations shared by the browser and deterministic tests.
(function(root){
'use strict';
const core=typeof module==='object'?require('./core.js'):root.AngelCore;
const H4=14400000;
function divergences(b,step,now){
  const closed=core.contiguousTail(b.filter(x=>x.ct<now),step);
  const values=core.rsi(closed,14),events=[];
  for(const dir of [1,-1]){
    const key=dir===1?'l':'h';
    let prev=null;
    for(let i=14;i+3<closed.length;i++){
      const p=closed[i][key];
      if(closed.slice(i-3,i+4).some((x,k)=>k!==3 && dir*(x[key]-p)<=0))continue;
      if(prev!==null && i-prev<=40 && dir*(p-closed[prev][key])<0 && dir*(values[i]-values[prev])>=3){
        const end=closed[i+3];
        events.push({dir,t:end.t,at:end.ct+1,pivot:closed[i].t,from:values[prev],to:values[i]});
      }
      prev=i;
    }
  }
  return events.sort((a,b)=>a.at-b.at);
}
function trade(x,symbol){
  const value=Number(x.p)*Number(x.q);
  if(x.s!==symbol || x.e!=='aggTrade'||typeof x.m!=='boolean'||!Number.isFinite(x.T)||
     !Number.isFinite(x.a)||!Number.isFinite(value)||!(x.p>0&&x.q>0))return null;
  return {value,id:x.a,dir:x.m?-1:1,t:x.T,price:+x.p};
}
function depth(x,symbol){
  if(x.s!==symbol||!Array.isArray(x.a)||!Array.isArray(x.b))return null;
  const levels=[];
  for(const [dir,rows] of [[1,x.b],[-1,x.a]]){
    if(!rows.length)return null;
    for(const row of rows.slice(0,20)){
      if(!Array.isArray(row))return null;
      const [price,size]=row.map(Number);
      if(!(price>0&&size>0&&Number.isFinite(price*size)))return null;
      levels.push({price,dir,value:price*size});
    }
  }
  return levels;
}
// Freeze only prospective estimates seen in this browser. Never revise a forecast
// or count an unobserved first touch across a gap.
function track(old,radar,bars,now){
  const list=old.map(x=>({...x}));
  const byOpen=new Map(bars.filter(b=>b.ct<now).map(b=>[b.t,b]));
  for(const x of list){
    if(x.status!=='pending')continue;
    for(let t=x.start;t<x.until && t+H4<=now;t+=H4){
      const b=byOpen.get(t);
      if(!b){x.status='gap';break;}
      if(x.dir*(b.c-x.level)>=0){
        x.actual=t+H4;
        x.status=x.actual>=x.window[0]&&x.actual<=x.window[1]?'hit':'outside';
        break;
      }
      if(t+H4===x.until)x.status='expired';
    }
  }
  if(radar?.window && !radar.confirmed && radar.window[0]>now &&
    !list.some(x=>x.start===radar.start)){
    const {start,level,dir,until,window}=radar;
    list.push({start,level,dir,until,window:[...window],seen:now,status:'pending'});
  }
  return list.slice(-200);
}
function scan(rows,now){
  return rows.filter(w=>w&&!w.err&&!w.analysisStale&&w.asOf===Math.floor(now/H4)*H4&&
    w.radar&&!w.radar.confirmed&&w.radar.until>now).sort((a,b)=>b.radar.start-a.radar.start);
}
const api={divergences,trade,depth,track,scan};
if(typeof module==='object')module.exports=api;else root.OmniV9=api;
})(globalThis);
