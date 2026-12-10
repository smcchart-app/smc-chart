/* SMC engine: rules implemented in code from the user's course notes (no course text included).
   Input: candles [{time,open,high,low,close}]. Output: structure points, BOS/CHoCH, OB, FVG, EQH/EQL, liquidity grabs. */
(function (root) {
  function atr(c, n = 14) {
    const out = new Array(c.length).fill(0);
    let s = 0;
    for (let i = 0; i < c.length; i++) {
      const tr = i === 0 ? c[i].high - c[i].low : Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));
      s = i < n ? s + tr : (s * (n - 1) + tr) / n;
      out[i] = i < n ? s / (i + 1) : s;
    }
    return out;
  }

  function computeSMC(c) {
    const n = c.length;
    const out = { points: [], events: [], obs: [], fvgs: [], eqs: [], grabs: [], trend: 0 };
    if (n < 20) return out;
    const A = atr(c);
    // last local low (k=1) before index h, after floor: the "inducement" of a high
    const minorLow = (h, floor) => {
      for (let j = h - 1; j > floor; j--) if (c[j].low < c[j - 1].low && c[j].low <= c[j + 1].low) return j;
      return floor;
    };
    const minorHigh = (l, floor) => {
      for (let j = l - 1; j > floor; j--) if (c[j].high > c[j - 1].high && c[j].high >= c[j + 1].high) return j;
      return floor;
    };
    let phase = 1, floor = 0, cand = 0, ind = 0;
    let trend = 0;
    const trendAt = new Array(n).fill(0);
    let lastH = null, lastL = null;
    for (let i = 1; i < n; i++) {
      // 1) swing confirmation: a high is confirmed only after price breaks its inducement low (wick is enough)
      if (phase === 1) {
        if (c[i].high > c[cand].high) { cand = i; ind = minorLow(cand, floor); }
        else if (ind >= 0 && ind < cand && c[i].low < c[ind].low) {
          const p = { type: 'H', idx: cand, price: c[cand].high, ind, indPrice: c[ind].low, at: i, done: false, grabbed: false };
          out.points.push(p); lastH = p;
          phase = -1; floor = cand;
          cand = cand + 1; for (let k = cand; k <= i; k++) if (c[k].low < c[cand].low) cand = k;
          ind = minorHigh(cand, floor);
        }
      } else {
        if (c[i].low < c[cand].low) { cand = i; ind = minorHigh(cand, floor); }
        else if (ind >= 0 && ind < cand && c[i].high > c[ind].high) {
          const p = { type: 'L', idx: cand, price: c[cand].low, ind, indPrice: c[ind].high, at: i, done: false, grabbed: false };
          out.points.push(p); lastL = p;
          phase = 1; floor = cand;
          cand = cand + 1; for (let k = cand; k <= i; k++) if (c[k].high > c[cand].high) cand = k;
          ind = minorLow(cand, floor);
        }
      }
      // 2) structure: BOS/CHoCH need a CLOSE beyond the level; a wick only = liquidity grab
      if (lastH && !lastH.done && i > lastH.at) {
        if (c[i].close > lastH.price) {
          const kind = trend === -1 ? 'CHoCH' : 'BOS';
          out.events.push({ kind, dir: 1, from: lastH.idx, to: i, price: lastH.price });
          lastH.done = true; trend = 1;
        } else if (c[i].high > lastH.price && !lastH.grabbed) {
          lastH.grabbed = true; out.grabs.push({ idx: i, from: lastH.idx, price: lastH.price, dir: 1 });
        }
      }
      if (lastL && !lastL.done && i > lastL.at) {
        if (c[i].close < lastL.price) {
          const kind = trend === 1 ? 'CHoCH' : 'BOS';
          out.events.push({ kind, dir: -1, from: lastL.idx, to: i, price: lastL.price });
          lastL.done = true; trend = -1;
        } else if (c[i].low < lastL.price && !lastL.grabbed) {
          lastL.grabbed = true; out.grabs.push({ idx: i, from: lastL.idx, price: lastL.price, dir: -1 });
        }
      }
      trendAt[i] = trend;
    }
    out.trend = trend;
    out.lastHigh = lastH; out.lastLow = lastL;

    // EQH / EQL: confirmed highs/lows at (almost) the same price = resting liquidity
    const tol = (i) => 0.15 * A[Math.min(n - 1, i)];
    const hs = out.points.filter((p) => p.type === 'H').slice(-12), ls = out.points.filter((p) => p.type === 'L').slice(-12);
    const eqScan = (arr, type) => {
      for (let a = arr.length - 1; a > 0; a--) for (let b = a - 1; b >= 0 && b >= a - 4; b--) {
        if (Math.abs(arr[a].price - arr[b].price) <= tol(arr[a].idx)) {
          const lvl = (arr[a].price + arr[b].price) / 2;
          const swept = c.slice(arr[a].idx + 1).some((x) => (type === 'EQH' ? x.close > lvl : x.close < lvl));
          if (!swept) out.eqs.push({ type, from: arr[b].idx, to: arr[a].idx, price: lvl });
          break;
        }
      }
    };
    eqScan(hs, 'EQH'); eqScan(ls, 'EQL');
    out.eqs = out.eqs.slice(-4);

    // FVG (imbalance), shown until a close goes through it
    for (let i = 2; i < n; i++) {
      const min = 0.1 * A[i];
      if (c[i].low - c[i - 2].high > min) {
        const top = c[i].low, bot = c[i - 2].high;
        let end = n - 1, fill = false;
        for (let k = i + 1; k < n; k++) if (c[k].close < bot) { end = k; fill = true; break; }
        if (!fill) out.fvgs.push({ dir: 1, idx: i - 1, top, bottom: bot, end });
      } else if (c[i - 2].low - c[i].high > min) {
        const top = c[i - 2].low, bot = c[i].high;
        let end = n - 1, fill = false;
        for (let k = i + 1; k < n; k++) if (c[k].close > top) { end = k; fill = true; break; }
        if (!fill) out.fvgs.push({ dir: -1, idx: i - 1, top, bottom: bot, end });
      }
    }
    out.fvgs = out.fvgs.slice(-8);

    // Order blocks: need 2 of 3 conditions (liquidity grab, imbalance, first visit).
    // Type must follow the trend (bullish OB in uptrend/range, bearish in downtrend/range).
    const obs = [];
    for (let i = 1; i < n - 3; i++) {
      const p = c[i - 1], x = c[i];
      // bullish
      {
        const grab = x.low < p.low && x.close >= p.low && x.close <= p.high;
        const imb = c[i + 1].low > p.high || c[i + 2].low > x.high;
        if ((grab || imb) && trendAt[i] >= 0) {
          let visited = false, dead = false;
          for (let k = i + 3; k < n; k++) { if (c[k].close < x.low) { dead = true; break; } if (c[k].low <= x.high) visited = true; }
          let maxH = 0; for (let k = i + 1; k <= Math.min(n - 1, i + 5); k++) maxH = Math.max(maxH, c[k].high);
          const score = (grab ? 1 : 0) + (imb ? 1 : 0) + (visited ? 0 : 1);
          if (!dead && score >= 2 && maxH > x.high + 0.5 * A[i]) obs.push({ dir: 1, idx: i, top: x.high, bottom: x.low, score, grab, imb, fresh: !visited });
        }
      }
      // bearish
      {
        const grab = x.high > p.high && x.close <= p.high && x.close >= p.low;
        const imb = c[i + 1].high < p.low || c[i + 2].high < x.low;
        if ((grab || imb) && trendAt[i] <= 0) {
          let visited = false, dead = false;
          for (let k = i + 3; k < n; k++) { if (c[k].close > x.high) { dead = true; break; } if (c[k].high >= x.low) visited = true; }
          let minL = Infinity; for (let k = i + 1; k <= Math.min(n - 1, i + 5); k++) minL = Math.min(minL, c[k].low);
          const score = (grab ? 1 : 0) + (imb ? 1 : 0) + (visited ? 0 : 1);
          if (!dead && score >= 2 && minL < x.low - 0.5 * A[i]) obs.push({ dir: -1, idx: i, top: x.high, bottom: x.low, score, grab, imb, fresh: !visited });
        }
      }
    }
    out.obs = [...obs.filter((o) => o.dir === 1).slice(-3), ...obs.filter((o) => o.dir === -1).slice(-3)];
    out.events = out.events.slice(-14);
    return out;
  }

  root.SMC = { computeSMC, atr };
  if (typeof module !== 'undefined') module.exports = root.SMC;
})(typeof window !== 'undefined' ? window : globalThis);
