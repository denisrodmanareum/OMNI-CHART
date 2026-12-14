'use strict';
const levelLabels={'1m':'1분','5m':'5분','15m':'15분','1h':'1시간','4h':'4시간','1d':'일봉','1w':'주봉'};
const levelFrames=Object.keys(levelLabels);
function levelView(tf,now){
  const entry=tf===state.tf?local?.levels10:contextCache?.data===state.data?contextCache.levels[tf]:null;
  return entry?.asOf===OmniLevels.boundary(now,TF_SEC[tf]*1000)?entry:null;
}
function compare11(book){
  const diff=OmniEvidence.compare(book);
  if(diff==null)return '표본 부족';
  return (diff>0?'+':'')+diff.toFixed(1)+'%p'+(diff<5?' · 강조 보류':'');
}
function fraction11(x){
  return x.hits+'/'+x.tests+(x.tests>=20?' ('+(x.hits/x.tests*100).toFixed(1)+'%)':'');
}
function review11(curr){
  if(!curr?.regime)return '<div class="note">국면 분석에 연속 마감 봉 50개가 필요합니다.</div>';
  const rows=['sup','res'].map(side=>{
    const b=curr.books[side],reg=b.regimes[curr.regime];
    return `<div class="v11-side"><strong>${side==='sup'?'지지':'저항'} · ${compare11(b)}</strong>
      <div class="row"><span>같은 조건 전체</span><span>${fraction11(b.base)}</span></div>
      <div class="row"><span>근거 2종 이상</span><span>${fraction11(b.filtered)}</span></div>
      <div class="note">현재 국면 · ${reg?fraction11(reg.base)+' → '+fraction11(reg.filtered)+' · '+compare11(reg):'완료 사례 없음'}</div></div>`;
  }).join('');
  const tags=['매물대','피보나치','오더블록','FVG','스윕 복귀','CVD 역행','거래량 반응'];
  const breakdown=tags.map(tag=>{
    const counts=['sup','res'].map(k=>curr.books[k].byTag[tag]);
    return `<div class="row"><span>${tag}</span><span>${counts.map(x=>x?x.hits+'/'+x.tests:'—').join('　|　')}</span></div>`;
  }).join('');
  const vp=curr.profile;
  return `<details id="review11"><summary>근거별 비교 · ${curr.regime}</summary>
    ${vp?'<div class="note">최대 200봉 매물대 · POC '+price(vp.poc)+'<br>VAL '+price(vp.val)+' · VAH '+price(vp.vah)+'</div>':''}
    ${rows}
    <div class="v11-side"><strong>근거별 반응 · 지지 | 저항</strong>${breakdown}
    <div class="note">성공/완료 건수입니다. 한 사례가 여러 행에 포함될 수 있습니다.</div></div>
    <p class="note">V10 전체에서 처음 49봉과 재접근 즉시 이탈한 사례를 제외했습니다. 필터 통과·미통과 각각 20건 이상이면 통과군과 전체의 차이를 표시합니다. 전체와 현재 국면에서 모두 +5%p 이상인 신규 재접근만 ★로 표시합니다. 과거 비교이며 미래 적중률은 아닙니다.</p>
    <p class="note">오더블록은 강한 돌파 직전 반대색 봉, FVG는 덜 채워진 세 봉 간격 추정입니다. 스윕·CVD 역행·거래량 반응은 구간 접촉 봉에서만 검사합니다.</p></details>`;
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
    return fmt(z.p)+(z.featured?' ★':'')+(flag?'<br><small>'+flag+'</small>':'');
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
      const obs=z.obs;
      const badges=obs?.tags.map(tag=>`<span>${tag}</span>`).join('');
      const comment=!obs?'자료 대기':z.featured?'★ 과거 반응 우세':i>0?'보조 구간 · 집계 대상 외':!z.observed?'새 재접근 대기':
        !obs.qualified?'재접근 · 근거 2종 미만':
        OmniEvidence.compare(curr.books[side])==null||OmniEvidence.compare(curr.books[side].regimes[obs.regime])==null?'재접근 · 표본 부족':'재접근 · 개선 기준 미달';
      const higher=levelFrames.filter(tf=>TF_SEC[tf]>TF_SEC[state.tf]&&views[tf]&&OmniLevels.overlap(z,views[tf][side]));
      const live=Date.now()-state.lastTick>30000||!navigator.onLine?'시세 지연':
        z.dir*(px-z.p)<-z.half?'이탈 · 마감 대기':Math.abs(px-z.p)<=z.half?'구간 진입':'';
      return `<div class="sr-detail"><div class="row"><strong class="${side==='sup'?'L':'S'}">${label} ${i+1}</strong>
        <span>${fmt(Math.max(0,z.p-z.half))} – ${fmt(z.p+z.half)}</span></div>
        <div class="note">${live?live+' · ':''}피벗 ${z.touches}회 · 최근접 반응 ${z.hits}/${z.tests}회${higher.length?' · '+higher.map(t=>levelLabels[t]).join('·')+' 겹침':''}</div>
        <div class="ev11 ${z.featured?'best11':''}">${badges||'<small>겹치는 근거 없음</small>'}</div>
        <div class="note">${comment}${obs&&!obs.flowAvailable?' · CVD 미수신':''}</div></div>`;
    }).join('');
  }).join('');
  const summary=curr?['sup','res'].map(side=>{
    const {tests,hits}=curr.stats[side];
    return (side==='sup'?'지지':'저항')+' '+hits+'/'+tests+(tests>=20?' ('+Math.round(100*hits/tests)+'%)':' 표본 부족');
  }).join(' · '):'최신 마감 봉 대기';
  const html=`<table><thead><tr><th>주기</th><th>가까운 지지</th><th>가까운 저항</th></tr></thead><tbody>${table}</tbody></table>
    <div class="note">주기를 누르면 이동합니다. — 확정선 없음. ★ 전체·동일 국면 모두 과거 반응 우세</div>
    <div class="head11"><strong>${levelLabels[state.tf]} · ${curr?.regime||'국면 대기'}</strong>
      <span>${curr?[...curr.sup,...curr.res].some(z=>z.featured)?'★ 우세 구간 있음':'강조 조건 미충족':'자료 대기'}</span></div>
    ${detail||'<div class="note">확정 구간 대기</div>'}
    ${review11(curr)}
    <div class="sr-history">V10 전체 · ${levelLabels[state.tf]} · ${curr?.count||0}봉 과거 반응<br>${summary}</div>
    <div class="note">직전 최근접 구간에 재접근한 뒤 다음 3봉 안에 중심에서 0.75 ATR 이상(최소 구간 폭) 되돌린 종가를 집계합니다. 종가 이탈은 실패입니다. 각 방향 20건부터 비율을 표시하며 미래 확률과 다릅니다.</div>`;
  if(el._last===html)return;
  const opened=$('review11')?.open;
  el._last=html;el.innerHTML=html;
  if(opened&&$('review11'))$('review11').open=true;
  for(const btn of el.querySelectorAll('[data-srtime]'))btn.onclick=()=>$('tf').querySelector('[data-tf="'+btn.dataset.srtime+'"]').click();
}
