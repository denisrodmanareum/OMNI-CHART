const test=require('node:test');
const assert=require('node:assert/strict');
const e=require('../evidence-v11.js');
const levels=require('../levels-v10.js');
const minute=60000;
function fixture(n=300){
  return Array.from({length:n},(_,i)=>{
    const c=100+5*Math.cos(i*Math.PI/10);
    return {t:i*minute,ct:(i+1)*minute-1,o:c-.2,h:c+.5,l:c-.5,c,v:10,buy:6};
  });
}
const base={scale:1,regime:'횡보',zones:[],x:{o:99,l:97,h:102,c:101,v:20},low:98,high:120,meanV:10,flow:{divergence:true,delta:2}};
const support={dir:1,p:100,half:.5};
test('multiple profile and fibonacci ratios cast one vote per family',()=>{
  const s={...base,vp:{poc:100,val:99.9,vah:100.1},fib:{up:true,hi:105,lo:95,g50:100,g618:100,g786:100}};
  const o=e.evidence(s,support);
  assert.equal(o.tags.length,5);
  assert.deepEqual(o.tags.slice(0,2),['POC/VAH/VAL','Fib 0.50/0.618/0.786']);
  assert.ok(o.qualified);
});
test('no flow or volume evidence on a distant level',()=>{
  const x=e.evidence(base,{...support,p:90});
  assert.equal(x.tags.length,0);
  assert.equal(e.evidence({...base,flow:null},support).flowAvailable,false);
});
test('resistance uses mirrored wick, signed flow and volume',()=>{
  const s={...base,high:101,x:{o:102,h:103,c:99,l:98,v:18},flow:{divergence:true,delta:-2}};
  assert.deepEqual(e.evidence(s,{...support,dir:-1}).tags,['스윕 복귀','CVD 역행','거래량 반응']);
});
test('three-candle gap narrows then disappears after full fill and broken block retires',()=>{
  const b=[{h:100,l:97},{o:100,c:99,l:98,h:101},{l:102,h:106,o:102,c:105}];
  const read=()=>e.zones(b,b.map(()=>1));
  assert.equal(read().length,2);
  b.push({o:103,h:104,l:101,c:103});
  assert.equal(read().find(x=>x.kind==='FVG').hi,101);
  b.push({o:103,h:103,l:97,c:97});
  assert.equal(read().length,0);
});
test('no differences or stars without both sufficient samples and same-regime lift',()=>{
  const b=e.ledger(),obs={qualified:true,regime:'상승 추세',tags:['FVG','스윕 복귀']};
  for(let i=0;i<19;i++){
    e.record(b,obs,true);
    e.record(b,{...obs,qualified:false,tags:[]},false);
  }
  assert.equal(e.compare(b),null);
  assert.equal(e.highlight(b,obs),false);
  e.record(b,obs,true);e.record(b,{...obs,qualified:false,tags:[]},false);
  assert.equal(e.compare(b),50);
  assert.equal(b.byTag.FVG.tests,20);
  assert.equal(e.highlight(b,obs),true);
  assert.equal(e.highlight(b,{...obs,regime:'횡보'}),false);
  assert.equal(e.highlight(b,{...obs,qualified:false}),false);
  for(let i=0;i<20;i++){
    e.record(b,obs,false);
    e.record(b,{...obs,qualified:false,tags:[]},true);
  }
  assert.equal(e.highlight(b,obs),false);
});
test('current candle and future mutations cannot alter historical comparison',()=>{
  const b=fixture(),now=240*minute;
  const expected=levels.build(b.slice(0,240),'1m',minute,now);
  for(const x of b.slice(240))Object.assign(x,{h:300,l:1,c:50,v:5000});
  assert.deepEqual(levels.build(b,'1m',minute,now),expected);
  for(const k of ['sup','res']){
    const book=expected.books[k];
    assert.ok(book.base.tests>0 && book.base.tests<=expected.stats[k].tests);
    assert.ok(book.filtered.tests<=book.base.tests);
    assert.equal(Object.values(book.regimes).reduce((n,x)=>n+x.base.tests,0),book.base.tests);
  }
});
test('immediate breach counts in V10 only',()=>{
  const b=fixture(88);
  const before=levels.build(b,'1m',minute,88*minute);
  b.push({t:88*minute,ct:89*minute-1,o:96,h:96,c:90,l:88,v:50,buy:2});
  const after=levels.build(b,'1m',minute,89*minute);
  assert.equal(after.stats.sup.tests,before.stats.sup.tests+1);
  assert.equal(after.books.sup.base.tests,before.books.sup.base.tests);
});
test('weekly features respect Monday UTC',()=>{
  const w=604800000,offset=345600000;
  const b=fixture(60).map((x,i)=>({...x,t:offset+i*w,ct:offset+(i+1)*w-1}));
  assert.ok(e.snapshot(b,59,w).regime);
});
