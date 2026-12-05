const {test}=require('node:test');
const assert=require('node:assert/strict');
const {volumeProfile}=require('../core.js');
const bar=(l,h,v,c=(l+h)/2)=>({o:c,h,l,c,v});
const close=(a,b)=>Math.abs(a-b)<1e-9;

test('volume is spread evenly across each candle range and conserved',()=>{
  const vp=volumeProfile([bar(100,110,10),bar(100,110,30)],10);
  assert.equal(vp.rows.length,10);
  assert.ok(close(vp.total,40));
  for(const row of vp.rows)assert.ok(close(row.v,4));
});

test('POC is the busiest price row and the value area holds at least 70%',()=>{
  // Heavy trading at 104-105, light elsewhere.
  const bars=[bar(100,110,10),bar(104,105,100),bar(104,105,100),bar(108,110,5)];
  const vp=volumeProfile(bars,10);
  assert.ok(vp.poc>104&&vp.poc<105);
  const inside=vp.rows.filter(r=>r.inVa).reduce((a,r)=>a+r.v,0);
  assert.ok(inside>=vp.total*0.7);
  assert.ok(vp.val<=104&&vp.vah>=105);
  assert.equal(vp.rows.filter(r=>r.isPoc).length,1);
});

test('value area grows toward the heavier neighbour first',()=>{
  // Rows of width 1 from 0 to 5: volumes 1, 2, 10, 6, 1.
  const vols=[1,2,10,6,1];
  const bars=vols.map((v,i)=>bar(i,i+1,v));
  const vp=volumeProfile(bars,5,0.8);
  // Starts at 10, takes the heavier 6 above (not the 2 below): 16 of 20 = 80% reached.
  assert.ok(close(vp.val,2)&&close(vp.vah,4));
});

test('flat candles, zero volume and too little data are handled',()=>{
  assert.equal(volumeProfile([],10),null);
  assert.equal(volumeProfile([bar(100,100,5)],10),null);
  assert.equal(volumeProfile([bar(100,100,5),bar(100,100,5)],10),null);
  const vp=volumeProfile([bar(100,110,0),bar(100,110,4),bar(105,105,6,105)],10);
  assert.ok(close(vp.total,10));
  assert.ok(vp.poc>105&&vp.poc<106);
});
