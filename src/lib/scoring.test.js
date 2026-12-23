import { describe, expect, it, test } from 'vitest';
import {
  aldenContinuedWithoutHarm, aldenOtherCause, aldenPresence, aldenTime, applyAuto, classifyLiver, dayDiff, dipAuto, drugFeverAuto, interpretAlden, interpretDip,
  interpretNaranjo, interpretRucam, interpretSams, mergeCourses, naranjoFromLabs, naranjoFromLogs, regiscar,
  rucamConcomitant, rucamCourse, rucamRechallenge, rucamTime, setManual, sumScores,
} from './scoring';

const day = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10); // day(0) = 1 ม.ค. 2026
const alt = (n, v) => ({ date: day(n), alt: v });
const alp = (n, v) => ({ date: day(n), alp: v });

describe('RUCAM', () => {
  it.each([[400, 120, 'Hepatocellular'], [200, 120, 'Hepatocellular'], [120, 120, 'Mixed'], [80, 120, 'Cholestatic'], [40, 480, 'Cholestatic']])(
    'ALT %i ALP %i = %s', (a, p, e) => expect(classifyLiver([{ date: day(0), alt: a, alp: p }], day(0)).pattern).toBe(e));
  test('ไม่มี ALP แยก pattern ไม่ได้', () => expect(classifyLiver([alt(0, 400)], day(0)).pattern).toBe('Inconclusive'));
  test('ข้าม lab ที่ไม่มี ALP แม้ใกล้ onset กว่า', () =>
    expect(classifyLiver([alt(0, 900), { date: day(2), alt: 400, alp: 120 }], day(0)).usedALT).toBe(400));

  it.each([[4, 1], [5, 2], [90, 2], [91, 1]])('onset %i วันหลังเริ่มยา = %i', (d, e) =>
    expect(rucamTime([{ startDate: day(0), stopDate: '' }], day(d), false).score).toBe(e));
  it.each([[15, false, 1], [16, false, 0], [30, true, 1], [31, true, 0]])('onset %i วันหลังหยุด chol=%s = %i', (gap, chol, e) =>
    expect(rucamTime([{ startDate: day(0), stopDate: day(10) }], day(10 + gap), chol).score).toBe(e));
  test('เริ่มยาหลัง onset = excluded', () => expect(rucamTime([{ startDate: day(5), stopDate: '' }], day(0), false).excluded).toBe(true));

  // peak 440, ULN 40: ลด 50% ของส่วนที่เกิน ULN = 240
  it.each([
    ['≥50% ใน 8 วัน', [alt(8, 240)], 3], ['49% ใน 8 วัน', [alt(8, 244)], 0], ['≥50% วันที่ 9', [alt(9, 240)], 2],
    ['≥50% วันที่ 30', [alt(30, 240)], 2], ['≥50% หลังวันที่ 30', [alt(30, 400), alt(45, 100)], 0], ['<50% หลังวันที่ 30', [alt(40, 400)], -2],
  ])('course hep: %s', (_, post, e) => expect(rucamCourse([alt(0, 440), ...post], day(0), false).score).toBe(e));
  test('ยังใช้ยาอยู่ = 0', () => expect(rucamCourse([alt(0, 440), alt(8, 50)], '', false).score).toBe(0));
  it.each([[[alp(180, 240)], 2], [[alp(100, 400)], 1], [[alp(100, 480)], 0]])('course chol', (post, e) =>
    expect(rucamCourse([alp(0, 480), ...post], day(0), true).score).toBe(e));

  const two = [{ startDate: day(0), stopDate: day(10) }, { startDate: day(40), stopDate: day(45) }];
  it.each([
    ['ALT เท่าตัว ยาเดียว', [alt(10, 400), alt(40, 50), alt(44, 120)], false, 3],
    ['ALT เท่าตัว มียาอื่น', [alt(10, 400), alt(40, 50), alt(44, 120)], true, 1],
    ['ไม่เกิน ULN', [alt(10, 400), alt(40, 30), alt(44, 38)], false, -2],
    ['ไม่ถึงเท่าตัว', [alt(10, 400), alt(40, 70), alt(44, 100)], false, 0],
    ['ก่อนให้ซ้ำสูงเกิน 5N', [alt(10, 900), alt(40, 300), alt(44, 700)], false, 0],
  ])('rechallenge: %s', (_, labs, others, e) => expect(rucamRechallenge(two, labs, day(8), false, () => others).score).toBe(e));

  test('ยาร่วม', () => {
    const o = (name, a, b = '') => ({ name, courses: [{ startDate: day(a), stopDate: b === '' ? '' : day(b) }] });
    const known = (n) => n === 'isoniazid';
    expect(rucamConcomitant([], day(20), false, known)).toBe(0);
    expect(rucamConcomitant([o('x', 30)], day(20), false, known)).toBe(0); // เริ่มหลัง onset
    expect(rucamConcomitant([o('x', 0)], day(20), false, known)).toBe(-1);
    expect(rucamConcomitant([o('isoniazid', 0)], day(20), false, known)).toBe(-2);
  });
  it.each([[0, 'Excluded'], [1, 'Unlikely'], [3, 'Possible'], [6, 'Probable'], [9, 'Highly Probable']])('%i = %s', (s, e) => expect(interpretRucam(s)).toBe(e));
});

