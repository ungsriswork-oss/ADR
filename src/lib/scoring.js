// สูตรคะแนนกลางของทุกเครื่องมือ (pure functions — ทดสอบด้วย `npm test`)
// แก้เกณฑ์ที่นี่ที่เดียว แล้วเพิ่ม test ใน scoring.test.js ทุกครั้ง
//
// อ้างอิง
//  RUCAM    Danan & Teschke 2016, Int J Mol Sci 17(1):14   doi:10.3390/ijms17010014 (Table 2, 3)
//  ALDEN    Sassolas 2010, Clin Pharmacol Ther             doi:10.1038/clpt.2009.252
//  RegiSCAR Kardaun 2007, Br J Dermatol                    doi:10.1111/j.1365-2133.2006.07704.x
//  Drug fever  นิยามจาก Someko 2023, Ann Clin Epidemiol 5(4):95-106 (narrative review ไม่มีระบบคะแนน)
//              น้ำหนักคะแนนและจุดตัดเป็นเกณฑ์ภายใน ยังไม่ผ่านการ validate
//  DIP      Weissman 2020, World J Gastroenterol 26(22):2902

export const SCORING_VERSION = 2;

const DAY = 86400000;
export const dayDiff = (from, to) => Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / DAY);
const num = (v) => { const n = parseFloat(v); return Number.isNaN(n) ? null : n; };

export const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** รวมคะแนน โดยข้าม key ภายใน เช่น _manual */
export const sumScores = (s) =>
  Object.entries(s || {}).reduce((a, [k, v]) => (k.startsWith('_') ? a : a + (parseInt(v, 10) || 0)), 0);

/** ใส่คะแนนอัตโนมัติ แต่ไม่ทับข้อที่ผู้ใช้แก้เอง (_manual) */
export const applyAuto = (existing = {}, auto) => {
  const manual = existing._manual || {};
  const out = { ...existing };
  Object.entries(auto).forEach(([k, v]) => { if (!manual[k]) out[k] = v; });
  return out;
};
export const setManual = (existing = {}, key, value) => ({
  ...existing, [key]: parseInt(value, 10) || 0, _manual: { ...(existing._manual || {}), [key]: true },
});

/* ───────────── RUCAM ───────────── */
export const ALT_ULN = 40;
export const ALP_ULN = 120;

/** ใช้ lab ที่มีทั้ง ALT และ ALP ซึ่งใกล้วัน onset ที่สุด (ไม่มี onset ใช้ค่าสูงสุด) */
export const classifyLiver = (labs, onset) => {
  const both = labs.filter((l) => num(l.alt) !== null && num(l.alp) > 0);
  const none = { r: null, altX: null, alpX: null, usedALT: null, usedALP: null, pattern: 'Inconclusive', meetsThreshold: false };
  if (!both.length) return none;
  let alt, alp;
  if (onset) {
    const l = both.reduce((b, x) => (Math.abs(dayDiff(onset, x.date)) < Math.abs(dayDiff(onset, b.date)) ? x : b));
    alt = num(l.alt); alp = num(l.alp);
  } else {
    alt = Math.max(...both.map((l) => num(l.alt))); alp = Math.max(...both.map((l) => num(l.alp)));
  }
  const altX = alt / ALT_ULN, alpX = alp / ALP_ULN, r = altX / alpX;
  return {
    r, altX, alpX, usedALT: alt, usedALP: alp,
    pattern: r >= 5 ? 'Hepatocellular' : r <= 2 ? 'Cholestatic' : 'Mixed',
    meetsThreshold: altX >= 5 || alpX >= 2,
  };
};
export const isCholestaticTrack = (pattern) => pattern === 'Cholestatic' || pattern === 'Mixed';

/** รวมช่วงใช้ยาที่ต่อเนื่องกัน (ห่างไม่เกิน 1 วัน) */
export const mergeCourses = (segments) => {
  const s = [...segments].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const out = [];
  s.forEach((x) => {
    const last = out[out.length - 1];
    if (last && (!last.stopDate || dayDiff(last.stopDate, x.startDate) <= 1)) {
      if (last.stopDate) last.stopDate = !x.stopDate ? '' : x.stopDate > last.stopDate ? x.stopDate : last.stopDate;
    } else out.push({ startDate: x.startDate, stopDate: x.stopDate || '' });
  });
  return out;
};

