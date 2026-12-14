'use strict';
const levelLabels={'1m':'1분','5m':'5분','15m':'15분','1h':'1시간','4h':'4시간','1d':'일봉','1w':'주봉'};
const levelFrames=Object.keys(levelLabels);
function levelView(tf,now){
  const entry=tf===state.tf?local?.levels10:contextCache?.data===state.data?contextCache.levels[tf]:null;
  return entry?.asOf===OmniLevels.boundary(now,TF_SEC[tf]*1000)?entry:null;
}
function updateLevels10(){
  const el=$('levels10');
  if(!el||!state.ready||!bars.length)return;
  const now=Date.now(),px=bars.at(-1).c;
  const views=Object.fromEntries(levelFrames.map(tf=>[tf,levelView(tf,now)]));
  const curr=views[state.tf],fmt=v=>price(v);
  function priceCell(z){
    if(!z)return '—';
    const live=navigator.onLine && now-state.lastTick<=30000;
    const flag=!live?'':z.dir*(px-z.p)<-z.half?'이탈 중':Math.abs(px-z.p)<=z.half?'접근':'';
    return fmt(z.p)+(z.strong?' ◆':'')+(flag?'<br><small>'+flag+'</small>':'');
  }
  const table=levelFrames.map(tf=>{
    const entry=views[tf];
    return `<tr class="${tf===state.tf?'current':''}"><td><button class="pick" data-srtime="${tf}" aria-label="${levelLabels[tf]} 차트 열기">${levelLabels[tf]}</button></td>`+
      (entry?`<td class="L">${priceCell(entry.sup[0])}</td><td class="S">${priceCell(entry.res[0])}</td>`:
       '<td colspan="2" class="muted">자료 대기</td>')+'</tr>';
  }).join('');
  const detail=['sup','res'].map(side=>{
    const label=side==='sup'?'지지':'저항';
    return (curr?.[side]||[]).map((z,i)=>{
      const higher=levelFrames.filter(tf=>TF_SEC[tf]>TF_SEC[state.tf]&&views[tf]&&OmniLevels.overlap(z,views[tf][side]));
      const live=Date.now()-state.lastTick>30000||!navigator.onLine?'시세 지연':
        z.dir*(px-z.p)<-z.half?'이탈 · 마감 대기':Math.abs(px-z.p)<=z.half?'구간 진입':'';
      return `<div class="sr-detail"><div class="row"><strong class="${side==='sup'?'L':'S'}">${label} ${i+1}</strong>
        <span>${fmt(Math.max(0,z.p-z.half))} – ${fmt(z.p+z.half)}</span></div>
        <div class="note">${live?live+' · ':''}피벗 ${z.touches}회 · 최근접 반응 ${z.hits}/${z.tests}회${higher.length?' · '+higher.map(t=>levelLabels[t]).join('·')+' 겹침':''}</div></div>`;
    }).join('');
  }).join('');
  const summary=curr?['sup','res'].map(side=>{
    const {tests,hits}=curr.stats[side];
    return (side==='sup'?'지지':'저항')+' '+hits+'/'+tests+(tests>=20?' ('+Math.round(100*hits/tests)+'%)':' 표본 부족');
  }).join(' · '):'최신 마감 봉 대기';
  const html=`<table><thead><tr><th>주기</th><th>가까운 지지</th><th>가까운 저항</th></tr></thead><tbody>${table}</tbody></table>
    <div class="note">주기를 누르면 이동합니다. — 확정선 없음. ◆ 반응 2회 이상·관측 비율 60% 이상</div>
    ${detail||'<div class="note">확정 구간 대기</div>'}
    <div class="sr-history">${levelLabels[state.tf]} · ${curr?.count||0}봉 과거 반응<br>${summary}</div>
    <div class="note">직전 최근접 구간에 재접근한 뒤 다음 3봉 안에 중심에서 0.75 ATR 이상(최소 구간 폭) 되돌린 종가를 집계합니다. 종가 이탈은 실패입니다. 각 방향 20건부터 비율을 표시하며 미래 확률과 다릅니다.</div>`;
  if(el._last===html)return;
  el._last=html;el.innerHTML=html;
  for(const btn of el.querySelectorAll('[data-srtime]'))btn.onclick=()=>$('tf').querySelector('[data-tf="'+btn.dataset.srtime+'"]').click();
}
