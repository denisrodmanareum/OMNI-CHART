const test=require('node:test');
const assert=require('node:assert/strict');
const {directionSignal,reversalRadar,analyze}=require('../core.js');
const H4=14400000;
function fixture(n,dir=1){
  const prices=Array(20).fill(100);
  for(let j=0;j<n;j++){
    const delay=[1,2,3,7][j%4];
    prices.push(...Array(delay).fill(100-dir*3),...Array(20-delay).fill(100));
  }
  prices.push(100-dir*3);
  return prices.map((c,i)=>({t:i*H4,ct:(i+1)*H4-1,c,o:c,h:c+.5,l:c-.5,v:10}));
}
for(const d of [1,-1]){
  test('historical distribution with failures '+d,()=>{
    const b=fixture(24,d),x=reversalRadar(b);
    assert.equal(x.dir,d);
    assert.deepEqual([x.count,x.hits],[24,18]);
    assert.deepEqual(x.window,[x.start+H4,x.start+3*H4]);
    const y=reversalRadar([...b,{...b.at(-1),t:x.start}]);
    assert.deepEqual([y.count,y.hits],[18,12]);
    assert.equal(y.window,null);
    assert.equal(reversalRadar([...b,{t:x.start,c:100,h:100.5,l:99.5}]).confirmed,x.start+H4);
  });
  test('new aligned cross only '+d,()=>{
    const signals=[{dir:d,t:H4,mod:'4H'}];
    assert.equal(directionSignal(d,d,signals,H4,true).dir,d);
    for(const [a,b,t,f] of [[-d,d,H4,true],[0,d,H4,true],[d,d,2*H4,true],[d,d,H4,false]])
      assert.equal(directionSignal(a,b,signals,t,f).dir,0);
  });
}
test('insufficient cases, expiration and flat prices',()=>{
  const b=fixture(3);
  assert.equal(reversalRadar(b).window,null);
  assert.equal(reversalRadar(b.slice(0,20)),null);
  for(let k=0;k<6;k++) b.push({...b.at(-1),t:b.at(-1).t+H4});
  assert.equal(reversalRadar(b),null);
});
test('unfinished spike excluded and old snapshot suppressed',()=>{
  const b=fixture(24).slice(),now=b.length*H4,day=6*H4;
  const d=Array.from({length:42},(_,i)=>({...b[0],t:(Math.floor(now/day)-42+i)*day,ct:(Math.floor(now/day)-41+i)*day-1}));
  const x=analyze(b,d,now);
  assert.ok(x.radar.window);
  assert.deepEqual(analyze([...b,{t:now,ct:now+H4-1,h:999,c:900,l:1}],d,now).radar,x.radar);
  assert.equal(analyze(b,d,now+H4).radar,null);
});
