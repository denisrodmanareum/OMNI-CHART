const test=require('node:test');
const assert=require('node:assert/strict');
const {trade,depth,track,scan,divergences}=require('../signals-v9.js');
const H=14400000;
const radar={start:0,level:100,dir:1,window:[2*H,3*H],until:6*H};
const bars=Array.from({length:6},(_,i)=>({t:i*H,ct:(i+1)*H-1,c:90}));
const log=()=>track([],radar,[],1);
test('first displayed window is frozen and no retroactive registration',()=>{
  assert.deepEqual(track(log(),{...radar,window:[H,4*H]},[],3),log());
  assert.deepEqual(track([],radar,bars,2*H),[]);
  assert.deepEqual(track([],{...radar,window:null},[],0),[]);
});
test('score first close only and exclude incomplete observation',()=>{
  const path=bars.map((b,i)=>({...b,c:i>=1?100:90}));
  assert.equal(track(log(),null,path,2*H-1)[0].status,'pending');
  assert.equal(track(log(),null,path,2*H)[0].status,'hit');
  assert.equal(track(log(),null,path.slice(1),6*H)[0].status,'gap');
  assert.equal(track(log(),null,bars,6*H)[0].status,'expired');
  assert.equal(track(log(),null,path.map(b=>({...b,c:100})),6*H)[0].status,'outside');
});
test('pullback score uses reversed price comparison',()=>{
  const x=track([],{...radar,dir:-1},[],1);
  const path=bars.map((b,i)=>({...b,c:i<2?110:98}));
  assert.equal(track(x,null,path,6*H)[0].actual,3*H);
});
test('scanner excludes stale and confirmed rows',()=>{
  const row={asOf:0,radar};
  assert.deepEqual(scan([row,{...row,analysisStale:true},{...row,radar:{...radar,confirmed:1}},{...row,err:true}],1),[row]);
  assert.deepEqual(scan([row],H),[]);
});
test('trade side, amount and symbol guard',()=>{
  const x={e:'aggTrade',s:'ETHUSDT',p:'3000',q:'50',a:1,T:1,m:true};
  assert.equal(trade(x,x.s).value,150000);
  assert.equal(trade(x,x.s).dir,-1);
  assert.equal(trade({...x,m:false},x.s).dir,1);
  assert.equal(trade(x,'BTCUSDT'),null);
  assert.equal(trade({...x,q:'NaN'},x.s),null);
});
test('order book quantities become USDT values and invalid frames are ignored',()=>{
  const x={s:'A',a:[[11,10]],b:[[10,2]]};
  assert.deepEqual(depth(x,'A').map(y=>y.value),[20,110]);
  assert.equal(depth(x,'B'),null);
  assert.equal(depth({...x,b:[]},'A'),null);
  assert.equal(depth({...x,a:[[1,-1]]},'A'),null);
});
for(const dir of [1,-1])test('RSI pivot needs three closed right bars '+dir,()=>{
  const b=Array.from({length:29},(_,i)=>{
    const c=100+dir*(i<=16?-i:i-28);
    return {c,l:c-1,h:c+1,t:i*10,ct:i*10+9};
  });
  b[25][dir===1?'l':'h']=100-dir*20;
  assert.equal(divergences(b,10,289).length,0);
  assert.equal(divergences(b,10,290).at(-1).dir,dir);
  assert.equal(divergences(b,10,290).at(-1).at,290);
});
