'use strict';
const v9Money=v=>v.toLocaleString('en-US',{maximumFractionDigits:0});
const tradeLimits=[10000,50000,100000,500000,1000000];
let tradeLimit=store.get('omni-large-limit',100000);
if(!tradeLimits.includes(tradeLimit))tradeLimit=100000;
let feed=null;
function stopFeed(){
  const old=feed;feed=null;
  if(!old)return;
  for(const timer of old.timers)clearTimeout(timer);
  for(const socket of old.sockets)socket.close();
}
function startFeed(){
  stopFeed();
  const symbol=state.data.symbol;
  const f=feed={symbol,sockets:new Set(),timers:new Set(),trades:[],history:[],book:null,
    bookAt:0,tradeAt:0,lastId:-1};
  function open(kind){
    if(feed!==f)return;
    const book=kind==='book';
    const url=(book?'wss://fstream.binance.com/public/ws/':AngelMarket.FUTURES_WS)
      +symbol.toLowerCase()+(book?'@depth20@500ms':'@aggTrade');
    function retry(){
      if(feed!==f)return;
      if(book){f.book=null;f.bookAt=0;}else f.tradeAt=0;
      const timer=setTimeout(()=>{f.timers.delete(timer);open(kind);},15000);
      f.timers.add(timer);
    }
    let ws;
    try{ws=new WebSocket(url);}catch{retry();return;}
    f.sockets.add(ws);
    ws.onclose=()=>{f.sockets.delete(ws);retry();};
    ws.onmessage=e=>{
      if(feed!==f)return;
      let x;
      try{x=JSON.parse(e.data);}catch{return;}
      if(book){
        const levels=OmniV9.depth(x,symbol);
        if(levels){f.book=levels;f.bookAt=Date.now();}
      }else{
        const t=OmniV9.trade(x,symbol);
        if(!t||t.id<=f.lastId)return;
        f.lastId=t.id;f.tradeAt=Date.now();
        if(t.value>=tradeLimit){f.trades.unshift(t);f.trades.length=Math.min(5,f.trades.length);}
      }
    };
  }
  open('book');open('trade');
}
function heatHtml(f,now){
  if(!f.book||now-f.bookAt>5000)return '<div class="note">최근 호가 대기 · 5초 이상 지연 시 숨김</div>';
  const bucket=Math.floor(now/5000);
  if(f.history.at(-1)?.bucket!==bucket)f.history.push({bucket,levels:f.book});
  else f.history.at(-1).levels=f.book;
  f.history=f.history.filter(x=>bucket-x.bucket<12);
  const rows=[-1,1].flatMap(dir=>f.book.filter(x=>x.dir===dir)
    .sort((a,b)=>b.value-a.value).slice(0,4).sort((a,b)=>b.price-a.price));
  const max=Math.max(...f.history.flatMap(x=>x.levels.map(y=>y.value)));
  const history=new Map(f.history.map(x=>[x.bucket,x.levels]));
  return rows.map(x=>{
    const buy=x.dir===1;
    const cells=Array.from({length:12},(_,i)=>{
      const level=history.get(bucket-11+i)?.find(y=>y.price===x.price&&y.dir===x.dir);
      const opacity=level?0.12+0.88*Math.sqrt(level.value/max):0;
      return `<i style="background:${buy?'#21cfaa':'#fc677c'};opacity:${opacity}" title="${level?v9Money(level.value)+' USDT':'관측 없음'}"></i>`;
    }).join('');
    return `<div class="depth-line"><span class="${buy?'L':'S'}">${price(x.price)}</span><div class="depth-map">${cells}</div><span>${v9Money(x.value)}</span></div>`;
  }).join('');
}
function paintFeed(){
  const f=feed,now=Date.now();
  if(!f||!state.ready||f.symbol!==state.sym||!$('heat9')||document.hidden)return;
  const bucket=Math.floor(now/H4);
  if(f.bucket!==bucket){f.bucket=bucket;drawScanner9();}
  $('heat9').innerHTML=heatHtml(f,now);
  $('flow9').textContent=!f.tradeAt?'체결 연결 대기':now-f.tradeAt>15000?'최근 체결 수신 지연':'체결 수신 중';
  $('prints9').innerHTML=f.trades.map(t=>`<div class="row"><span>${clock(t.t)}</span><span class="${t.dir===1?'L':'S'}">${t.dir===1?'매수':'매도'} ${v9Money(t.value)}</span><span>${price(t.price)}</span></div>`).join('')||'<div class="note">기준 이상 체결 대기</div>';
}
setInterval(paintFeed,1000);
function tapeCard(){
  return `<section class="card"><h3>대량 체결 <span class="eyebrow" id="flow9">연결 대기</span></h3>
  <div class="row"><label for="limit9">최소 금액 · USDT</label><select id="limit9">${tradeLimits.map(v=>`<option value="${v}" ${v===tradeLimit?'selected':''}>${v9Money(v)}</option>`).join('')}</select></div>
  <div id="prints9"></div><p class="note">KST · 주도 방향과 금액 · 체결가 순서입니다. 연결 이후 최근 5건이며 거래소 집계 체결로 개인을 식별할 수 없습니다.</p>
  <h3>호가 유동성 <span class="eyebrow">60초 · USDT</span></h3><div id="heat9"></div>
  <p class="note">매도(빨강)·매수(초록) 각 20호가 중 현재 잔량 상위 4개 가격입니다. 오른쪽이 최신이며 5초 단위로 밝을수록 대기 금액이 큽니다. 빈칸은 미관측입니다.</p></section>`;
}
let score9=[],scoreSaved9=true;
function record9(){
  const key='omni-v9-times-'+state.data.symbol;
  const saved=store.get(key,[]);
  const valid=Array.isArray(saved)?saved.filter(x=>x&&Number.isFinite(x.start)&&Number.isFinite(x.until)&&
    x.until===x.start+6*H4&&Array.isArray(x.window)&&x.window.length===2&&x.window.every(Number.isFinite)&&
    [1,-1].includes(x.dir)&&Number.isFinite(x.level)&&Number.isFinite(x.seen)):[];
  score9=OmniV9.track(valid,result.fresh?result.radar:null,state.data.h4,Date.now());
  scoreSaved9=store.set(key,score9);
}
const shortTime9=t=>fullKst(t).slice(5);
function scoreCard9(){
  const labels={pending:'관찰 중',hit:'시간 일치',outside:'시간 밖',expired:'미충족',gap:'자료 누락'};
  const totals=[1,-1].map(dir=>{
    const a=score9.filter(x=>x.dir===dir);
    const hits=a.filter(x=>x.status==='hit').length;
    const n=a.filter(x=>['hit','outside','expired'].includes(x.status)).length;
    return `<div class="row"><span>${dir===1?'반등':'반락'} 시간 일치</span><strong>${hits} / ${n}건 · ${n>=20?(hits/n*100).toFixed(1)+'%':'표본 부족'}</strong></div>`;
  }).join('');
  return `<section class="card"><h3>예측 검증 <span class="eyebrow">4H · KST</span></h3>${totals}
    ${scoreSaved9?'':'<p class="warn">브라우저 저장 실패 · 기록 유지 불가</p>'}
    ${score9.slice(-4).reverse().map(x=>`<div class="note"><strong>${x.dir===1?'반등':'반락'} · ${labels[x.status]}</strong> · 기록 ${shortTime9(x.seen)}<br>예상 ${[...new Set(x.window.map(shortTime9))].join(' ~ ')}<br>실제 ${x.actual?shortTime9(x.actual):'—'}</div>`).join('')}
    <p class="note">이 브라우저에서 본 종목별 첫 예상 시간대를 최대 200건 저장합니다. 6봉 내 미충족과 시간 밖 확인은 실패, 관찰 중과 누락은 제외합니다. 방향별 완료 20건부터 비율을 표시합니다.</p></section>`;
}
function drawScanner9(){
  const box=$('scan9');if(!box)return;
  const list=watchList(),now=Date.now(),bucket=Math.floor(now/H4)*H4;
  const rows=state.watch.filter(w=>w&&list.includes(w.s)).map(w=>
    w.s===state.data?.symbol && result?.fresh && result.asOf===bucket && !state.analysisStale
      ?{s:w.s,asOf:result.asOf,radar:result.radar}:w);
  const valid=rows.filter(w=>!w.err&&!w.analysisStale&&w.asOf===bucket);
  const found=OmniV9.scan(valid,now);
  box.innerHTML=`<div class="note">${state.watchLoaded?'분석 완료':'분석 중'} · 최신 ${valid.length}/${list.length}종목 · 신규순</div>`+
    (found.map(w=>`<div class="row"><button class="pick" data-scan="${escapeHtml(w.s)}">${escapeHtml(w.s.slice(0,-4))}</button>
    <span class="${w.radar.dir===1?'L':'S'}">${w.radar.dir===1?'반등':'반락'}</span><span>${price(w.radar.level,w.s)} ${w.radar.dir===1?'이상':'이하'}</span></div>`).join('')||
    '<div class="note">확인 대기 중인 후보 없음</div>')+
    '<div class="note">★ 관심 종목 · 4H 마감 확인가 · 선택하면 차트 이동</div>';
  for(const button of box.querySelectorAll('[data-scan]'))button.onclick=()=>switchSym(button.dataset.scan);
}
function divCard9(events){
  const x=events.at(-1);
  return `<section class="card"><h3>관심 종목 스캐너 <span class="eyebrow">4H</span></h3><div id="scan9"></div>
    <h3>RSI 다이버전스 <span class="eyebrow">${state.tf.toUpperCase()} · RSI 14</span></h3>
    ${x?`<span class="${x.dir===1?'L':'S'}">최근 ${x.dir===1?'상승':'하락'}형 · RSI ${x.from.toFixed(1)} → ${x.to.toFixed(1)}</span><p class="note">${fullKst(x.at)} KST 확인</p>`:'<div class="note">조회 구간 내 확정 없음</div>'}
    <div class="note">가격과 RSI의 고점·저점 방향이 엇갈린 뒤 3봉 마감 시 표시합니다. 신규 매매 신호와 별개입니다.</div></section>`;
}
