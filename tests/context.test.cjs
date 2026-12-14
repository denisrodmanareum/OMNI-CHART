const {test}=require('node:test');
const assert=require('node:assert/strict');
const {frameContext,failedBreak,flowDelta,analogDirections,reversalRadar}=require('../core.js');
const {MarketClient}=require('../market.js');
const step=300000;
const series=(n=120,slope=1)=>Array.from({length:n},(_,i)=>{
  const c=250+i*slope;
  return {t:i*step,ct:(i+1)*step-1,o:c-slope,h:c+1,l:c-1,c,v:10,buy:7};
});
test('CVD signed base volume, ratio, mismatch and missing values',()=>{
  const b=series(12,-1);
  assert.deepEqual(flowDelta(b),{delta:48,pct:40,divergence:true});
  for(const buy of [null,undefined,11,NaN,-1]){
    b[3].buy=buy; assert.equal(flowDelta(b),null);
  }
});
test('REST reads base taker amount, not quote amount',async()=>{
  const client=new MarketClient(async()=>({ok:true,json:async()=>[[0,'2','3','1','2','10',299999,20,100,'7','14']]}));
  const [bar]=await client.klines('ETHUSDT','5m');
  assert.equal(bar.buy,7);
});
test('trend and stale, incomplete and gapped data',()=>{
  const b=series(),now=b.length*step;
  const x=frameContext(b,step,now);
  assert.equal(x.regime,'상승 추세');
  assert.equal(frameContext(series(120,-1),step,now).dir,-1);
  assert.equal(frameContext(series(120,0),step,now).regime,'횡보');
  assert.deepEqual(frameContext([...b,{ct:now+step-1,c:1}],step,now),x);
  assert.equal(frameContext(b,step,now+step),null);
  b.splice(99,1);
  assert.equal(frameContext(b,step,now),null);
});
test('failed breakout requires a return inside prior range',()=>{
  const b=series(21,0), x=b.at(-1);
  assert.equal(failedBreak(b),null);
  x.h=255;assert.equal(failedBreak(b),'상단 돌파 실패');
  x.c=254;assert.equal(failedBreak(b),null);
  x.c=250;x.l=244;assert.equal(failedBreak(b),'양방향 이탈 후 복귀');
  x.h=250;assert.equal(failedBreak(b),'하단 이탈 후 회복');
});
test('historical directions exclude unresolved cases and separate flat outcomes',()=>{
  for(const [d,key] of [[1,'up'],[0,'flat'],[-1,'down']]){
    const a=analogDirections(series(120,d));
    assert.equal(a.count,25);
    assert.equal(a[key],a.count);
  }
  assert.equal(analogDirections(series(15)),null);
});
for(const dir of [1,-1]) test('price band is mirrored and requires enough hits '+dir,()=>{
  const b=series(501,0);
  for(let i=20;i<=500;i+=20){
    const x=b[i];x.c-=3*dir;x.l=x.c-1;x.h=x.c+1;
  }
  assert.equal(reversalRadar(b.slice(0,61)).band,null);
  const x=reversalRadar(b);
  assert.equal(x.dir,dir);
  assert.ok(x.band[0]<=x.band[1]);
  assert.ok(x.band.every(v=>dir*(x.origin-v)>0));
});
test('two-bar whipsaw uses the range before the breakout',()=>{
  const b=series(22,0),prev=b.at(-2);
  prev.c=prev.h=255;
  assert.equal(failedBreak(b),'상단 돌파 후 다음 봉 복귀');
  prev.h=250;prev.c=prev.l=245;
  assert.equal(failedBreak(b),'하단 이탈 후 다음 봉 회복');
});