describe('ALDEN', () => {
  it.each([[-1, -3], [0, -3], [1, 1], [4, 1], [5, 3], [28, 3], [29, 2], [56, 2], [57, -1]])('%i วัน = %i', (d, e) =>
    expect(aldenTime(day(10), day(10 + d))).toBe(e));
  it.each([[2, 3], [10, 1], [56, 1], [57, -1], [0, -3]])('เคยแพ้ยาเดิม %i วัน = %i', (d, e) => expect(aldenTime(day(10), day(10 + d), true)).toBe(e));
  test('ข้อ 6 หักทุกตัวยกเว้นอันดับหนึ่ง', () => {
    const m = (time, notoriety) => ({ time, presence: 0, prechallenge: 0, dechallenge: 0, notoriety });
    const o = (s) => Object.values(aldenOtherCause(s)).map((x) => x.otherCause);
    expect(o({ a: m(3, 3), b: m(2, 3), c: m(1, -1) })).toEqual([0, -1, -1]);
    expect(o({ a: m(3, 0), b: m(1, 0) })).toEqual([0, 0]); // สูงสุด 3 ไม่เกิน 3
    expect(o({ a: m(3, 3), b: m(3, 3) })).toEqual([0, 0]);
  });
  test('presence ใช้ 5 t½', () => {
    expect(aldenPresence(day(0), day(10), 1).score).toBe(-3);       // t½ 1 ชม. หยุด 10 วัน
    expect(aldenPresence(day(0), day(10), 60).score).toBe(0);       // 5×60 = 300 ชม. > 240
    expect(aldenPresence('', day(10), 1).score).toBe(0);
    expect(aldenPresence(day(0), day(10), '')).toMatchObject({ score: -1, needsReview: true });
  });
  test('ใช้ยาต่อแล้วดีขึ้น', () => {
    const iv = [{ startDate: day(0), stopDate: '' }], L = (n, d) => ({ date: day(n), detachment: d });
    expect(aldenContinuedWithoutHarm(iv, day(5), [L(6, '10'), L(8, '5')], day(20))).toBe(true);
    expect(aldenContinuedWithoutHarm(iv, day(5), [L(6, ''), L(8, '')], day(20))).toBe(false); // ไม่ได้กรอก %
    expect(aldenContinuedWithoutHarm(iv, day(5), [L(6, '5'), L(8, '10')], day(20))).toBe(false);
  });
  it.each([[-1, 'Very Unlikely'], [0, 'Unlikely'], [2, 'Possible'], [4, 'Probable'], [6, 'Very Probable']])('%i = %s', (s, e) => expect(interpretAlden(s)).toBe(e));
});

