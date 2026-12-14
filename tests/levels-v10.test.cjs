const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build,boundary,overlap}=require('../levels-v10.js');
const {groupAxisLevels}=require('../core.js');
const minute=60000;
function fixture(n=180,ms=minute,offset=0){
  return Array.from({length:n},(_,i)=>{
    const c=100+5*Math.cos(i*Math.PI/10);
    return {t:offset+i*ms,ct:offset+(i+1)*ms-1,c,h:c+.5,l:c-.5};
  });
}
function analyse(b,n=b.length){return build(b,'1m',minute,n*minute,.1);}
test('separate upper and lower zones survive multiple confirmed reactions',()=>{
  const r=analyse(fixture());
  assert.equal(r.sup[0].p,94.5);
  assert.equal(r.res[0].p,105.5);
  assert.ok(r.sup[0].strong && r.res[0].strong);
  assert.deepEqual(r.stats.sup,{tests:8,hits:8});
});
test('pivot is not backdated and incomplete candle cannot change a prior result',()=>{
  const b=fixture();
  assert.equal(analyse(b,35).sup[0].touches,1);
  assert.equal(analyse(b,36).sup[0].touches,2);
  const expected=analyse(b,50);
  Object.assign(b[50],{h:500,l:1,c:2});
  assert.deepEqual(analyse(b,50),expected);
  assert.equal(expected.sup[0].t,16*minute);
});
test('retired zone is absent but its first closing breach stays in denominator',()=>{
  const b=fixture(50),before=analyse(b);
  b.push({t:50*minute,ct:51*minute-1,h:96,l:90,c:91});
  const after=analyse(b);
  assert.equal(after.sup.length,0);
  assert.equal(after.stats.sup.tests,before.stats.sup.tests+1);
  assert.equal(after.stats.sup.hits,before.stats.sup.hits);
});
test('time in a zone gives one expired observation, pending cases excluded',()=>{
  const b=fixture(60);
  for(const x of b.slice(48))Object.assign(x,{c:94.6,h:94.7,l:94.4});
  const prior=analyse(b,48).stats.sup;
  assert.deepEqual(analyse(b,51).stats.sup,prior);
  assert.deepEqual(analyse(b).stats.sup,{tests:prior.tests+1,hits:prior.hits});
});
test('week boundary Monday 00 UTC, no partial week or stale labels',()=>{
  const day=86400000,w=7*day;
  const b=fixture(70,w,4*day),now=b.at(-1).ct+1;
  assert.equal(boundary(now+w-1,w),now);
  assert.ok(build(b,'1w',w,now+day));
  assert.equal(build(b,'1w',w,now+w),null);
  assert.equal(analyse(fixture(20)),null);
  const gap=fixture();gap.splice(160,1);
  assert.equal(analyse(gap,180),null);
});
test('price zone intersection and fixed support role before a closing breach',()=>{
  assert.equal(overlap({p:11,half:1},[{p:13,half:1}]),true);
  assert.equal(overlap({p:11,half:.1},[{p:13,half:1}]),false);
  assert.equal(groupAxisLevels([{p:100,side:'sup'}],98,1)[0].side,'sup');
});
test('upper and lower screens stay bounded in volatile data',()=>{
  const b=fixture(1000);
  for(const [i,x] of b.entries()){
    const drift=13*Math.sin(i/50);x.c+=drift;x.l+=drift;x.h+=drift;
  }
  const v=analyse(b);
  assert.equal(v.count,480);
  for(const group of [v.sup,v.res]){
    assert.ok(group.length<=2);
    for(const z of group)assert.ok(z.hits<=z.tests&&z.half>=.1);
  }
});
