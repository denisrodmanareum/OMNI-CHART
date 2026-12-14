/* AngelAreum analysis: closed-bar rules retained from omni_long_short.pine. */
(function(root) {
"use strict";
const H=3600e3, H4=4*H, DAY=24*H, MAX_VOLATILITY=10;
function wilderAtr(b, n) {
  const out = new Array(b.length).fill(null);
  const tr = i => Math.max(b[i].h - b[i].l, Math.abs(b[i].h - b[i - 1].c), Math.abs(b[i].l - b[i - 1].c));
  let v = null;
  for (let i = 1; i < b.length; i++) {
    if (i === n) { v = 0; for (let k = 1; k <= n; k++) v += tr(k); v /= n; }
    else if (i > n) v = (v * (n - 1) + tr(i)) / n;
    out[i] = v;
  }
  return out;
}
// Pine ta.ema와 같이 첫 n봉 단순평균으로 시작한다. 그 전 값은 null이다.
function ema(b, n) {
  const k = 2 / (n + 1); let v = null, sum = 0;
  return b.map((x, i) => {
    if (i < n - 1) { sum += x.c; return null; }
    v = i === n - 1 ? (sum + x.c) / n : x.c * k + v * (1 - k);
    return v;
  });
}
const volatilityPct = (atr, close) => 200 * atr / close;

function dailySignals(d) {
  const atr = wilderAtr(d, 14), out = [], sides = [];
  // 계산 가능한 첫 봉은 직전 방향을 모르므로 신호를 내지 않는다(신규 상장 코인의 가짜 전환 방지).
  let prev = null;
  for (let i = 0; i < d.length; i++) {
    let s = 0;
    if (i >= 30) {
      const r7 = d[i].c / d[i - 7].c - 1, r30 = d[i].c / d[i - 30].c - 1;
      s = r7 > 0 && r30 > 0 ? 1 : r7 < 0 && r30 < 0 ? -1 : 0;
    }
    sides.push(s);
    if (s && prev !== null && s !== prev && atr[i]) {
      const volatility = volatilityPct(atr[i], d[i].c);
      if (volatility <= MAX_VOLATILITY) out.push({ t: d[i].t + DAY, dir: s, mod: "일봉" });
    }
    if (i >= 30) prev = s;
  }
  return { out, sides };
}

function ichiSignals(h4) {
  const atr = wilderAtr(h4, 14), out = [];
  const mid = (i, n) => { let hi = -Infinity, lo = Infinity; for (let k = i - n + 1; k <= i; k++) { hi = Math.max(hi, h4[k].h); lo = Math.min(lo, h4[k].l); } return (hi + lo) / 2; };
  let prev = null, side = 0;
  for (let i = 25; i < h4.length; i++) {
    const tk = mid(i, 9), kj = mid(i, 26);
    side = tk > kj ? 1 : tk < kj ? -1 : 0;
    if (side && prev !== null && side !== prev && atr[i]) {
      const volatility = volatilityPct(atr[i], h4[i].c);
      if (volatility <= MAX_VOLATILITY) out.push({ t: h4[i].t + H4, dir: side, mod: "4H" });
    }
    prev = side;
  }
  return { out, side };
}

// 같은 시각에 일봉과 4H가 반대면 둘 다 버린다(WAIT).
function combine(daily, ichi) {
  const byT = new Map();
  for (const s of [...daily, ...ichi]) (byT.get(s.t) || byT.set(s.t, []).get(s.t)).push(s);
  const out = [];
  for (const group of byT.values()) {
    if (group.length === 2 && group[0].dir !== group[1].dir) continue;
    out.push(...group);
  }
  return out.sort((a, b) => a.t - b.t);
}

function squeeze(h4) {
  const atr = wilderAtr(h4, 20), events = [];
  let prevPressed = false, on = false, basis = null, pressed = false;
  for (let i = 19; i < h4.length; i++) {
    let sum = 0; for (let k = i - 19; k <= i; k++) sum += h4[k].c;
    basis = sum / 20;
    let v = 0; for (let k = i - 19; k <= i; k++) v += (h4[k].c - basis) ** 2;
    pressed = atr[i] != null && 2 * Math.sqrt(v / 20) < 1.5 * atr[i];
    const fire = prevPressed && !pressed && h4[i].c > basis;
    if (on && h4[i].c <= basis) { events.push({ t: h4[i].t + H4, type: "exit" }); on = false; }
    if (fire && !on) { events.push({ t: h4[i].t + H4, type: "entry" }); on = true; }
    prevPressed = pressed;
  }
  return { events, on, basis, pressed };
}

// 장기 추세선: 일봉 좌우 len개 피벗, 낮아지는 고점 2개 = 저항, 높아지는 저점 2개 = 지지. 일봉 종가로 이탈 판정.
function longTrend(d, len, falling) {
  let lastP = null, lastT = null, p1 = null, t1 = null, p2 = null, t2 = null, broken = false, breakT = null;
  for (let i = 0; i < d.length; i++) {
    const j = i - len;
    if (j >= len) {
      const v = falling ? d[j].h : d[j].l;
      let pivot = true;
      for (let k = j - len; k <= j + len && pivot; k++) {
        if (k === j) continue;
        const w = falling ? d[k].h : d[k].l;
        if (falling ? w >= v : w <= v) pivot = false;
      }
      if (pivot) {
        if (lastP != null && (falling ? v < lastP : v > lastP)) { p1 = lastP; t1 = lastT; p2 = v; t2 = d[j].t; broken = false; breakT = null; }
        lastP = v; lastT = d[j].t;
      }
    }
    if (p2 != null && !broken) {
      const at = p2 + (p2 - p1) / (t2 - t1) * (d[i].t - t2);
      if (falling ? d[i].c > at : d[i].c < at) { broken = true; breakT = d[i].t; }
    }
  }
  return p2 == null ? null : { p1, t1, p2, t2, broken, breakT, at: t => p2 + (p2 - p1) / (t2 - t1) * (t - t2) };
}

function weekly(d) {
  const out = [];
  for (const b of d) {
    const wk = Math.floor((b.t - 4 * DAY) / (7 * DAY)); // 월요일 00:00 UTC 시작
    const last = out.at(-1);
    if (last && last.wk === wk) { last.h = Math.max(last.h, b.h); last.l = Math.min(last.l, b.l); last.c = b.c; last.ct = (wk + 1) * 7 * DAY + 4 * DAY - 1; }
    else out.push({ wk, t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, ct: (wk + 1) * 7 * DAY + 4 * DAY - 1 });
  }
  return out;
}

// 마감된 봉의 최근 피벗 2개(좌우 2봉)와 52봉 고저.
function levelsOf(bars, label) {
  const out = [], highs = [], lows = [];
  for (let j = 2; j < bars.length - 2; j++) {
    const b = bars[j];
    if (b.h > bars[j - 1].h && b.h > bars[j - 2].h && b.h >= bars[j + 1].h && b.h >= bars[j + 2].h) highs.push(b.h);
    if (b.l < bars[j - 1].l && b.l < bars[j - 2].l && b.l <= bars[j + 1].l && b.l <= bars[j + 2].l) lows.push(b.l);
  }
  const recent = bars.slice(-52);
  if (!recent.length) return out;
  for (const p of [...highs.slice(-2), ...lows.slice(-2), Math.max(...recent.map(b => b.h)), Math.min(...recent.map(b => b.l))]) out.push({ p, label });
  return out;
}

function nearest(levels, px) {
  let res = null, sup = null;
  for (const lv of levels) {
    if (lv.p > px && (!res || lv.p <= res.p)) res = lv;
    if (lv.p < px && (!sup || lv.p >= sup.p)) sup = lv;
  }
  return { res, sup };
}

function runLength(sides) {
  const runs = { 1: [], "-1": [] };
  let cur = 0, n = 0;
  for (const s of sides) {
    if (s === cur) n++;
    else { if (cur) runs[cur].push(n); cur = s; n = 1; }
  }
  const past = cur ? runs[cur] : [];
  return { cur, n, total: past.length, longer: past.filter(x => x >= n).length };
}

// A new signal is valid only at the latest closed 4h boundary.
function directionSignal(daily, four, signals, asOf, fresh) {
  if (!fresh) return {dir:0, reason:'최근 마감 데이터 확인 중'};
  if (!daily || !four) return {dir:0, reason:'일봉 또는 4H 중립 · 양쪽 방향 일치 대기'};
  if (daily !== four) return {dir:0, reason:'일봉·4H 충돌 · 방향 일치 대기'};
  const trigger = signals.filter(s => s.t === asOf && s.dir === four);
  if (!trigger.length) return {dir:0, reason:(four>0?'상승':'하락')+' 추세 유지 · 새 전환 신호 없음'};
  return {dir:four, reason:trigger.map(s=>s.mod).join(' + ')+' 전환 · 일봉과 4H 방향 일치'};
}

// Compare first touches of a rolling 12-bar extreme. Use only completed,
// non-overlapping six-bar outcomes strictly before the current setup.
function reversalRadar(b) {
  const n=b.length, last=n-1, horizon=6, atr=wilderAtr(b,14);
  function setup(i) {
    if (i<15 || !(atr[i]>0)) return 0;
    const x=b[i], prior=b.slice(i-12,i);
    const move=(x.c-b[i-3].c)/atr[i];
    if(move<=-1 && x.l<=Math.min(...prior.map(y=>y.l))) return 1;
    if(move>=1 && x.h>=Math.max(...prior.map(y=>y.h))) return -1;
    return 0;
  }
  // One setup per directional run, anchored to the initial close.
  const first=i=>{const d=setup(i);return d && d!==setup(i-1)?d:0;};
  for(let i=last;i>=Math.max(15,n-horizon);i--){
    const dir=first(i);
    if(!dir) continue;
    const level=b[i].c+dir*atr[i]*0.75;
    const base={dir,level,origin:b[i].c,start:b[i].t+H4};
    const hit=b.slice(i+1).find(x=>dir*(x.c-level)>=0);
    if(hit) return {...base,confirmed:hit.t+H4};
    const delays=[], excursions=[], age=last-i;
    let count=0;
    for(let j=15;j+horizon<i;j++){
      if(first(j)!==dir) continue;
      const k=b.slice(j+1,j+1+horizon).findIndex(x=>dir*(x.c-b[j].c)>=0.75*atr[j]);
      if(k>=age || k<0){
        count++;
        if(k>=0) {
          delays.push(k+1);
          // Extreme reached before or during the first confirming close.
          const extreme=Math.min(...b.slice(j,j+k+2).map(x=>dir===1?x.l:-x.h));
          excursions.push((dir*b[j].c-extreme)/atr[j]);
        }
      }
      j+=horizon;
    }
    delays.sort((a,b)=>a-b);
    const quantile=q=>base.start+delays[Math.floor((delays.length-1)*q)]*H4;
    const window=count>=20 && delays.length>=10 ? [quantile(.25),quantile(.75)] : null;
    excursions.sort((a,b)=>a-b);
    const band=window?[.25,.75].map(q=>base.origin-dir*atr[i]*excursions[Math.floor((excursions.length-1)*q)]).sort((a,b)=>a-b):null;
    return {...base,band:band && band[0]>0?band:null,count,hits:delays.length,window,until:base.start+horizon*H4};
  }
  return null;
}

// All inputs below are chronological and closed. CVD uses base asset units.
function flowDelta(b) {
  const tail=b.slice(-12);
  if(tail.length<12 || tail.some(x=>!Number.isFinite(x.buy)||x.buy<0||x.buy>x.v)) return null;
  const total=tail.reduce((sum,x)=>sum+x.v,0);
  if(!(total>0)) return null;
  const delta=tail.reduce((sum,x)=>sum+2*x.buy-x.v,0);
  const pct=100*delta/total;
  const move=tail.at(-1).c-tail[0].o;
  return {delta,pct,divergence:move*delta<0};
}

function failedBreak(b) {
  if(b.length<21) return null;
  const x=b.at(-1), prior=b.slice(-21,-1);
  const top=Math.max(...prior.map(y=>y.h)),bottom=Math.min(...prior.map(y=>y.l));
  const inside=x.c>=bottom && x.c<=top;
  // A prior close outside the old range followed by an immediate re-entry.
  if(b.length>=22){
    const old=b.slice(-22,-2), prev=b.at(-2);
    const hi=Math.max(...old.map(y=>y.h)), lo=Math.min(...old.map(y=>y.l));
    if(x.c>=lo && x.c<=hi){
      if(prev.c>hi) return '상단 돌파 후 다음 봉 복귀';
      if(prev.c<lo) return '하단 이탈 후 다음 봉 회복';
    }
  }
  if(!inside) return null;
  if(x.h>top && x.l<bottom) return '양방향 이탈 후 복귀';
  if(x.h>top) return '상단 돌파 실패';
  if(x.l<bottom) return '하단 이탈 후 회복';
  return null;
}

function frameContext(rows,step,now) {
  const b=contiguousTail(rows.filter(x=>x.ct<now),step);
  const offset=step===7*DAY?4*DAY:0;
  if(b.length<50 || b.at(-1).t+step!==Math.floor((now-offset)/step)*step+offset) return null;
  const fast=ema(b,20).at(-1),slow=ema(b,50).at(-1),close=b.at(-1).c;
  const dir=close>fast && fast>slow?1:close<fast && fast<slow?-1:0;
  const atr=wilderAtr(b,14), recent=atr.slice(-21,-1);
  const mean=recent.reduce((s,x)=>s+x,0)/recent.length;
  const ratio=mean>0?atr.at(-1)/mean:1;
  const walk=b.slice(-21);
  const distance=walk.slice(1).reduce((s,x,i)=>s+Math.abs(x.c-walk[i].c),0);
  const efficiency=distance?Math.abs(close-walk[0].c)/distance:0;
  const regime=ratio>=1.4?'변동성 확대':ratio<=0.7?'변동성 수축':
    efficiency<0.25?'횡보':dir===1?'상승 추세':dir===-1?'하락 추세':'혼조';
  return {asOf:b.at(-1).t+step,dir,regime,flow:flowDelta(b),trap:failedBreak(b)};
}

// Count completed, non-overlapping 12h outcomes. Match EMA placement,
// signed 3-bar move and volatility-scaled magnitude without future data.
function analogDirections(b) {
  const atr=wilderAtr(b,14), avg=ema(b,20), last=b.length-1;
  if(last<23 || !(atr[last]>0)) return null;
  function signature(i){
    const z=(b[i].c-b[i-3].c)/atr[i];
    return [Math.sign(b[i].c-avg[i]),Math.sign(z),Math.abs(z)>=1].join('/');
  }
  const key=signature(last);
  let up=0,flat=0,down=0;
  for(let i=19;i+3<last;i++){
    if(!(atr[i]>0)||signature(i)!==key) continue;
    const change=(b[i+3].c-b[i].c)/atr[i];
    if(change>0.25) up++;
    else if(change< -0.25) down++;
    else flat++;
    i+=3;
  }
  return {up,flat,down,count:up+flat+down};
}

function analyze(h4all, d1all, now) {
  const h4 = h4all.filter(b => b.ct < now), d1 = d1all.filter(b => b.ct < now);
  const ds = dailySignals(d1), is = ichiSignals(h4);
  const signals = combine(ds.out, is.out);
  const radar = reversalRadar(contiguousTail(h4,H4));
  const asOf = h4.at(-1)?.t + H4;
  const dailySide = ds.sides.at(-1) || 0;
  const fresh = asOf === Math.floor(now/H4)*H4 &&
    d1.at(-1)?.t + DAY === Math.floor(now/DAY)*DAY;
  const decision = directionSignal(dailySide, is.side, signals, asOf, fresh);
  const lv = [...levelsOf(d1, "1D"), ...levelsOf(weekly(d1).filter(w => w.ct < now), "1W")];
  return {
    signals, radar: fresh ? radar : null, fresh, asOf, decision, sq: squeeze(h4),
    trendSup: longTrend(d1, 20, false), trendRes: longTrend(d1, 20, true),
    levels: lv, dailySide: ds.sides.at(-1) || 0, ichiSide: is.side, run: runLength(ds.sides),

  };
}

// ---------- 현재 차트 주기의 구조 (Pine과 같은 규칙) ----------
// 지지·저항: 좌우 prd봉 확정 피벗, 0.5 ATR 안이면 평균으로 합치고 최근 4개만 유지.
function localLevels(cb, prd, atr) {
  const levels = [];
  const add = (p, t, tol) => {
    const hit = levels.find(lv => Math.abs(lv.p - p) <= tol);
    if (hit) { hit.p = (hit.p * hit.touches + p) / (hit.touches + 1); hit.touches++; hit.t = Math.min(hit.t, t); }
    else { levels.unshift({ p, touches: 1, t }); if (levels.length > 4) levels.pop(); }
  };
  for (let i = 2 * prd; i < cb.length; i++) {
    const j = i - prd, tol = (atr[i] || 0) * 0.5;
    let isHigh = true, isLow = true;
    for (let k = j - prd; k <= j + prd; k++) {
      if (k === j) continue;
      if (cb[k].h >= cb[j].h) isHigh = false;
      if (cb[k].l <= cb[j].l) isLow = false;
    }
    if (isHigh) add(cb[j].h, cb[i].t, tol);
    if (isLow) add(cb[j].l, cb[i].t, tol);
  }
  return levels;
}

// 피보나치: 좌우 5봉 확정 고점·저점 쌍. 나중에 확정된 쪽이 방향을 정한다.
function fibAnchors(cb, len = 5) {
  let lastHigh = null, lastLow = null, highT = null, lowT = null, anchor = null;
  for (let i = 2 * len; i < cb.length; i++) {
    const j = i - len;
    let isHigh = true, isLow = true;
    for (let k = j - len; k <= j + len; k++) {
      if (k === j) continue;
      if (cb[k].h >= cb[j].h) isHigh = false;
      if (cb[k].l <= cb[j].l) isLow = false;
    }
    if (isHigh) { lastHigh = cb[j].h; highT = cb[j].t; }
    if (isLow) { lastLow = cb[j].l; lowT = cb[j].t; }
    if (isHigh && lowT != null && highT > lowT && lastHigh > lastLow) anchor = { hi: lastHigh, lo: lastLow, up: true, start: lowT };
    if (isLow && highT != null && lowT > highT && lastHigh > lastLow) anchor = { hi: lastHigh, lo: lastLow, up: false, start: highT };
  }
  if (!anchor) return null;
  const at = r => anchor.up ? anchor.hi - (anchor.hi - anchor.lo) * r : anchor.lo + (anchor.hi - anchor.lo) * r;
  return { ...anchor, g50: at(0.5), g618: at(0.618), g786: at(0.786) };
}

// 반등·반락 후보: 서로 다른 근거 2종류 이상이 0.3 ATR 안에서 겹치는 가격. 근거 수 우선, 같으면 가까운 쪽.
function pickZone(cands, px, atr, below) {
  let best = null;
  for (const c of cands) {
    if (!(below ? c.p < px : c.p > px) || Math.abs(px - c.p) > atr * 5) continue;
    const kinds = new Set(cands.filter(q => Math.abs(q.p - c.p) <= atr * 0.3).map(q => q.kind));
    const rank = kinds.size * 10 - Math.abs(px - c.p) / atr;
    if (kinds.size >= 2 && (!best || rank > best.rank)) best = { p: c.p, ev: kinds.size, kinds: [...kinds], rank };
  }
  return best;
}


// ---------- 보조 지표 ----------
function rsi(b, n = 14) {
  const out = new Array(b.length).fill(null);
  let gain = 0, loss = 0;
  const value = () => loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss);
  for (let i = 1; i < b.length; i++) {
    const d = b[i].c - b[i - 1].c, up = Math.max(d, 0), down = Math.max(-d, 0);
    if (i <= n) { gain += up; loss += down; if (i === n) { gain /= n; loss /= n; out[i] = value(); } }
    else { gain = (gain * (n - 1) + up) / n; loss = (loss * (n - 1) + down) / n; out[i] = value(); }
  }
  return out;
}
function bollinger(b, n = 20, k = 2) {
  const out = new Array(b.length).fill(null);
  for (let i = n - 1; i < b.length; i++) {
    let sum = 0; for (let j = i - n + 1; j <= i; j++) sum += b[j].c;
    const mid = sum / n;
    let v = 0; for (let j = i - n + 1; j <= i; j++) v += (b[j].c - mid) ** 2;
    const sd = Math.sqrt(v / n);
    out[i] = { mid, upper: mid + k * sd, lower: mid - k * sd };
  }
  return out;
}
function macd(b, fast = 12, slow = 26, signal = 9) {
  const f = ema(b, fast), s = ema(b, slow), line = b.map((_, i) => f[i] - s[i]);
  const k = 2 / (signal + 1);
  let v = null, sum = 0, count = 0;
  return line.map((x, i) => {
    if (i < slow - 1) return null;
    count++;
    if (count < signal) { sum += x; return null; }
    v = count === signal ? (sum + x) / signal : x * k + v * (1 - k);
    return { macd: x, signal: v, hist: x - v };
  });
}
// 세션 VWAP: UTC 00:00(KST 09:00)에 초기화하는 누적 (고+저+종)/3 × 거래량.
function vwap(b) {
  let day = null, pv = 0, vol = 0;
  return b.map(x => {
    const d = Math.floor(x.t / DAY);
    if (d !== day) { day = d; pv = 0; vol = 0; }
    const tp = (x.h + x.l + x.c) / 3;
    pv += tp * x.v; vol += x.v;
    return vol > 0 ? pv / vol : tp;
  });
}

// ---------- 급변동(급락·급등)과 되돌림 ----------
// 마감 봉만 사용한다. 직전 봉까지의 ATR 대비 몸통이 k배 이상이거나, 3봉 누적 이동이 k3배 이상이면 급변동.
// 같은 방향이 이어지면 한 구간으로 묶고, 구간 폭의 retrace 이상 종가로 되돌리거나 반대 방향 급변동 봉이 나오면 반등·반락으로 확정한다.
// 방향 신호가 아니라 변동성 경고와 되돌림 기준 가격을 제공한다.
const SHOCK = { n: 14, k: 2.5, k3: 4, window: 12, retrace: 0.5 };
function shockEvents(cb, step, options = {}) {
  const { n, k, k3, window, retrace } = { ...SHOCK, ...options };
  const atr = wilderAtr(cb, n), events = [];
  let leg = null;
  for (let i = n + 1; i < cb.length; i++) {
    const b = cb[i], a = atr[i - 1];
    if (!(a > 0)) continue;
    if (leg && i - leg.last > window) leg = null;
    if (leg) {
      leg.extreme = leg.dir === -1 ? Math.min(leg.extreme, b.l) : Math.max(leg.extreme, b.h);
      const span = Math.abs(leg.origin - leg.extreme), back = leg.dir === -1 ? b.c - leg.extreme : leg.extreme - b.c;
      if (i > leg.last && span > 0 && back >= retrace * span) {
        events.push({ t: b.t + step, type: leg.dir === -1 ? "rebound" : "pullback", dir: -leg.dir, mag: back / a, pct: (b.c / leg.extreme - 1) * 100, origin: leg.origin, extreme: leg.extreme });
        leg = null;
        continue;
      }
    }
    const one = (b.c - b.o) / a, three = i >= n + 3 ? (b.c - cb[i - 2].o) / a : 0;
    let dir = 0, mag = 0, count = 1;
    if (Math.abs(one) >= k) { dir = Math.sign(one); mag = Math.abs(one); }
    else if (Math.abs(three) >= k3 && Math.sign(b.c - b.o) === Math.sign(three)) { dir = Math.sign(three); mag = Math.abs(three); count = 3; }
    if (!dir) continue;
    if (leg && leg.dir === dir) { leg.last = i; leg.mag = Math.max(leg.mag, mag); continue; }
    // 급변동 구간 안에서 반대 방향 급변동이 나오면 50% 되돌림 전이라도 강한 반등·반락으로 확정한다.
    if (leg) {
      events.push({ t: b.t + step, type: dir === 1 ? "rebound" : "pullback", dir, mag, pct: (b.c / leg.extreme - 1) * 100, origin: leg.origin, extreme: leg.extreme, strong: true });
      leg = null;
      continue;
    }
    const span = cb.slice(i - count + 1, i + 1);
    const origin = dir === -1 ? Math.max(...span.map(x => x.h)) : Math.min(...span.map(x => x.l));
    const extreme = dir === -1 ? Math.min(...span.map(x => x.l)) : Math.max(...span.map(x => x.h));
    leg = { dir, origin, extreme, start: span[0].t, last: i, mag };
    events.push({ t: b.t + step, type: dir === -1 ? "drop" : "surge", dir, mag, pct: (b.c / origin - 1) * 100, origin, extreme });
  }
  const last = atr.at(-1);
  if (!leg) return { events, leg: null, atr: last, k };
  const at = r => leg.extreme + (leg.origin - leg.extreme) * r;
  return { events, leg: { dir: leg.dir, origin: leg.origin, extreme: leg.extreme, start: leg.start, mag: leg.mag, since: cb.length - 1 - leg.last, r382: at(0.382), r50: at(0.5), r618: at(0.618) }, atr: last, k };
}
// 진행 중 봉의 몸통을 마감 봉 ATR로 나눈 값. 미확정 참고용.
function liveShock(bar, atr, k = SHOCK.k) {
  if (!bar || !(atr > 0)) return null;
  const mag = (bar.c - bar.o) / atr;
  return { mag, dir: Math.abs(mag) >= k ? Math.sign(mag) : 0 };
}


// A marker outside loaded history must never be attached to the first candle.
function eventBar(bars,t) {
  if (!bars.length || t < bars[0].t || t > bars.at(-1).ct) return null;
  let lo=0, hi=bars.length-1;
  while(lo<=hi) { const m=(lo+hi)>>1; if(bars[m].t<=t) lo=m+1; else hi=m-1; }
  return hi>=0 ? bars[hi].t : null;
}
function candleRange(bars, range) {
  if (!bars.length || !range) return null;
  const visible=bars.slice(Math.max(0,Math.floor(range.from)),Math.min(bars.length,Math.ceil(range.to)+1));
  if(!visible.length) return null;
  const minValue=Math.min(...visible.map(b=>b.l)), maxValue=Math.max(...visible.map(b=>b.h));
  const pad=Math.max((maxValue-minValue)*0.08, maxValue*0.0001);
  return {minValue:minValue-pad,maxValue:maxValue+pad};
}
function candleTimeRange(bars,from,to) {
  const visible=bars.filter(b=>b.t>=from && b.t<=to);
  return candleRange(visible,{from:0,to:visible.length-1});
}
function tickPrecision(tickSize){
  const tick=Number(tickSize);if(!(tick>0))return null;
  const normalized=tick.toFixed(12).replace(/0+$/,'').replace(/\.$/,'');
  return normalized.includes('.')?normalized.split('.')[1].length:0;
}
function roundToTick(value,tickSize){
  const tick=Number(tickSize),precision=tickPrecision(tickSize);
  if(!Number.isFinite(value)||!(tick>0))return value;
  return Number((Math.round((value+Number.EPSILON*Math.abs(value))/tick)*tick).toFixed(precision));
}
function formatPrice(value,tickSize){
  if(!Number.isFinite(value))return '—';
  const precision=tickPrecision(tickSize);
  return roundToTick(value,tickSize).toLocaleString('en-US',precision==null?{maximumFractionDigits:12}:{minimumFractionDigits:precision,maximumFractionDigits:precision});
}
function mergeRefreshBars(fetched,current,since,preserveRange=null){
  const map=new Map(fetched.map(b=>[b.t,b]));
  for(const bar of current){
    if(bar.t>=since)map.set(bar.t,bar);
    else if(preserveRange&&bar.t>=preserveRange.from&&bar.t<=preserveRange.to&&!map.has(bar.t))map.set(bar.t,bar);
  }
  return [...map.values()].sort((a,b)=>a.t-b.t).slice(-5000);
}
function groupAxisLevels(levels,px,tolerance){
  const groups=[];
  for(const level of [...levels].filter(v=>Number.isFinite(v.p)&&v.p>0).sort((a,b)=>a.p-b.p)){
    const side=level.side??(level.p>=px?'res':'sup'),last=groups.at(-1);
    if(last&&last.side===side&&level.p-last.high<=tolerance){last.items.push(level);last.high=level.p;if(side==='sup')last.p=level.p;}
    else groups.push({side,p:level.p,low:level.p,high:level.p,items:[level]});
  }
  return groups;
}
function contiguousTail(bars,step){
  if(!bars.length||!(step>0))return bars;
  let start=bars.length-1;while(start>0&&bars[start].t-bars[start-1].t===step)start--;
  return bars.slice(start);
}
// 매물대(볼륨 프로파일): 각 봉의 거래량을 그 봉의 고가~저가에 고르게 나눠 가격 구간에 쌓는다.
// 체결 내역이 아닌 캔들 기반 추정치다. POC = 거래량 최대 구간, 가치 영역 = POC에서 큰 쪽으로 넓혀 share만큼 담은 범위.
function volumeProfile(bars, rows = 48, share = 0.7) {
  const valid = bars.filter(b => b.v > 0 && b.h >= b.l && Number.isFinite(b.h) && Number.isFinite(b.l));
  if (valid.length < 2) return null;
  let lo = Infinity, hi = -Infinity;
  for (const b of valid) { lo = Math.min(lo, b.l); hi = Math.max(hi, b.h); }
  if (!(hi > lo)) return null;
  const step = (hi - lo) / rows, vol = new Array(rows).fill(0);
  const at = p => Math.min(rows - 1, Math.max(0, Math.floor((p - lo) / step)));
  for (const b of valid) {
    if (b.h === b.l) { vol[at(b.c)] += b.v; continue; }
    for (let i = at(b.l); i <= at(b.h); i++) {
      const overlap = Math.min(b.h, lo + (i + 1) * step) - Math.max(b.l, lo + i * step);
      if (overlap > 0) vol[i] += b.v * overlap / (b.h - b.l);
    }
  }
  const total = vol.reduce((a, v) => a + v, 0);
  let poc = 0; for (let i = 1; i < rows; i++) if (vol[i] > vol[poc]) poc = i;
  let low = poc, high = poc, acc = vol[poc];
  while (acc < total * share && (low > 0 || high < rows - 1)) {
    const down = low > 0 ? vol[low - 1] : -1, up = high < rows - 1 ? vol[high + 1] : -1;
    if (up >= down) acc += vol[++high]; else acc += vol[--low];
  }
  return {
    rows: vol.map((v, i) => ({ lo: lo + i * step, hi: lo + (i + 1) * step, v, inVa: i >= low && i <= high, isPoc: i === poc })),
    poc: lo + (poc + 0.5) * step, vah: lo + (high + 1) * step, val: lo + low * step, total, max: vol[poc], bars: valid.length,
  };
}
const api={frameContext,analogDirections,flowDelta,failedBreak,reversalRadar,directionSignal,wilderAtr,ema,volatilityPct,dailySignals,ichiSignals,combine,squeeze,longTrend,weekly,levelsOf,nearest,runLength,analyze,localLevels,fibAnchors,pickZone,eventBar,candleRange,candleTimeRange,tickPrecision,roundToTick,formatPrice,mergeRefreshBars,groupAxisLevels,contiguousTail,rsi,bollinger,macd,vwap,shockEvents,liveShock,SHOCK,volumeProfile};
if(typeof module!=="undefined" && module.exports) module.exports=api;
else root.AngelCore=api;
})(typeof globalThis!=="undefined" ? globalThis : this);