describe('RegiSCAR', () => {
  const full = { fever: true, resolutionDays: true };
  test('5 = Probable, 6 = Definite', () => {
    const c = { ...full, enlargedNodes: true, atypicalLymph: true, selectedOrgans: ['liver', 'kidney'], exclusions: true };
    expect(regiscar(c)).toMatchObject({ total: 5, interpretation: 'Probable' });
    expect(regiscar(c, [{ eosin: '800' }])).toMatchObject({ total: 6, interpretation: 'Definite' });
  });
  test('ไข้ไม่ทราบ = −1 และ resolution ไม่ทราบ = −1', () => expect(regiscar({ fever: null }).total).toBe(-2));
  test('biopsy ไม่เข้ากับ DRESS = −1', () => expect(regiscar({ ...full, biopsy: false }).total).toBe(-1));
  test('Eo % ใช้เฉพาะ WBC <4,000', () => {
    expect(regiscar(full, [{ wbc: '3000', eosPct: '20' }]).total).toBe(2);
    expect(regiscar(full, [{ wbc: '8000', eosPct: '20' }]).total).toBe(0);
  });
  test('ช่วงคะแนน −4 ถึง 9', () => {
    expect(regiscar({ fever: false, rashPresent: true, rashFeatures: [], biopsy: false }).total).toBe(-4);
    expect(regiscar({ ...full, enlargedNodes: true, atypicalLymph: true, rashPresent: true, rashBSA: true, rashFeatures: ['a', 'b'], selectedOrgans: ['a', 'b', 'c'], exclusions: true }, [{ eosin: '2000' }]).total).toBe(9);
  });
});

describe('Naranjo', () => {
  const log = (n, status) => ({ date: day(n), status });
  test('ผื่นดีขึ้นวันที่หยุดยา ไม่ใช่ negative rechallenge', () =>
    expect(naranjoFromLogs([{ startDate: day(0), stopDate: day(5) }], [log(5, 'Better'), log(6, 'Better')], day(4))).toEqual({ 2: 2, 3: 1, 4: 0, improvedOnDrug: false }));
  test('ดีขึ้นทั้งที่ยังใช้ยา แจ้งเตือนแต่ไม่หักข้อ 4', () =>
    expect(naranjoFromLogs([{ startDate: day(0) }], [log(6, 'Better')], day(4), day(9))).toMatchObject({ 4: 0, improvedOnDrug: true }));
  test('ให้ซ้ำแล้วแย่ลง / ไม่เป็นซ้ำ', () => {
    const p = [{ startDate: day(0), stopDate: day(5) }, { startDate: day(20), stopDate: day(22) }];
    expect(naranjoFromLogs(p, [log(21, 'Worse')], day(4))[4]).toBe(2);
    expect(naranjoFromLogs(p, [log(21, 'No Symptoms')], day(4))[4]).toBe(-1);
  });
  const an = (t, v) => { const [lo, hi] = { Plt: [150, 450], K: [3.5, 5] }[t]; const n = +v; return n < lo ? { status: 'Low', deviation: lo - n } : n > hi ? { status: 'High', deviation: n - hi } : { status: 'Normal', deviation: 0 }; };
  const lab = (n, type, value) => ({ date: day(n), type, value: String(value) });
  test('dechallenge จาก lab อยู่ในกรอบเวลา', () => {
    const p = [{ startDate: day(0), stopDate: day(5) }], L = [lab(5, 'Plt', 20), lab(12, 'Plt', 200)];
    expect(naranjoFromLabs(p, L, day(4), an, 7)[3]).toBe(1);
    expect(naranjoFromLabs(p, L, day(4), an, 6)[3]).toBe(0);
  });
  test('rechallenge นับเฉพาะ lab ชนิดเดิมที่เคยฟื้นแล้ว', () => {
    const p = [{ startDate: day(0), stopDate: day(5) }, { startDate: day(20), stopDate: day(25) }];
    const base = [lab(5, 'Plt', 20), lab(12, 'Plt', 200)];
    expect(naranjoFromLabs(p, [...base, lab(23, 'Plt', 30)], day(4), an)[4]).toBe(2);
    expect(naranjoFromLabs(p, [...base, lab(23, 'Plt', 210)], day(4), an)[4]).toBe(-1);
    expect(naranjoFromLabs(p, [...base, lab(23, 'K', 2)], day(4), an)[4]).toBe(0);
    expect(naranjoFromLabs(p, [lab(5, 'Plt', 20), lab(12, 'Plt', 25), lab(23, 'Plt', 22)], day(4), an)[4]).toBe(0);
  });
  it.each([[0, 'Doubtful'], [1, 'Possible'], [5, 'Probable'], [9, 'Definite']])('%i = %s', (s, e) => expect(interpretNaranjo(s)).toBe(e));
});

