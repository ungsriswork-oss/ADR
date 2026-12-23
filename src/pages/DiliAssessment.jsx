import React, { useState, useEffect, useRef } from 'react';
import {
  ALP_ULN, ALT_ULN, applyAuto, classifyLiver, interpretRucam as rucamLevel, isCholestaticTrack, mergeCourses,
  rucamConcomitant, rucamCourse, rucamRechallenge, rucamTime, setManual, sumScores,
} from '../lib/scoring';

// --- 1. CONFIGURATION ---
// Updated RUCAM: Danan & Teschke 2016 (Table 2 = hepatocellular, Table 3 = cholestatic/mixed)
const COMMON_OPTIONS = {
  concomitant: [
    { value: 0, label: 'ไม่มี / ไม่มีข้อมูล / เวลาไม่เข้ากัน' },
    { value: -1, label: 'มียาอื่นที่เวลาเข้าได้' },
    { value: -2, label: 'มี hepatotoxin ที่รู้จัก และเวลาเข้าได้' },
    { value: -3, label: 'ยาอื่นมีหลักฐานชัด (rechallenge / validated test)' },
  ],
  nonDrug: [
    { value: 2, label: 'ตัดออกได้ครบ Group I และ II' },
    { value: 1, label: 'ตัดออกได้ครบ 7 ข้อของ Group I' },
    { value: 0, label: 'ตัดออกได้ 5-6 ข้อของ Group I' },
    { value: -2, label: 'ตัดออกได้น้อยกว่า 5 ข้อ / ยังไม่ได้ตรวจ' },
    { value: -3, label: 'สาเหตุอื่นมีความเป็นไปได้สูง' },
  ],
  previous: [
    { value: 2, label: 'มีระบุในเอกสารกำกับยา' },
    { value: 1, label: 'มีรายงานตีพิมพ์ แต่ไม่อยู่ในเอกสารกำกับยา' },
    { value: 0, label: 'ไม่ทราบ / ไม่มีรายงาน' },
  ],
};
const HEP_OPTIONS = {
  ...COMMON_OPTIONS,
  time: [
    { value: 2, label: '5-90 วันหลังเริ่มยา (ได้ยาซ้ำ: 1-15 วัน)' },
    { value: 1, label: '<5 หรือ >90 วัน หรือ ≤15 วันหลังหยุดยา' },
    { value: 0, label: 'ไม่เข้าเกณฑ์ / ไม่ทราบ' },
  ],
  course: [
    { value: 3, label: 'ALT ลด ≥50% ใน 8 วัน' },
    { value: 2, label: 'ALT ลด ≥50% ใน 30 วัน' },
    { value: 0, label: 'ไม่มีข้อมูล / ยังใช้ยา / ลด ≥50% หลังวันที่ 30' },
    { value: -2, label: 'ลด <50% หลังวันที่ 30 หรือกลับสูงขึ้น' },
  ],
  risk: [
    { value: 2, label: 'อายุ ≥55 และดื่มแอลกอฮอล์เกินเกณฑ์' },
    { value: 1, label: 'อายุ ≥55 หรือดื่มแอลกอฮอล์เกินเกณฑ์' },
    { value: 0, label: 'ไม่มี' },
  ],
  rechallenge: [
    { value: 3, label: 'ALT ≥2 เท่า จากยานี้ตัวเดียว' },
    { value: 1, label: 'ALT ≥2 เท่า ร่วมกับยาอื่นที่ใช้ตอนแรก' },
    { value: 0, label: 'ไม่ได้ให้ซ้ำ / แปลผลไม่ได้' },
    { value: -2, label: 'ให้ซ้ำแล้ว ALT ไม่เกิน ULN' },
  ],
};
const CHOL_OPTIONS = {
  ...COMMON_OPTIONS,
  time: [
    { value: 2, label: '5-90 วันหลังเริ่มยา (ได้ยาซ้ำ: 1-90 วัน)' },
    { value: 1, label: '<5 หรือ >90 วัน หรือ ≤30 วันหลังหยุดยา' },
    { value: 0, label: 'ไม่เข้าเกณฑ์ / ไม่ทราบ' },
  ],
  course: [
    { value: 2, label: 'ALP ลด ≥50% ใน 180 วัน' },
    { value: 1, label: 'ALP ลด <50% ใน 180 วัน' },
    { value: 0, label: 'ไม่มีข้อมูล / คงที่ / สูงขึ้น / ยังใช้ยา' },
  ],
  risk: [
    { value: 3, label: 'มีครบ 3 ข้อ' },
    { value: 2, label: 'มี 2 ข้อ' },
    { value: 1, label: 'มี 1 ข้อ (อายุ ≥55, แอลกอฮอล์, ตั้งครรภ์)' },
    { value: 0, label: 'ไม่มี' },
  ],
  rechallenge: [
    { value: 3, label: 'ALP ≥2 เท่า จากยานี้ตัวเดียว' },
    { value: 1, label: 'ALP ≥2 เท่า ร่วมกับยาอื่นที่ใช้ตอนแรก' },
    { value: 0, label: 'ไม่ได้ให้ซ้ำ / แปลผลไม่ได้' },
    { value: -2, label: 'ให้ซ้ำแล้ว ALP ไม่เกิน ULN' },
  ],
};

// --- 2. SUB-COMPONENTS ---
const scoreColor = (v) => {
  const n = parseInt(v);
  if (n > 0) return { text: '#1a6b62', bg: '#e6f4f1', border: '#b2ddd7' };
  if (n < 0) return { text: '#8c3322', bg: '#fdf0ee', border: '#f5b8b8' };
  return { text: '#a8a099', bg: '#f4f2ee', border: '#ebe8e2' };
};