export const rucamTime = (courses, onset, chol) => {
  if (!onset) return { score: 0, latency: 'N/A', text: 'ยังไม่ได้ใส่วัน onset' };
  const idx = courses.findLastIndex((c) => c.startDate <= onset);
  if (idx < 0) return { score: 0, latency: 'Post-onset', text: 'เริ่มยาหลัง onset', excluded: true };
  const c = courses[idx];
  const d = dayDiff(c.startDate, onset);
  if (c.stopDate && c.stopDate < onset) {
    const gap = dayDiff(c.stopDate, onset), lim = chol ? 30 : 15;
    return gap <= lim
      ? { score: 1, latency: d, text: `onset หลังหยุดยา ${gap} วัน (≤${lim})` }
      : { score: 0, latency: d, text: `onset หลังหยุดยา ${gap} วัน (>${lim}) ไม่เข้าเกณฑ์ เว้นแต่ยาขับออกช้า` };
  }
  const re = idx > 0;
  const [lo, hi] = re ? [1, chol ? 90 : 15] : [5, 90];
  return { score: d >= lo && d <= hi ? 2 : 1, latency: d, text: `${re ? 'ได้ยาซ้ำ ' : ''}${d} วันหลังเริ่มยา` };
};

/** % ลดลง = (peak − ค่าปัจจุบัน) / (peak − ULN) ตามนิยาม "difference between peak and N" */
export const rucamCourse = (labs, stopDate, chol) => {
  if (!stopDate) return { score: 0, text: 'ยังใช้ยาอยู่' };
  const key = chol ? 'alp' : 'alt', uln = chol ? ALP_ULN : ALT_ULN;
  const v = labs.filter((l) => num(l[key]) !== null).map((l) => ({ date: l.date, v: num(l[key]), d: dayDiff(stopDate, l.date) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!v.length) return { score: 0, text: 'ไม่มีข้อมูล lab' };
  const peak = v.reduce((a, b) => (b.v > a.v ? b : a));
  if (peak.v <= uln) return { score: 0, text: `${key.toUpperCase()} ไม่เกิน ULN` };
  const post = v.filter((x) => x.d > 0 && x.date > peak.date).map((x) => ({ ...x, pct: ((peak.v - x.v) / (peak.v - uln)) * 100 }));
  if (!post.length) return { score: 0, text: 'ไม่มี lab หลังหยุดยา' };
  const best = (max) => post.filter((x) => x.d <= max).reduce((a, b) => (!a || b.pct > a.pct ? b : a), null);
  const say = (x) => `ลดลง ${x.pct.toFixed(0)}% ใน ${x.d} วัน`;
  if (chol) {
    const b = best(180);
    if (!b || b.pct <= 0) return { score: 0, text: 'ALP ไม่ลดลงใน 180 วัน' };
    return { score: b.pct >= 50 ? 2 : 1, text: say(b) };
  }
  const b8 = best(8), b30 = best(30);
  if (b8 && b8.pct >= 50) return { score: 3, text: say(b8) };
  if (b30 && b30.pct >= 50) return { score: 2, text: say(b30) };
  const late = post.filter((x) => x.d > 30);
  if (!late.length) return { score: 0, text: `${say(b30)} (ยังไม่ถึง 50% ให้ติดตาม ALT ต่อ)` };
  const b = best(Infinity);
  return b.pct >= 50 ? { score: 0, text: say(b) } : { score: -2, text: `${say(b)} (<50% หลังวันที่ 30)` };
};

/** Re-exposure: ต้องมีค่าก่อนให้ซ้ำ และให้ซ้ำหลังเกิดปฏิกิริยาครั้งแรก */
export const rucamRechallenge = (courses, labs, onset, chol, otherActive = () => false) => {
  const no = { score: 0, done: false, text: 'ไม่ได้รับยาซ้ำ' };
  const key = chol ? 'alp' : 'alt', uln = chol ? ALP_ULN : ALT_ULN, cap = (chol ? 2 : 5) * uln;
  const v = labs.filter((l) => num(l[key]) !== null).map((l) => ({ date: l.date, v: num(l[key]) })).sort((a, b) => a.date.localeCompare(b.date));
  const c = courses.slice(1).find((x) => (onset && x.startDate > onset) || v.some((l) => l.date < x.startDate && l.v >= cap));
  if (!c) return no;
  const before = v.filter((l) => l.date <= c.startDate).at(-1);
  const after = v.filter((l) => l.date > c.startDate);
  if (!before || !after.length) return { score: 0, done: true, text: 'ได้ยาซ้ำ แต่ไม่มีค่า lab ก่อนและหลังให้ครบ' };
  const max = Math.max(...after.map((l) => l.v));
  if (max <= uln) return { score: -2, done: true, text: `ได้ยาซ้ำ ค่าสูงสุด ${max} ไม่เกิน ULN` };
  if (max >= 2 * before.v && before.v < cap) {
    const others = otherActive(c);
    return { score: others ? 1 : 3, done: true, text: `ได้ยาซ้ำ ${before.v} → ${max}${others ? ' (มียาอื่นร่วม)' : ''}` };
  }
  return { score: 0, done: true, text: `ได้ยาซ้ำ ${before.v} → ${max} แปลผลไม่ได้` };
};

/** ยาอื่นที่เวลาเข้าได้กับ onset: −1, เป็น hepatotoxin ที่รู้จัก: −2 */
export const rucamConcomitant = (others, onset, chol, isKnown) => {
  if (!onset) return 0;
  const compatible = others.filter((o) => rucamTime(o.courses, onset, chol).score > 0);
  if (!compatible.length) return 0;
  return compatible.some((o) => isKnown(o.name)) ? -2 : -1;
};

export const interpretRucam = (total, excluded) =>
  excluded || total <= 0 ? 'Excluded' : total >= 9 ? 'Highly Probable' : total >= 6 ? 'Probable' : total >= 3 ? 'Possible' : 'Unlikely';

/* ───────────── ALDEN ───────────── */
/** prevSame = เคยเป็น SJS/TEN จากยานี้มาก่อน: 1-4 วัน = +3, 5-56 วัน = +1 */
export const aldenTime = (startDate, index, prevSame = false) => {
  if (!startDate || !index) return -3;
  const d = dayDiff(startDate, index);
  if (d <= 0) return -3;
  if (d > 56) return -1;
  if (prevSame) return d <= 4 ? 3 : 1;
  return d <= 4 ? 1 : d <= 28 ? 3 : 2;
};
/** ข้อ 6: จัดอันดับตามคะแนนข้อ 1-5 ถ้ามียา >3 ให้หัก 1 จากยาอื่นทุกตัวที่คะแนนต่ำกว่าอันดับหนึ่ง */
export const aldenOtherCause = (scores) => {
  const mid = (x) => x.time + x.presence + x.prechallenge + x.dechallenge + x.notoriety;
  const top = Math.max(...Object.values(scores).map(mid));
  return Object.fromEntries(Object.entries(scores).map(([id, x]) =>
    [id, applyAuto(x, { otherCause: top > 3 && mid(x) < top ? -1 : 0 })]));
};
/** halfLifeH = ค่าครึ่งชีวิต (ชม.) ถ้าไม่ใส่และหยุดยาเกิน 5 วัน ให้ −1 ไว้ก่อนและต้องตรวจเอง */
export const aldenPresence = (stopDate, index, halfLifeH) => {
  if (!stopDate || !index || stopDate >= index) return { score: 0, text: 'ได้ยาถึง index day' };
  const gap = dayDiff(stopDate, index), t = num(halfLifeH);
  if (t > 0) {
    return gap * 24 < 5 * t
      ? { score: 0, text: `หยุดก่อน ${gap} วัน (<5 t½)` }
      : { score: -3, text: `หยุดก่อน ${gap} วัน (≥5 t½) เลือก −1 ถ้าไต/ตับผิดปกติหรือมี DDI` };
  }
  return { score: gap > 5 ? -1 : 0, text: `หยุดก่อน ${gap} วัน ยังไม่ใส่ t½ ต้องตรวจเอง`, needsReview: true };
};
/** ใช้ยาต่อหลัง onset แล้ว % detachment ลดลง = dechallenge −2 */
export const aldenContinuedWithoutHarm = (intervals, index, logs, today = localToday()) => {
  if (!index) return false;
  const v = logs.filter((l) => l.date > index && num(l.detachment) !== null &&
    intervals.some((i) => l.date >= i.startDate && l.date <= (i.stopDate || today)))
    .sort((a, b) => a.date.localeCompare(b.date)).map((l) => num(l.detachment));
  return v.length > 1 && v.at(-1) < v[0] && v.every((x, i) => i === 0 || x <= v[i - 1]);
};
export const interpretAlden = (t) =>
  t >= 6 ? 'Very Probable' : t >= 4 ? 'Probable' : t >= 2 ? 'Possible' : t >= 0 ? 'Unlikely' : 'Very Unlikely';

/* ───────────── RegiSCAR (DRESS) ───────────── */
export const regiscar = (c, labs = []) => {
  const max = (k) => Math.max(0, ...labs.map((l) => num(l[k]) || 0));
  const b = [];
  const add = (label, detail, score) => b.push({ label, detail, score });

  const fever = c.fever === true || max('temp') >= 38.5;
  add('Fever ≥ 38.5°C', fever ? 'Present (0)' : c.fever === false ? 'Absent (−1)' : 'Unknown (−1)', fever ? 0 : -1);
  add('Lymph Nodes', '>1 cm, ≥2 sites', c.enlargedNodes ? 1 : 0);

  const eos = max('eosin');
  const pct = Math.max(0, ...labs.filter((l) => num(l.wbc) !== null && num(l.wbc) < 4000).map((l) => num(l.eosPct) || 0));
  const es = eos >= 1500 || pct >= 20 ? 2 : eos >= 700 || pct >= 10 ? 1 : 0;
  add('Eosinophilia', pct >= 10 ? `${pct}% (WBC <4,000)` : es === 2 ? '≥1500' : es === 1 ? '700–1499' : '<700', es);
  add('Atypical Lymph', c.atypicalLymph ? 'Present' : 'Absent / Unknown', c.atypicalLymph ? 1 : 0);

  add('Rash > 50% BSA', c.rashPresent && c.rashBSA ? 'Yes' : 'No / Unknown', c.rashPresent && c.rashBSA ? 1 : 0);
  const sug = !c.rashPresent ? 0 : (c.rashFeatures || []).length >= 2 ? 1 : -1;
  add('Rash suggesting DRESS', !c.rashPresent ? 'No rash recorded' : sug === 1 ? '≥2 features' : '<2 features', sug);
  add('Biopsy suggesting DRESS', c.biopsy === false ? 'No (−1)' : c.biopsy === true ? 'Yes (0)' : 'Not done / Unknown (0)', c.biopsy === false ? -1 : 0);

  const n = (c.selectedOrgans || []).length;
  add('Internal Organs', `${n} involved`, Math.min(2, n));
  add('Resolution ≥ 15 days', c.resolutionDays ? 'Yes (0)' : 'No / Unknown (−1)', c.resolutionDays ? 0 : -1);
  add('Other causes excluded', c.exclusions ? '≥3 tests negative' : 'Incomplete', c.exclusions ? 1 : 0);

  const total = b.reduce((a, x) => a + x.score, 0);
  return { total, breakdown: b, interpretation: total > 5 ? 'Definite' : total >= 4 ? 'Probable' : total >= 2 ? 'Possible' : 'No DRESS' };
};

/* ───────────── Naranjo ───────────── */
export const interpretNaranjo = (t) => (t >= 9 ? 'Definite' : t >= 5 ? 'Probable' : t >= 1 ? 'Possible' : 'Doubtful');

const naranjoQ2 = (courses, onset) => (!onset || !courses.length ? 0 : courses[0].startDate <= onset ? 2 : -1);

/** Naranjo ข้อ 2-4 จากบันทึกอาการรายวัน (ผื่น) */
export const naranjoFromLogs = (periods, logs, onset, today = localToday()) => {
  const courses = mergeCourses(periods);
  const better = (l) => l.status === 'Better' || l.status === 'No Symptoms';
  const during = (c) => logs.filter((l) => l.date >= c.startDate && l.date <= (c.stopDate || today));
  const q3 = courses.some((c, i) => c.stopDate && logs.some((l) =>
    l.date > c.stopDate && (!onset || l.date >= onset) && (!courses[i + 1] || l.date < courses[i + 1].startDate) && better(l))) ? 1 : 0;
  // ข้อ 4 = ให้ยา "ซ้ำ" หลังเกิดอาการเท่านั้น การใช้ยาต่อแล้วดีขึ้นไม่ใช่ rechallenge
  const re = onset ? courses.slice(1).filter((c) => c.startDate > onset).map(during).filter((x) => x.length) : [];
  const q4 = re.some((ls) => ls.some((l) => l.status === 'Worse')) ? 2 : re.length ? -1 : 0;
  // ต้องได้ยาทั้งก่อนและหลังวันที่ log ดีขึ้น (วันหยุดยาวันเดียวกันไม่นับ)
  const improvedOnDrug = !!onset && courses.some((c) => c.startDate <= onset &&
    logs.some((l) => l.date > onset && l.date < (c.stopDate || '9999') && better(l)));
  return { 2: naranjoQ2(courses, onset), 3: q3, 4: q4, improvedOnDrug };
};

/** Naranjo ข้อ 2-4 จากค่า lab (heme, electrolyte) analyze(type,value) → {status,deviation} */
export const naranjoFromLabs = (periods, labs, onset, analyze, windowDays = Infinity, today = localToday()) => {
  const courses = mergeCourses(periods);
  const L = labs.map((l) => ({ ...l, a: analyze(l.type, l.value) })).filter((l) => l.a.status !== 'Unknown').sort((x, y) => x.date.localeCompare(y.date));
  const on = (c) => (l) => l.date >= c.startDate && l.date <= (c.stopDate || today);
  // ความผิดปกติหลักต่อชนิด+ทิศทาง ภายในช่วงที่กำหนด
  const worst = (list) => {
    const m = {};
    list.filter((l) => l.a.deviation > 0).forEach((l) => {
      const k = `${l.type}|${l.a.status}`; m[k] = Math.max(m[k] || 0, l.a.deviation);
    });
    return m;
  };
  const devOf = (l, dir) => (l.a.status === dir ? l.a.deviation : 0);
  let q3 = 0;
  courses.forEach((c, i) => {
    if (!c.stopDate) return;
    const next = courses[i + 1]?.startDate || '9999';
    const w = worst(L.filter(on(c)));
    Object.entries(w).forEach(([k, dev]) => {
      const [type, dir] = k.split('|');
      if (L.some((l) => l.type === type && l.date > c.stopDate && l.date < next && dayDiff(c.stopDate, l.date) <= windowDays && devOf(l, dir) < dev * 0.5)) q3 = 1;
    });
  });
  let q4 = 0;
  courses.forEach((c, i) => {
    if (i === 0 || !onset || c.startDate <= onset || q4 === 2) return;
    const w = worst(L.filter((l) => l.date < c.startDate && l.date >= courses[0].startDate));
    Object.entries(w).forEach(([k, dev]) => {
      const [type, dir] = k.split('|');
      const before = L.filter((l) => l.type === type && l.date <= c.startDate).at(-1);
      const re = L.filter((l) => l.type === type && l.date > c.startDate && on(c)(l));
      if (!before || !re.length || devOf(before, dir) >= dev * 0.5) return; // ยังไม่ดีขึ้นก่อนให้ซ้ำ แปลผลไม่ได้
      const peak = Math.max(...re.map((l) => devOf(l, dir)));
      if (peak > devOf(before, dir)) q4 = 2; else if (q4 === 0 && peak === 0) q4 = -1;
    });
  });
  return { 2: naranjoQ2(courses, onset), 3: q3, 4: q4 };
};

/* ───────────── DIP (Weissman) ───────────── */
export const dipAuto = (periods, labs, onset, uln, today = localToday()) => {
  const courses = mergeCourses(periods);
  const first = courses[0];
  const d = onset && first ? dayDiff(first.startDate, onset) : null;
  const out = { 2: d !== null && d >= 0 && d <= 7 ? 2 : 0, 3: d === null ? 0 : d >= 0 && d <= 30 ? 1 : -1, 4: 0, 5: 0 };
  const L = labs.filter((l) => num(l.value) !== null && uln[l.type]).map((l) => ({ ...l, x: num(l.value) / uln[l.type] })).sort((a, b) => a.date.localeCompare(b.date));
  Object.keys(uln).forEach((type) => {
    const T = L.filter((l) => l.type === type);
    courses.forEach((c, i) => {
      const end = c.stopDate || today;
      if (c.stopDate) {
        const peak = Math.max(0, ...T.filter((l) => l.date >= c.startDate && l.date <= end).map((l) => l.x));
        const post = T.filter((l) => l.date > end && (!courses[i + 1] || l.date < courses[i + 1].startDate));
        if (peak > 1 && post.length) {
          if (post.some((l) => l.x <= 1 || l.x < peak * 0.5)) out[4] = 1; else if (out[4] === 0) out[4] = -1;
        }
      }
      if (i > 0 && onset && c.startDate > onset) {
        const before = T.filter((l) => l.date <= c.startDate).at(-1);
        const re = T.filter((l) => l.date > c.startDate && l.date <= end);
        if (!before || before.x >= 3 || !re.length) return;
        if (re.some((l) => l.x >= 3)) out[5] = 2; else if (out[5] === 0 && re.every((l) => l.x <= 1)) out[5] = -1;
      }
    });
  });
  return out;
};
export const interpretDip = (t) => (t > 9 ? 'Highly Probable' : t >= 6 ? 'Probable' : t >= 3 ? 'Possible' : 'Doubtful');

/* ───────────── SAMS-CI ───────────── */
export const interpretSams = (t) => (t >= 9 ? 'Probable (9-11)' : t >= 7 ? 'Possible (7-8)' : 'Unlikely (< 7)');

/* ───────────── Drug fever (เกณฑ์ภายใน) ───────────── */
export const FEVER_CUTOFF = 37.5;
const HOURS_72 = 72 * 3600000;
/**
 * c1 ไข้เกิดหลังเริ่มยา, c2 dechallenge, c4 ใช้ยาต่อแล้วไข้หายจริง
 * intervals = [{start, stop}], logs = [{date: datetime-local, temp}]
 */
export const drugFeverAuto = (intervals, logs, onset) => {
  const iv = intervals.filter((i) => i.start).sort((a, b) => a.start.localeCompare(b.start));
  const L = logs.filter((l) => l.date && num(l.temp) !== null)
    .map((l) => ({ day: l.date.slice(0, 10), t: new Date(l.date).getTime(), hot: num(l.temp) >= FEVER_CUTOFF })).sort((a, b) => a.t - b.t);
  const c1 = onset && iv.length && iv[0].start <= onset.slice(0, 10) ? 1 : -2;

  // c2: ไข้ลงภายใน 96 ชม. และไม่กลับมาใน 72 ชม. = +2, ยังมีไข้ตั้งแต่ 72 ชม. = −2, ข้อมูลไม่พอ = 0
  let c2 = 0;
  iv.forEach((i, n) => {
    if (!i.stop || c2 === 2) return;
    const next = iv[n + 1]?.start || '9999';
    const post = L.filter((l) => l.day > i.stop && l.day < next);
    const win = post.filter((l) => dayDiff(i.stop, l.day) <= 4);
    const cleared = win.some((a) => !a.hot && !post.some((b) => b.hot && b.t > a.t && b.t - a.t <= HOURS_72));
    if (cleared) c2 = 2; else if (win.some((l) => l.hot && dayDiff(i.stop, l.day) >= 3)) c2 = -2;
  });

  // c4: ต้องไม่มีไข้ต่อเนื่อง ≥72 ชม. ขณะยังได้ยา ค่าปกติครั้งเดียวไม่พอ (ไข้ขึ้นลงหรือได้ยาลดไข้)
  const on = onset ? new Date(onset).getTime() : null;
  const tolerated = on !== null && iv.some((i) => {
    const d = L.filter((l) => l.t >= on && l.day >= i.start && (!i.stop || l.day < i.stop));
    const tail = d.slice(d.findLastIndex((l) => l.hot) + 1);
    return tail.length > 1 && tail.at(-1).t - tail[0].t >= HOURS_72;
  });
  return { c1, c2, c4: tolerated ? -2 : 0 };
};