describe('DIP / SAMS / ทั่วไป', () => {
  const U = { Lipase: 160 }, l = (n, v) => ({ date: day(n), type: 'Lipase', value: String(v) });
  test('DIP latency และ dechallenge', () => {
    expect(dipAuto([{ startDate: day(0), stopDate: day(8) }], [l(7, 900), l(12, 150)], day(7), U)).toEqual({ 2: 2, 3: 1, 4: 1, 5: 0 });
    expect(dipAuto([{ startDate: day(0) }], [], day(31), U)).toEqual({ 2: 0, 3: -1, 4: 0, 5: 0 });
  });
  test('DIP rechallenge ต้อง ≥3 เท่า ULN', () => {
    const p = [{ startDate: day(0), stopDate: day(8) }, { startDate: day(30), stopDate: day(35) }], b = [l(7, 900), l(12, 150)];
    expect(dipAuto(p, [...b, l(33, 600)], day(7), U)[5]).toBe(2);
    expect(dipAuto(p, [...b, l(33, 200)], day(7), U)[5]).toBe(0);
    expect(dipAuto(p, [...b, l(33, 100)], day(7), U)[5]).toBe(-1);
  });
  test('เกณฑ์แปลผล', () => {
    expect([2, 3, 6, 9, 10].map(interpretDip)).toEqual(['Doubtful', 'Possible', 'Probable', 'Probable', 'Highly Probable']);
    expect([6, 7, 9].map(interpretSams)).toEqual(['Unlikely (< 7)', 'Possible (7-8)', 'Probable (9-11)']);
  });
  test('คะแนนที่แก้เองไม่ถูกทับ และไม่ถูกนับซ้ำ', () => {
    const s = setManual({ time: 2, risk: 0 }, 'time', '1');
    expect(sumScores(s)).toBe(1);
    expect(applyAuto(s, { time: 2, risk: 1 })).toMatchObject({ time: 1, risk: 1 });
  });
  test('ช่วงยาที่ต่อเนื่องกันรวมเป็นช่วงเดียว', () => {
    expect(mergeCourses([{ startDate: day(0), stopDate: day(5) }, { startDate: day(6), stopDate: '' }])).toEqual([{ startDate: day(0), stopDate: '' }]);
    expect(mergeCourses([{ startDate: day(0), stopDate: day(5) }, { startDate: day(8), stopDate: '' }])).toHaveLength(2);
  });
  test('dayDiff รับ datetime-local ได้', () => expect(dayDiff('2026-01-01', '2026-01-03T23:30')).toBe(2));
});

describe('Drug fever', () => {
  const T = (n, h, temp) => ({ date: `${day(n)}T${String(h).padStart(2, '0')}:00`, temp: String(temp) });
  const stopped = [{ start: day(0), stop: day(10) }], onset = `${day(8)}T08:00`;
  it.each([
    ['ไข้ลงและไม่กลับมา', [T(11, 8, 38.5), T(12, 8, 37), T(13, 8, 36.8)], 2],
    ['ไข้ลงแล้วกลับมาใน 72 ชม.', [T(11, 8, 37), T(12, 8, 38.5), T(13, 8, 38.6)], -2],
    ['มีค่าไข้แค่วันแรกหลังหยุด ยังสรุปไม่ได้', [T(11, 8, 38.5)], 0],
    ['ยังมีไข้วันที่ 3', [T(13, 8, 38.5)], -2],
    ['ไข้ลงช้ากว่า 96 ชม.', [T(13, 8, 38.5), T(16, 8, 37)], -2],
    ['ไม่มีข้อมูลหลังหยุดยา', [], 0],
  ])('dechallenge: %s', (_, logs, e) => expect(drugFeverAuto(stopped, logs, onset).c2).toBe(e));
  const going = [{ start: day(0), stop: '' }];
  it.each([
    ['ค่าปกติครั้งเดียว', [T(9, 8, 37)], 0],
    ['ไข้ขึ้นลง', [T(9, 8, 37), T(10, 8, 38.5), T(13, 8, 37)], 0],
    ['ไม่มีไข้ต่อเนื่อง 72 ชม.', [T(9, 8, 38.5), T(10, 8, 37), T(13, 8, 36.9)], -2],
  ])('ใช้ยาต่อ: %s', (_, logs, e) => expect(drugFeverAuto(going, logs, onset).c4).toBe(e));
  test('เริ่มยาหลังมีไข้', () => expect(drugFeverAuto([{ start: day(9) }], [], onset).c1).toBe(-2));
});