const RucamRow = ({ label, subLabel, value, onChange, optionsArr, isRequired, isManual }) => {
  const selectedOption = optionsArr.find((o) => o.value === (parseInt(value) ?? 0));
  const displayValue = selectedOption ? selectedOption.label : 'Unknown';
  const safeValue = value ?? 0;
  const sc = scoreColor(safeValue);

  return (
    <tr className={`border-b border-[#f4f2ee] last:border-0 break-inside-avoid ${isRequired ? 'bg-[#fef9f5]' : ''}`}>
      <td className="py-3 pl-4 w-[36%] align-middle text-[#2d2926] text-sm print:py-1">
        <span className="font-semibold">{label}</span>
        {isManual && (
          <span className="ml-1.5 text-[11px] font-semibold text-[#4a3ab8] bg-[#f0eeff] border border-[#cec8f6] px-1.5 rounded print:hidden">แก้เอง</span>
        )}
        {isRequired && !isManual && (
          <span className="ml-1.5 text-[9px] font-bold text-[#c4620a] bg-[#fff0e4] border border-[#f5cfa8] px-1.5 py-0.5 rounded">ต้องประเมินเอง</span>
        )}
        {subLabel && <div className="text-[11px] text-[#736b64] mt-0.5 font-normal">{subLabel}</div>}
      </td>
      <td className="py-3 px-3 align-middle print:hidden">
        <select
          className="w-full text-sm text-[#2d2926] bg-white border border-[#d6d0c8] rounded-[6px] px-2 py-1.5 focus:outline-none focus:border-[#2a9d8f] cursor-pointer"
          value={safeValue}
          onChange={onChange}
        >
          {optionsArr.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </td>
      <td className="py-3 pr-4 w-[12%] align-middle text-center print:hidden">
        <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-1 rounded-[5px] text-xs font-bold border"
          style={{ color: sc.text, background: sc.bg, borderColor: sc.border }}>
          {parseInt(safeValue) > 0 ? `+${safeValue}` : safeValue}
        </span>
      </td>
      <td className="hidden print:table-cell py-1 pr-3 text-right text-[10px]">
        {displayValue} ({parseInt(safeValue) > 0 ? `+${safeValue}` : safeValue})
      </td>
    </tr>
  );
};

const RucamCard = ({
  drugKey,
  group,
  score,
  total,
  result,
  onScoreChange,
  patientAge,
  chol,
}) => {
  const opts = chol ? CHOL_OPTIONS : HEP_OPTIONS;
  const safeScore = score || {
    time: 0,
    course: 0,
    risk: 0,
    concomitant: 0,
    nonDrug: 0,
    previous: 0,
    rechallenge: 0,
  };

  return (
    <div
      className={`print-section border-2 ${result.border} rounded-[10px] overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.06)] bg-white mb-6 break-inside-avoid`}
    >
      <div
        className={`${result.color} text-white px-5 py-3 flex justify-between items-center`}
        style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
      >
        <div>
          <h3 className="text-xl font-bold" style={{ color: 'inherit' }}>{group.name}</h3>
          <div className="flex gap-2 text-xs opacity-90 mt-1">
            <span className="bg-white/20 px-2 py-0.5 rounded border border-white/20">
              Latency: {group.latency}
            </span>
            {group.hasRechallenge && (
              <span className="bg-white/20 px-2 py-0.5 rounded border border-white/30 font-bold">
                Re-challenged
              </span>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="text-4xl font-bold leading-none print:text-xl">{total > 0 ? `+${total}` : total}</div>
          <div className="text-xs font-semibold uppercase tracking-widest opacity-90 bg-black/20 px-3 py-1 rounded-full inline-block mt-2">
            {result.text}
          </div>
        </div>
      </div>
      {safeScore._manual?.nonDrug === undefined && (
        <div className="px-4 py-2 text-sm bg-[#fef6e4] text-[#7a5500] border-b border-[#f0d98a]">
          คะแนนเบื้องต้น: ยังไม่ได้ยืนยันข้อ 5 (ตัดสาเหตุอื่น) ซึ่งเปลี่ยนคะแนนได้ตั้งแต่ −3 ถึง +2
        </div>
      )}
      <div className="bg-white p-2">
        <table className="w-full table-fixed border-collapse">
          <tbody>
            <RucamRow
              label="1. Time to Onset"
              subLabel={group.latencyText || `Diff = ${group.latency} days`}
              value={safeScore.time}
              isManual={!!safeScore._manual?.time}
              onChange={(e) => onScoreChange(drugKey, 'time', e.target.value)}
              optionsArr={opts.time}
            />
            <RucamRow
              label="2. Dechallenge"
              subLabel={group.courseLabel}
              value={safeScore.course}
              isManual={!!safeScore._manual?.course}
              onChange={(e) => onScoreChange(drugKey, 'course', e.target.value)}
              optionsArr={opts.course}
            />
            <RucamRow
              label="3. Risk Factors"
              subLabel={`Age: ${patientAge || 'N/A'}`}
              value={safeScore.risk}
              isManual={!!safeScore._manual?.risk}
              onChange={(e) => onScoreChange(drugKey, 'risk', e.target.value)}
              optionsArr={opts.risk}
            />
            <RucamRow
              label="4. Concomitant"
              subLabel="Overlap check"
              value={safeScore.concomitant}
              isManual={!!safeScore._manual?.concomitant}
              onChange={(e) =>
                onScoreChange(drugKey, 'concomitant', e.target.value)
              }
              optionsArr={opts.concomitant}
            />
            <RucamRow
              label="5. Non-Drug Causes"
              subLabel="Group I: HAV, HBV, HCV, HEV, U/S-CT, แอลกอฮอล์, ความดันต่ำ / Group II: โรคเดิม, CMV, EBV, HSV, VZV"
              value={safeScore.nonDrug}
              isManual={!!safeScore._manual?.nonDrug}
              onChange={(e) =>
                onScoreChange(drugKey, 'nonDrug', e.target.value)
              }
              optionsArr={opts.nonDrug}
              isRequired={true}
            />
            <RucamRow
              label="6. Previous Info"
              subLabel="Known toxicity"
              value={safeScore.previous}
              isManual={!!safeScore._manual?.previous}
              onChange={(e) =>
                onScoreChange(drugKey, 'previous', e.target.value)
              }
              optionsArr={opts.previous}
              isRequired={true}
            />
            <RucamRow
              label="7. Re-challenge"
              subLabel={
                group.hasRechallenge
                  ? group.rechallengeStatus
                  : 'No re-exposure'
              }
              value={safeScore.rechallenge}
              isManual={!!safeScore._manual?.rechallenge}
              onChange={(e) =>
                onScoreChange(drugKey, 'rechallenge', e.target.value)
              }
              optionsArr={opts.rechallenge}
            />
          </tbody>
        </table>
      </div>
    </div>
  );
};

// --- 3. MAIN COMPONENT ---
const DiliAssessment = ({
  patientData,
  labEntries,
  setLabEntries,
  drugList,
  setDrugList,
  symptomDate,
  setSymptomDate,
  onAnalysisComplete,
  initialAnalysisResult,
  pharmacistNote,
  onPharmacistNoteChange,
}) => {
  const [currentLab, setCurrentLab] = useState({
    date: '',
    ast: '',
    alt: '',
    alp: '',
    tbil: '',
  });
  const [currentDrug, setCurrentDrug] = useState({
    name: '',
    startDate: '',
    stopDate: '',
  });
  const [analysisResult, setAnalysisResult] = useState(
    initialAnalysisResult || null
  );
  const [rucamScores, setRucamScores] = useState(
    initialAnalysisResult?.scores || {}
  );
  const [showRLogic, setShowRLogic] = useState(false);
  const [activeTab, setActiveTab] = useState(null);
  const prevDataRef = useRef('');

  useEffect(() => {
    if (initialAnalysisResult) {
      setAnalysisResult(initialAnalysisResult);
      setRucamScores(initialAnalysisResult.scores || {});
      prevDataRef.current = JSON.stringify({
        labEntries,
        drugList,
        symptomDate,
      });

      if (initialAnalysisResult.groupedDrugs) {
        const keys = Object.keys(initialAnalysisResult.groupedDrugs);
        if (keys.length > 0) setActiveTab(keys[0]);
      }
    }
  }, [initialAnalysisResult]);

  useEffect(() => {
    const currentDataStr = JSON.stringify({
      labEntries,
      drugList,
      symptomDate,
    });
    if (prevDataRef.current && prevDataRef.current !== currentDataStr) {
      setAnalysisResult(null);
      onAnalysisComplete?.(null); // กันบันทึกคะแนนเก่าที่ไม่ตรงกับข้อมูลใหม่
    }
    prevDataRef.current = currentDataStr;
  }, [labEntries, drugList, symptomDate]);

  const handleAddLab = () => {
    if (!currentLab.date || !currentLab.alt)
      return alert('กรุณากรอกข้อมูล Lab');
    setLabEntries(
      [...labEntries, { ...currentLab, id: Date.now() }].sort(
        (a, b) => new Date(a.date) - new Date(b.date)
      )
    );
    setCurrentLab({ date: '', ast: '', alt: '', alp: '', tbil: '' });
  };
  const handleDeleteLab = (id) =>
    setLabEntries(labEntries.filter((lab) => lab.id !== id));

  const handleAddDrug = () => {
    if (!currentDrug.name || !currentDrug.startDate)
      return alert('กรุณากรอกข้อมูลยา');
    setDrugList([
      ...drugList,
      {
        ...currentDrug,
        id: Date.now(),
        normalizedName: currentDrug.name.trim().toLowerCase(),
      },
    ]);
    setCurrentDrug({ name: '', startDate: '', stopDate: '' });
  };
  const handleDeleteDrug = (id) =>
    setDrugList(drugList.filter((d) => d.id !== id));

  const rank = (groups, scores) => Object.keys(groups)
    .map((key) => ({ name: groups[key].name, total: sumScores(scores[key]) }))
    .sort((a, b) => b.total - a.total);

  const handleRucamChange = (key, criteria, value) => {
    const scores = { ...rucamScores, [key]: setManual(rucamScores[key], criteria, value) };
    setRucamScores(scores);
    if (analysisResult) {
      const next = { ...analysisResult, scores, rankedDrugs: rank(analysisResult.groupedDrugs, scores) };
      setAnalysisResult(next);
      onAnalysisComplete?.(next);
    }
  };

  // --- ANALYSIS LOGIC ---
  const performAnalysis = () => {
    const liver = classifyLiver(labEntries, symptomDate);
    const type = liver.pattern;
    const chol = isCholestaticTrack(type);

    const knownToxins = ['isoniazid', 'rifampicin', 'rifampin', 'pyrazinamide', 'meropenem', 'amoxicillin', 'clavulanate', 'ethambutol'];
    const isKnown = (name) => knownToxins.some((t) => name.toLowerCase().includes(t));

    const groupedDrugs = {};
    drugList.forEach((drug) => {
      const key = drug.normalizedName || drug.name.trim().toLowerCase();
      (groupedDrugs[key] = groupedDrugs[key] || { name: drug.name, segments: [] }).segments.push(drug);
    });
    Object.values(groupedDrugs).forEach((g) => {
      g.segments.sort((a, b) => a.startDate.localeCompare(b.startDate));
      g.courses = mergeCourses(g.segments);
    });

    const updatedRucamScores = {};
    Object.entries(groupedDrugs).forEach(([key, g]) => {
      const others = Object.entries(groupedDrugs).filter(([k]) => k !== key).map(([, o]) => o);
      const time = rucamTime(g.courses, symptomDate, chol);
      const last = g.courses[g.courses.length - 1];
      const course = rucamCourse(labEntries, last.stopDate, chol);
      const re = rucamRechallenge(g.courses, labEntries, symptomDate, chol, (c) =>
        others.some((o) => o.courses.some((x) => x.startDate <= (c.stopDate || '9999') && (x.stopDate || '9999') >= c.startDate)));

      g.latency = time.latency;
      g.latencyText = time.text;
      g.isExcludedTime = !!time.excluded;
      g.courseLabel = course.text;
      g.hasRechallenge = re.done;
      g.rechallengeStatus = re.text;

      const prev = rucamScores[key] || {};
      // ข้อที่ต้องประเมินเอง: คงค่าที่ผู้ใช้เลือกไว้ ถ้ายังไม่เคยเลือก RUCAM ให้ −2 (ตัดสาเหตุอื่นออกได้ <5 ข้อ)
      updatedRucamScores[key] = {
        ...applyAuto(prev, {
          time: time.score,
          course: course.score,
          risk: parseInt(patientData?.age || 0, 10) >= 55 ? 1 : 0,
          concomitant: rucamConcomitant(others, symptomDate, chol, isKnown),
          previous: isKnown(g.name) ? 2 : prev.previous ?? 0,
          rechallenge: re.score,
        }),
        nonDrug: prev.nonDrug ?? -2,
      };
    });

    // Timeline Metadata
    const allDates = [
      ...drugList.map((d) => new Date(d.startDate).getTime()),
      ...drugList.map((d) =>
        d.stopDate
          ? new Date(d.stopDate).getTime()
          : new Date(d.startDate).getTime()
      ),
      symptomDate ? new Date(symptomDate).getTime() : null,
      ...labEntries.map((l) => new Date(l.date).getTime()),
    ].filter((d) => d && !isNaN(d));

    let timelineMeta = { min: 0, max: 0, totalDuration: 1 };
    if (allDates.length > 0) {
      let minTime = Math.min(...allDates);
      let maxTime = Math.max(...allDates);
      maxTime = maxTime || minTime + 86400000;
      const range = maxTime - minTime;
      const padding = range > 0 ? range * 0.05 : 86400000 * 5;
      timelineMeta = {
        min: minTime - padding,
        max: maxTime + padding,
        totalDuration: maxTime + padding - (minTime - padding),
      };
    }

    setRucamScores(updatedRucamScores);

    const fx = (x) => (x === null ? '-' : x.toFixed(2));
    const result = {
      rFactor: fx(liver.r),
      type,
      chol,
      altRatio: fx(liver.altX),
      alpRatio: fx(liver.alpX),
      usedALT: liver.usedALT ?? '-',
      usedALP: liver.usedALP ?? '-',
      meetsThreshold: liver.meetsThreshold,
      timelineMeta,
      groupedDrugs,
      scores: updatedRucamScores,
      rankedDrugs: rank(groupedDrugs, updatedRucamScores),
    };
    setAnalysisResult(result);
    if (onAnalysisComplete) onAnalysisComplete(result);
    if (Object.keys(groupedDrugs).length > 0 && !groupedDrugs[activeTab])
      setActiveTab(Object.keys(groupedDrugs)[0]);
  };

  const calculateTotalRucam = sumScores;
  const LEVEL = {
    Excluded: { color: 'bg-[#6b6360]', border: 'border-[#d6d0c8]', isExcluded: true },
    'Highly Probable': { color: 'bg-[#b83232]', border: 'border-[#b83232]' },
    Probable: { color: 'bg-orange-700', border: 'border-orange-700' },
    Possible: { color: 'bg-yellow-700', border: 'border-yellow-700' },
    Unlikely: { color: 'bg-[#6b6360]', border: 'border-[#d6d0c8]' },
  };
  const interpretRucam = (score, excludedTime) => {
    const text = rucamLevel(score, excludedTime);
    return { text, ...LEVEL[text] };
  };

  const getRelativeDay = (dateStr) => {
    if (!symptomDate || !dateStr) return '';
    const diff = Math.ceil(
      (new Date(dateStr) - new Date(symptomDate)) / 86400000
    );
    return diff > 0 ? `Day +${diff}` : `Day ${diff}`;
  };

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="mb-10">
        <h2 className="text-sm font-bold text-[#c4620a] uppercase tracking-wider mb-4 border-b border-[#f5cfa8] pb-2 text-left">
          DILI Assessment Data
        </h2>

        <div className="print-section mb-6">
          <h3 className="text-xs font-bold text-[#736b64] mb-2 text-left print:text-black">
            Serial Lab Monitoring
          </h3>
          <div
            className="flex flex-wrap gap-2 mb-2 no-print"
            data-html2canvas-ignore
          >
            <input
              type="date"
              className="border p-1 rounded"
              value={currentLab.date}
              onChange={(e) =>
                setCurrentLab({ ...currentLab, date: e.target.value })
              }
            />
            <input
              type="number"
              placeholder="AST"
              className="border p-1 rounded"
              value={currentLab.ast}
              onChange={(e) =>
                setCurrentLab({ ...currentLab, ast: e.target.value })
              }
            />
            <input
              type="number"
              placeholder="ALT"
              className="border p-1 rounded"
              value={currentLab.alt}
              onChange={(e) =>
                setCurrentLab({ ...currentLab, alt: e.target.value })
              }
            />
            <input
              type="number"
              placeholder="ALP"
              className="border p-1 rounded"
              value={currentLab.alp}
              onChange={(e) =>
                setCurrentLab({ ...currentLab, alp: e.target.value })
              }
            />
            <input
              type="number"
              placeholder="T.Bil"
              className="border p-1 rounded"
              value={currentLab.tbil}
              onChange={(e) =>
                setCurrentLab({ ...currentLab, tbil: e.target.value })
              }
            />
            <button
              onClick={handleAddLab}
              className="bg-[#2a9d8f] text-white rounded font-bold hover:bg-[#1a6b62]"
            >
              + Add
            </button>
          </div>
          <div className="w-full overflow-hidden border border-[#ebe8e2] rounded-[8px] print:border-black">
            <table className="w-full text-sm text-left border-collapse table-fixed">
              <thead className="bg-[#f4f2ee] print:bg-[#ebe8e2]">
                <tr>
                  <th className="p-2 border border-[#ebe8e2] print:border-black w-1/5">
                    Date
                  </th>
                  <th className="p-2 border border-[#ebe8e2] print:border-black">
                    AST
                  </th>
                  <th className="p-2 border border-[#ebe8e2] print:border-black">
                    ALT
                  </th>
                  <th className="p-2 border border-[#ebe8e2] print:border-black">
                    ALP
                  </th>
                  <th className="p-2 border border-[#ebe8e2] print:border-black">
                    T.Bil
                  </th>
                  <th className="p-2 border border-[#ebe8e2] text-center print:hidden w-16">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {labEntries.map((l) => (
                  <tr
                    key={l.id}
                    className="border-b border-[#ebe8e2] print:border-black"
                  >
                    <td className="p-2 border-r border-[#ebe8e2] print:border-black">
                      {l.date}
                    </td>
                    <td className="p-2 border-r border-[#ebe8e2] print:border-black">
                      {l.ast}
                    </td>
                    <td className="p-2 border-r border-[#ebe8e2] print:border-black">
                      {l.alt}
                    </td>
                    <td className="p-2 border-r border-[#ebe8e2] print:border-black">
                      {l.alp}
                    </td>
                    <td className="p-2 border-r border-[#ebe8e2] print:border-black">
                      {l.tbil}
                    </td>
                    <td
                      className="p-2 text-center text-[#e07060] cursor-pointer font-bold print:hidden"
                      onClick={() => handleDeleteLab(l.id)}
                    >
                      ×
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="print-section">
          <h3 className="text-xs font-bold text-[#736b64] mb-2 text-left print:text-black">
            Culprit Drugs & Onset
          </h3>
          <div className="flex items-center gap-4 mb-4 bg-[#faf9f7] p-3 rounded border border-[#ebe8e2] print:bg-transparent print:border-black">
            <label className="text-sm font-bold text-[#b83232] print:text-black">
              Symptom Onset Date:
            </label>
            <input
              type="date"
              value={symptomDate}
              onChange={(e) => setSymptomDate(e.target.value)}
              className="border p-1 rounded print:border-0 print:p-0 print:font-bold"
            />
          </div>
          <div className="w-full overflow-hidden mb-4 border border-[#ebe8e2] rounded-[8px] print:border-black">
            <table className="w-full text-sm text-left border-collapse table-fixed">
              <thead className="bg-[#f4f2ee] print:bg-[#ebe8e2]">
                <tr>
                  <th className="p-2 border border-[#ebe8e2] print:border-black w-1/3">
                    Suspected Drug
                  </th>
                  <th className="p-2 border border-[#ebe8e2] print:border-black">
                    Start Date
                  </th>
                  <th className="p-2 border border-[#ebe8e2] print:border-black">
                    Stop Date
                  </th>
                  <th className="p-2 border border-[#ebe8e2] text-center print:hidden w-16">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {drugList.map((d) => (
                  <tr
                    key={d.id}
                    className="border-b border-[#ebe8e2] print:border-black"
                  >
                    <td className="p-2 border-r border-[#ebe8e2] print:border-black font-medium">
                      {d.name}
                    </td>
                    <td className="p-2 border-r border-[#ebe8e2] print:border-black">
                      {d.startDate}
                    </td>
                    <td className="p-2 border-r border-[#ebe8e2] print:border-black">
                      {d.stopDate || 'Ongoing'}
                    </td>
                    <td
                      className="p-2 text-center text-[#e07060] cursor-pointer font-bold print:hidden"
                      onClick={() => handleDeleteDrug(d.id)}
                    >
                      ×
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div
            className="flex flex-wrap gap-2 mb-2 no-print items-end"
            data-html2canvas-ignore
          >
            <div>
              <label className="text-xs text-[#736b64] block">Drug Name</label>
              <input
                type="text"
                placeholder="e.g. Isoniazid"
                className="border border-[#d6d0c8] rounded-[6px] px-2 py-1.5 text-sm w-full focus:outline-none focus:border-[#2a9d8f]"
                value={currentDrug.name}
                onChange={(e) => setCurrentDrug({ ...currentDrug, name: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-[#736b64] block">Start Date</label>
              <input
                type="date"
                className="border p-1 rounded w-full"
                value={currentDrug.startDate}
                onChange={(e) =>
                  setCurrentDrug({ ...currentDrug, startDate: e.target.value })
                }
              />
            </div>
            <div>
              <label className="text-xs text-[#736b64] block">Stop Date</label>
              <input
                type="date"
                className="border p-1 rounded w-full"
                value={currentDrug.stopDate}
                onChange={(e) =>
                  setCurrentDrug({ ...currentDrug, stopDate: e.target.value })
                }
              />
            </div>
            <button
              onClick={handleAddDrug}
              className="bg-white text-[#2a9d8f] border border-[#b2ddd7] rounded-[6px] font-[500] py-1.5 h-auto hover:bg-[#e6f4f1]"
            >
              + Add Drug
            </button>
          </div>

          <div className="mt-6 flex flex-col gap-4 no-print">
            <button
              onClick={performAnalysis}
              className="w-full bg-[#2a9d8f] hover:bg-[#238f82] text-white text-lg px-8 py-3 rounded-[8px] font-bold shadow hover:shadow-[0_4px_16px_rgba(0,0,0,0.08)] transition-all transform active:scale-95 flex items-center justify-center gap-2"
            >
              <span className="text-xl"></span> View Timeline & Score
            </button>

            {/* --- Pharmacist Note Section --- */}
            <div className="bg-white border border-[#ebe8e2] rounded-[8px] shadow-[0_1px_4px_rgba(0,0,0,0.06)] p-4 text-left">
              <div className="flex items-center gap-2 mb-3 border-b border-[#f4f2ee] pb-2">
                <span className="text-lg"></span>
                <h3 className="font-bold text-[#2d2926]">Pharmacist Note</h3>
              </div>
              <textarea
                className="w-full p-3 border border-[#ebe8e2] rounded-[8px] text-sm text-[#2d2926] focus:outline-none focus:ring-[3px] focus:ring-[rgba(42,157,143,0.18)] focus:border-[#2a9d8f] focus:border-[#2a9d8f] transition-all placeholder:text-[#736b64] resize-none"
                rows="4"
                placeholder="Enter additional notes..."
                value={pharmacistNote}
                onChange={(e) =>
                  onPharmacistNoteChange &&
                  onPharmacistNoteChange(e.target.value)
                }
              />
            </div>
          </div>
        </div>
      </div>

      {analysisResult && (
        <div className="animate-fade-in">
          <h2 className="text-sm font-bold text-[#c4620a] uppercase tracking-wider mb-4 border-b border-[#f5cfa8] pb-2 text-left print:text-black print:border-black">
            Clinical Timeline & Assessment
          </h2>

          <div className="print-section mb-8 p-6 border border-[#ebe8e2] rounded-[10px] bg-white break-inside-avoid relative print:border-black">
            {symptomDate && analysisResult.timelineMeta ? (
              <div className="w-full relative">
                <div className="flex items-end pb-2 mb-2 border-b border-[#f4f2ee]">
                  <div className="w-[15%] text-right pr-4 font-bold text-[#736b64] text-xs uppercase tracking-wider">
                    TIMELINE
                  </div>
                  <div className="w-[85%] relative"></div>
                </div>

                <div className="relative">
                  <div className="absolute inset-0 flex pointer-events-none z-0">
                    <div className="w-[15%] border-r border-[#f4f2ee] h-full bg-[#faf9f7] 30"></div>
                    <div className="w-[85%] relative h-full">
                      <div className="absolute inset-0 flex justify-between opacity-20">
                        <div className="w-px bg-[#a8a099] h-full border-l border-dashed"></div>
                        <div className="w-px bg-[#a8a099] h-full border-l border-dashed"></div>
                        <div className="w-px bg-[#a8a099] h-full border-l border-dashed"></div>
                      </div>
                    </div>
                  </div>

                  <div className="relative z-10">
                    {/* DRUGS */}
                    <div className="mb-6 relative">
                      {/* Red Line INSIDE Drug section */}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-red-400/80 z-30 shadow-[0_0_8px_rgba(248,113,113,0.4)] pointer-events-none"
                        style={{
                          left: `calc(15% + ${
                            ((new Date(symptomDate).getTime() -
                              analysisResult.timelineMeta.min) /
                              analysisResult.timelineMeta.totalDuration) *
                            85
                          }%)`,
                          height: '100%',
                          WebkitPrintColorAdjust: 'exact',
                          printColorAdjust: 'exact',
                        }}
                      ></div>
                      <div
                        className="absolute -top-3 z-40 pointer-events-none transform -translate-x-1/2"
                        style={{
                          left: `calc(15% + ${
                            ((new Date(symptomDate).getTime() -
                              analysisResult.timelineMeta.min) /
                              analysisResult.timelineMeta.totalDuration) *
                            85
                          }%)`,
                        }}
                      >
                        <span
                          className="text-[9px] font-bold text-white bg-red-500 px-2 py-0.5 rounded shadow border border-white whitespace-nowrap"
                          style={{
                            WebkitPrintColorAdjust: 'exact',
                            printColorAdjust: 'exact',
                          }}
                        >
                          Onset
                        </span>
                      </div>

                      <div className="flex w-full mb-2">
                        <div className="w-[15%] text-right pr-4 font-bold text-[#736b64] text-[10px]">
                          DRUGS
                        </div>
                      </div>
                      {Object.values(analysisResult.groupedDrugs).map(
                        (group, idx) => (
                          <div
                            key={idx}
                            className="flex items-center h-10 w-full mb-1 group/row hover:bg-[#faf9f7] transition-colors rounded relative z-10"
                          >
                            <div className="w-[15%] text-right pr-4 flex flex-col items-end justify-center">
                              <span className="font-bold text-[#2d2926] text-sm truncate w-full">
                                {group.name}
                              </span>
                              {group.hasRechallenge && (
                                <span className="text-[8px] text-[#e07060] bg-red-50 px-1 rounded border border-red-100 mt-0.5">
                                  Re-chal
                                </span>
                              )}
                            </div>
                            <div className="w-[85%] relative h-full flex items-center">
                              {group.segments.map((seg, i) => {
                                const startT = new Date(
                                  seg.startDate
                                ).getTime();
                                const stopT = seg.stopDate
                                  ? new Date(seg.stopDate).getTime()
                                  : new Date(symptomDate).getTime() +
                                    30 * 86400000;
                                const leftPct =
                                  ((startT - analysisResult.timelineMeta.min) /
                                    analysisResult.timelineMeta.totalDuration) *
                                  100;
                                const widthPct =
                                  ((stopT - startT) /
                                    analysisResult.timelineMeta.totalDuration) *
                                  100;
                                return (
                                  <div
                                    key={i}
                                    className="absolute h-1 top-1/2 -translate-y-1/2 bg-[#a8a099] rounded-full shadow-[0_1px_4px_rgba(0,0,0,0.06)] group-hover/row:bg-[#faf9f7] transition-colors"
                                    style={{
                                      left: `${Math.max(0, leftPct)}%`,
                                      width: `${Math.max(1, Math.min(100 - Math.max(0, leftPct), widthPct))}%`,
                                      WebkitPrintColorAdjust: 'exact',
                                      printColorAdjust: 'exact',
                                    }}
                                  >
                                    <div
                                      className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 bg-[#a8a099] rounded-full"
                                      style={{
                                        WebkitPrintColorAdjust: 'exact',
                                        printColorAdjust: 'exact',
                                      }}
                                    ></div>
                                    <div
                                      className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 bg-[#a8a099] rounded-full"
                                      style={{
                                        WebkitPrintColorAdjust: 'exact',
                                        printColorAdjust: 'exact',
                                      }}
                                    ></div>
                                    <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[9px] font-medium text-[#736b64] bg-white border border-[#ebe8e2] px-1.5 rounded opacity-0 group-hover/row:opacity-100 transition-opacity z-50 whitespace-nowrap pointer-events-none shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
                                      {getRelativeDay(seg.startDate)} -{' '}
                                      {seg.stopDate
                                        ? getRelativeDay(seg.stopDate)
                                        : 'Ongoing'}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )
                      )}
                    </div>

                    {/* LFT */}
                    <div className="w-full relative z-20">
                      <div className="flex w-full h-8 items-center border-t border-[#f4f2ee]">
                        <div className="w-[15%] text-right pr-4">
                          <span className="font-bold text-[#2d2926] text-sm bg-[#fff0e4] text-[#7a3a00] px-2 py-0.5 rounded">
                            LFT
                          </span>
                        </div>
                        <div className="w-[85%] relative h-full">
                          {labEntries.map((l, idx) => {
                            const labTime = new Date(l.date).getTime();
                            if (
                              labTime < analysisResult.timelineMeta.min ||
                              labTime > analysisResult.timelineMeta.max
                            )
                              return null;
                            const leftPct =
                              ((labTime - analysisResult.timelineMeta.min) /
                                analysisResult.timelineMeta.totalDuration) *
                              100;
                            return (
                              <div
                                key={idx}
                                className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-orange-400 border border-white shadow-[0_1px_4px_rgba(0,0,0,0.06)]"
                                style={{
                                  left: `${leftPct}%`,
                                  transform: 'translateX(-50%)',
                                  WebkitPrintColorAdjust: 'exact',
                                  printColorAdjust: 'exact',
                                }}
                              ></div>
                            );
                          })}
                        </div>
                      </div>

                      {['AST', 'ALT', 'ALP', 'T.Bil'].map((test) => (
                        <div
                          key={test}
                          className="flex w-full h-8 items-center border-b border-slate-50"
                        >
                          <div className="w-[15%] text-right pr-4 text-xs font-bold text-[#736b64]">
                            {test}
                          </div>
                          <div className="w-[85%] relative h-full">
                            {labEntries.map((l, idx) => {
                              const labTime = new Date(l.date).getTime();
                              const val =
                                l[test.toLowerCase().replace('.', '')];
                              if (
                                labTime < analysisResult.timelineMeta.min ||
                                labTime > analysisResult.timelineMeta.max
                              )
                                return null;
                              const leftPct =
                                ((labTime - analysisResult.timelineMeta.min) /
                                  analysisResult.timelineMeta.totalDuration) *
                                100;
                              return (
                                <div
                                  key={idx}
                                  className={`absolute top-1/2 -translate-y-1/2 text-[10px] font-bold ${
                                    parseFloat(val) > 40
                                      ? 'text-[#e07060]'
                                      : 'text-[#6b6360]'
                                  }`}
                                  style={{
                                    left: `${leftPct}%`,
                                    transform: 'translate(-50%, -50%)',
                                  }}
                                >
                                  {val}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}

                      {/* DATE */}
                      <div className="flex w-full h-10 items-end mt-1 border-t border-[#ebe8e2] pt-1">
                        <div className="w-[15%] text-right pr-4 text-[10px] font-bold text-[#736b64] pb-2">
                          Date
                        </div>
                        <div className="w-[85%] relative h-full">
                          {labEntries.map((l, idx) => {
                            const labTime = new Date(l.date).getTime();
                            if (
                              labTime < analysisResult.timelineMeta.min ||
                              labTime > analysisResult.timelineMeta.max
                            )
                              return null;
                            const leftPct =
                              ((labTime - analysisResult.timelineMeta.min) /
                                analysisResult.timelineMeta.totalDuration) *
                              100;
                            return (
                              <div
                                key={idx}
                                className="absolute bottom-2 text-[10px] text-[#736b64] font-medium -rotate-45 origin-bottom-left"
                                style={{
                                  left: `${leftPct}%`,
                                  transform: 'translateX(-50%) rotate(-45deg)',
                                }}
                              >
                                {new Date(l.date).toLocaleDateString('en-GB', {
                                  day: '2-digit',
                                  month: '2-digit',
                                  year: '2-digit',
                                })}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center text-[#736b64] py-10">
                Set Onset Date to view Timeline
              </div>
            )}
          </div>

          <div className="mb-8 break-inside-avoid">
            <div
              className="flex items-center gap-4 bg-[#fff0e4] p-4 rounded-[8px] border border-[#f5cfa8] cursor-pointer hover:bg-[#fff0e4] transition print:border-black print:bg-transparent"
              onClick={() => setShowRLogic(!showRLogic)}
            >
              <div className="text-center">
                <div className="text-3xl font-extrabold text-[#c4620a] print:text-black">
                  {analysisResult.rFactor}
                </div>
                <div className="text-[10px] uppercase text-[#e09520] font-bold print:text-black">
                  R-Factor Score
                </div>
              </div>
              <div className="h-10 w-px bg-orange-200 mx-2 print:bg-black"></div>
              <div className="flex-1">
                <div className="text-lg font-bold text-[#2d2926] print:text-black">
                  {analysisResult.type} Pattern
                </div>
                <div className="text-sm text-[#6b6360]">
                  {analysisResult.type === 'Inconclusive'
                    ? 'ต้องมี ALT และ ALP วันเดียวกันจึงจะแยก pattern ได้ ตอนนี้ใช้เกณฑ์ hepatocellular'
                    : analysisResult.chol ? 'ใช้ RUCAM แบบ cholestatic / mixed (ติดตาม ALP)' : 'ใช้ RUCAM แบบ hepatocellular (ติดตาม ALT)'}
                </div>
                {analysisResult.type !== 'Inconclusive' && analysisResult.meetsThreshold === false && (
                  <div className="text-sm font-semibold text-[#8c3322]">
                    ค่า lab ยังไม่ถึงนิยาม liver injury ของ RUCAM (ALT ≥5×ULN หรือ ALP ≥2×ULN)
                  </div>
                )}
                <div className="text-xs text-[#736b64] print:hidden">
                  Click to see calculation details
                </div>
              </div>
            </div>
            {showRLogic && (
              <div
                className={`mt-2 p-4 bg-white border border-[#ebe8e2] rounded shadow-inner text-sm text-[#6b6360] print:block print:border-black print:text-black`}
              >
                <p className="font-bold mb-2 border-b pb-1 print:border-black">
                  Calculation Method:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-bold text-[#736b64] print:text-black">
                      Formulas:
                    </p>
                    <p className="font-mono bg-[#faf9f7] p-1 print:bg-transparent">
                      R = (ALT / ULN) ÷ (ALP / ULN)
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#736b64] print:text-black">
                      Values:
                    </p>
                    <p>
                      ALT: {analysisResult.usedALT}/{ALT_ULN || 40} ={' '}
                      {analysisResult.altRatio}
                    </p>
                    <p>
                      ALP: {analysisResult.usedALP}/{ALP_ULN || 120} ={' '}
                      {analysisResult.alpRatio}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="hidden print:block space-y-6">
              {Object.keys(analysisResult.groupedDrugs).map((key) => (
                <RucamCard
                  key={key}
                  drugKey={key}
                  group={analysisResult.groupedDrugs[key]}
                  score={rucamScores[key]}
                  total={calculateTotalRucam(rucamScores[key])}
                  result={interpretRucam(
                    calculateTotalRucam(rucamScores[key]),
                    analysisResult.groupedDrugs[key].isExcludedTime
                  )}
                  onScoreChange={handleRucamChange}
                  patientAge={patientData?.age}
              chol={!!analysisResult.chol}
                />
              ))}
            </div>
            <div className="print:hidden">
              <div className="flex flex-wrap gap-2 mb-4 border-b border-[#ebe8e2] pb-1">
                {Object.keys(analysisResult.groupedDrugs).map((key) => {
                  const total = calculateTotalRucam(rucamScores[key]);
                  const group = analysisResult.groupedDrugs[key];
                  const result = interpretRucam(
                    total,
                    group.isExcludedTime
                  );
                  const isActive = activeTab === key;
                  return (
                    <button
                      key={key}
                      onClick={() => setActiveTab(key)}
                      className={`px-4 py-2 rounded-t-lg border-t border-x border-b-0 text-sm font-bold transition-all ${
                        isActive
                          ? 'bg-white border-[#d6d0c8] text-[#2d2926] -mb-[1px] z-10 shadow-[0_1px_4px_rgba(0,0,0,0.06)]'
                          : 'bg-[#faf9f7] border-transparent text-[#736b64] hover:bg-[#f4f2ee]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span>{analysisResult.groupedDrugs[key].name}</span>
                        <span
                          className={`text-[10px] px-1.5 rounded-full ${result.light} ${result.textCol} border ${result.border}`}
                        >
                          {result.isExcluded ? 'Excl.' : total}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {activeTab && analysisResult.groupedDrugs[activeTab] && (
                <RucamCard
                  drugKey={activeTab}
                  group={analysisResult.groupedDrugs[activeTab]}
                  score={rucamScores[activeTab]}
                  total={calculateTotalRucam(rucamScores[activeTab])}
                  result={interpretRucam(
                    calculateTotalRucam(rucamScores[activeTab]),
                    analysisResult.groupedDrugs[activeTab].isExcludedTime
                  )}
                  onScoreChange={handleRucamChange}
                  patientAge={patientData?.age}
              chol={!!analysisResult.chol}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DiliAssessment;