import React, { useState } from 'react';
import { dayDiff, interpretSams } from '../lib/scoring';
import { 
  Calendar, 
  Activity, 
  AlertCircle, 
  CheckCircle, 
  PlayCircle, 
  StopCircle, 
  RefreshCw,
  Plus,
  Trash2
} from 'lucide-react';

// --- 1. CONFIGURATION: SAMS-CI Criteria ---
const samsCriteria = {
    distribution: {
        3: "Symmetric, hip flexors or thighs",
        2: "Symmetric, calves",
        2.1: "Symmetric, upper proximal extremities", 
        1: "Not specific to any area, asymmetric or intermittent"
    },
    onset: {
        3: "< 4 weeks",
        2: "4-12 weeks", 
        1: "> 12 weeks"
    },
    dechallenge: {
        2: "Improvement < 2 weeks",
        1: "Improvement 2-4 weeks",
        0: "No improvement > 4 weeks"
    },
    rechallenge: {
        3: "Recurrence < 4 weeks",
        1: "Recurrence 4-12 weeks",
        0: "Recurrence > 12 weeks or Do not recur"
    }
};

const SamsAssessment = ({ onAnalysisComplete, savedResult }) => {
    // --- STATE: Clinical Data ---
    const [clinicalData, setClinicalData] = useState({
        suspectedDrug: '',
        startDate: '',
        symptomDate: '',
        stopDate: '',
        improvementDate: '',
        hasRechallenge: true,  // show by default — user can ignore if N/A
        restartDate: '',
        recurrenceDate: '',
        ...(savedResult?.clinicalData || {})
    });

    // --- STATE: CPK Data (Array of { date, value }) ---
    const [cpkEntries, setCpkEntries] = useState(savedResult?.cpkData || []);
    const [newCpk, setNewCpk] = useState({ date: '', value: '' });

    // --- STATE: Scores (Answers) ---
    // '' = ยังไม่ได้ประเมิน (ไม่ให้คะแนนเต็มเป็นค่าเริ่มต้น)
    const [answers, setAnswers] = useState({ distribution: '', onset: '', dechallenge: '', rechallenge: '', ...(savedResult?.answers || {}) });
    const [manual, setManualFlags] = useState(savedResult?.manual || {});
    const [isAnalyzed, setIsAnalyzed] = useState(!!savedResult);

    // วันติดลบ (ลำดับวันสลับกัน) = null
    const getDaysDiff = (d1, d2) => {
        if (!d1 || !d2) return null;
        const d = dayDiff(d1, d2);
        return d < 0 ? null : d;
    };

    const score = (a) => {
        const pt = (v) => (v === '' || v === undefined ? null : Math.floor(parseFloat(v)));
        const breakdown = { distribution: pt(a.distribution), onset: pt(a.onset), dechallenge: pt(a.dechallenge), rechallenge: pt(a.rechallenge) };
        const missing = [['distribution', 'Distribution'], ['onset', 'Onset'], ['dechallenge', 'Dechallenge']].filter(([k]) => breakdown[k] === null).map(([, t]) => t);
        const total = Object.values(breakdown).reduce((x, y) => x + (y || 0), 0);
        const text = missing.length ? 'ข้อมูลยังไม่ครบ' : interpretSams(total);
        const colorClass = missing.length ? 'bg-[#6b6360]' : total >= 9 ? 'bg-teal-700' : total >= 7 ? 'bg-yellow-700' : 'bg-[#6b6360]';
        return { total: missing.length ? '-' : total, text, breakdown, colorClass, missing, type: 'SAMS-CI' };
    };
    const result = score(answers);

    // --- HANDLER: CPK Management ---
    const handleAddCpk = () => {
        if (newCpk.date && newCpk.value) {
            const updated = [...cpkEntries, newCpk].sort((a,b) => new Date(a.date) - new Date(b.date));
            setCpkEntries(updated);
            setNewCpk({ date: '', value: '' });
            setIsAnalyzed(false);
        }
    };

    const removeCpk = (index) => {
        const updated = [...cpkEntries];
        updated.splice(index, 1);
        setCpkEntries(updated);
        setIsAnalyzed(false);
    };

    // --- HANDLER: Auto-Calculate & Analyze ---
    const publish = (a, m) => onAnalysisComplete?.({ ...score(a), answers: a, manual: m, clinicalData, cpkData: cpkEntries });

    const handleAnalyze = () => {
        const c = clinicalData;
        const next = { ...answers };
        const set = (k, days, cuts) => {
            if (manual[k]) return;
            next[k] = days === null ? '' : days < cuts[0][0] ? cuts[0][1] : days <= cuts[1][0] ? cuts[1][1] : cuts[2];
        };
        set('onset', getDaysDiff(c.startDate, c.symptomDate), [[28, 3], [84, 2], 1]);
        set('dechallenge', getDaysDiff(c.stopDate, c.improvementDate), [[14, 2], [28, 1], 0]);
        set('rechallenge', c.hasRechallenge ? getDaysDiff(c.restartDate, c.recurrenceDate) : null, [[28, 3], [84, 1], 0]);
        setAnswers(next);
        setIsAnalyzed(true);
        publish(next, manual);
    };

    const handleChange = (field, value) => {
        setClinicalData(prev => ({ ...prev, [field]: value }));
        setIsAnalyzed(false);
        onAnalysisComplete?.(null);
    };

    const handleScoreChange = (field, value) => {
        const a = { ...answers, [field]: value };
        const m = { ...manual, [field]: value !== '' };
        setAnswers(a); setManualFlags(m);
        publish(a, m);
    };

    const dateWarnings = [
        ['startDate', 'symptomDate', 'วันเริ่มมีอาการอยู่ก่อนวันเริ่มยา'],
        ['stopDate', 'improvementDate', 'วันที่อาการดีขึ้นอยู่ก่อนวันหยุดยา'],
        ['restartDate', 'recurrenceDate', 'วันที่กลับเป็นซ้ำอยู่ก่อนวันเริ่มยาใหม่'],
    ].filter(([a, b]) => clinicalData[a] && clinicalData[b] && clinicalData[b] < clinicalData[a]).map(([, , t]) => t);

    // --- TIMELINE COMPONENT (With CPK) ---
    const Timeline = () => {
        if (!clinicalData.startDate || !clinicalData.symptomDate) return null;
        
        // 1. Gather all dates to find Range (Min/Max)
        const eventDates = [
            clinicalData.startDate, 
            clinicalData.symptomDate, 
            clinicalData.stopDate, 
            clinicalData.improvementDate,
            clinicalData.restartDate,
            clinicalData.recurrenceDate,
            ...cpkEntries.map(c => c.date)
        ].filter(d => d && !isNaN(new Date(d).getTime())).map(d => new Date(d).getTime());

        if (eventDates.length === 0) return null;

        const minTime = Math.min(...eventDates);
        const maxTime = Math.max(...eventDates);
        const totalDuration = maxTime - minTime || 86400000; // Avoid div/0, default 1 day
        // Add buffer (10% on each side)
        const buffer = totalDuration * 0.1;
        const timelineStart = minTime - buffer;
        const timelineEnd = maxTime + buffer;
        const timelineRange = timelineEnd - timelineStart;

        const getPos = (dateStr) => {
            if (!dateStr) return -999;
            const time = new Date(dateStr).getTime();
            if (isNaN(time)) return -999;
            return ((time - timelineStart) / timelineRange) * 100;
        };

        return (
            <div className="mt-8 mb-8 p-6 bg-white rounded-[10px] border border-[#ebe8e2] shadow-[0_1px_4px_rgba(0,0,0,0.05)] print:shadow-none print:border break-inside-avoid">
                <h3 className="text-sm font-bold text-[#2d2926] mb-6 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-teal-600" /> CLINICAL TIMELINE & CPK TREND
                </h3>
                
                <div className="relative w-full h-48">
                    {/* Grid Lines (Background) */}
                    <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                        <div className="border-b border-[#f4f2ee] h-full w-full"></div>
                    </div>

                    {/* 1. Drug Duration Bar (Main Statin) */}
                    {clinicalData.startDate && (
                        <div 
                            className="absolute h-3 bg-teal-200 rounded-full top-10 opacity-80 print:bg-teal-300 print:opacity-100"
                            style={{ 
                                left: `${Math.max(0, getPos(clinicalData.startDate))}%`, 
                                right: clinicalData.stopDate ? `${Math.max(0, 100 - getPos(clinicalData.stopDate))}%` : '0%',
                                minWidth: '4px'
                            }}
                        >
                             <span className="absolute -top-5 left-0 text-[10px] font-bold text-teal-700 whitespace-nowrap print:text-black">
                                {clinicalData.suspectedDrug || 'Suspected Drug'}
                             </span>
                        </div>
                    )}

                    {/* 2. Key Events (Icons) */}
                    {[
                        { date: clinicalData.startDate, icon: PlayCircle, color: 'text-green-500', label: 'Start' },
                        { date: clinicalData.symptomDate, icon: AlertCircle, color: 'text-[#e07060]', label: 'Symptom' },
                        { date: clinicalData.stopDate, icon: StopCircle, color: 'text-[#736b64]', label: 'Stop' },
                        { date: clinicalData.improvementDate, icon: CheckCircle, color: 'text-[#2a9d8f]', label: 'Improved' },
                    ].map((ev, i) => {
                        const pos = getPos(ev.date);
                        if (pos < 0 || pos > 100) return null;
                        const Icon = ev.icon;
                        return (
                            <div key={i} className="absolute top-8 flex flex-col items-center group z-10" style={{ left: `${pos}%`, transform: 'translateX(-50%)' }}>
                                <Icon className={`w-5 h-5 bg-white rounded-full ${ev.color} shadow-[0_1px_4px_rgba(0,0,0,0.05)] print:text-black print:border print:border-black`} />
                                <div className="text-[9px] font-bold text-[#736b64] mt-1 uppercase print:text-black">{ev.label}</div>
                                <div className="text-[9px] text-[#736b64] print:hidden">{new Date(ev.date).toLocaleDateString(undefined, {month:'short', day:'numeric'})}</div>
                                {/* Tooltip Line */}
                                <div className="h-24 w-px border-l border-dashed border-[#d6d0c8] absolute top-5 -z-10 print:border-[#d6d0c8]"></div>
                            </div>
                        );
                    })}

                    {/* 3. CPK Graph Points */}
                    {cpkEntries.map((cpk, i) => {
                        const pos = getPos(cpk.date);
                        if (pos < 0 || pos > 100) return null;
                        return (
                            <div key={`cpk-${i}`} className="absolute top-28 flex flex-col items-center z-20" style={{ left: `${pos}%`, transform: 'translateX(-50%)' }}>
                                <div className="w-3 h-3 bg-purple-500 rounded-full border-2 border-white shadow-md hover:scale-125 transition-transform cursor-pointer print:bg-black print:border-black"></div>
                                <div className="bg-purple-100 text-purple-800 text-[10px] font-bold px-1.5 py-0.5 rounded mt-1 shadow-[0_1px_4px_rgba(0,0,0,0.05)] whitespace-nowrap print:bg-white print:border print:border-black print:text-black">
                                    {cpk.value} <span className="text-[8px] opacity-70">U/L</span>
                                </div>
                                <div className="text-[8px] text-[#736b64] mt-0.5 print:hidden">{new Date(cpk.date).toLocaleDateString(undefined, {month:'short', day:'numeric'})}</div>
                            </div>
                        );
                    })}
                    
                    {/* Label for CPK Row */}
                    {cpkEntries.length > 0 && (
                        <div className="absolute top-32 left-0 text-[10px] font-bold text-purple-400 -translate-x-full pr-2 print:text-black">
                            CPK Level
                        </div>
                    )}
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-6 animate-fade-in">
            
            {/* 1. CLINICAL DATA FORM */}
            <div className="bg-white p-6 rounded-[10px] border border-[#ebe8e2] shadow-[0_1px_4px_rgba(0,0,0,0.05)] print:shadow-none print:border-0 print:p-0">
                <h2 className="text-sm font-bold text-teal-600 uppercase tracking-wider mb-4 border-b border-teal-100 pb-2 flex items-center gap-2 print:text-black print:border-black">
                    <Calendar className="w-4 h-4" /> 1. Clinical Data & Dates
                </h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print:grid-cols-2">
                    {/* Suspected Drug */}
                    <div className="md:col-span-2">
                        <label className="text-xs text-[#736b64] font-bold block mb-1">SUSPECTED STATIN / DRUG</label>
                        <input 
                            type="text" 
                            className="w-full text-sm border-[#d6d0c8] rounded-md p-2 focus:ring-teal-500 focus:border-[#2a9d8f] placeholder:text-[#d6d0c8]"
                            placeholder="e.g. Atorvastatin 40mg"
                            value={clinicalData.suspectedDrug}
                            onChange={e => handleChange('suspectedDrug', e.target.value)}
                        />
                    </div>

                    {/* Onset Phase */}
                    <div className="bg-teal-50/50 p-4 rounded-[8px] border border-teal-100 space-y-3 print:bg-white print:border-[#d6d0c8]">
                        <div className="flex items-center gap-2 text-teal-700 font-bold text-xs mb-2 print:text-black">
                            <PlayCircle className="w-4 h-4" /> ONSET PHASE
                        </div>
                        <div>
                            <label className="text-xs text-[#736b64] font-bold block mb-1">Date Started</label>
                            <input type="date" className="w-full text-sm border-[#d6d0c8] rounded-md" value={clinicalData.startDate} onChange={e => handleChange('startDate', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs text-[#736b64] font-bold block mb-1">Date Symptom Started</label>
                            <input type="date" className="w-full text-sm border-[#d6d0c8] rounded-md" value={clinicalData.symptomDate} onChange={e => handleChange('symptomDate', e.target.value)} />
                        </div>
                    </div>

                    {/* Dechallenge Phase */}
                    <div className="bg-[#faf9f7] p-4 rounded-[8px] border border-[#ebe8e2] space-y-3 print:bg-white print:border-[#d6d0c8]">
                        <div className="flex items-center gap-2 text-[#6b6360] font-bold text-xs mb-2 print:text-black">
                            <StopCircle className="w-4 h-4" /> DECHALLENGE PHASE
                        </div>
                        <div>
                            <label className="text-xs text-[#736b64] font-bold block mb-1">Date Stopped</label>
                            <input type="date" className="w-full text-sm border-[#d6d0c8] rounded-md" value={clinicalData.stopDate} onChange={e => handleChange('stopDate', e.target.value)} />
                        </div>
                        <div>
                            <label className="text-xs text-[#736b64] font-bold block mb-1">Date Improved</label>
                            <input type="date" className="w-full text-sm border-[#d6d0c8] rounded-md" value={clinicalData.improvementDate} onChange={e => handleChange('improvementDate', e.target.value)} />
                        </div>
                    </div>

                    {/* CPK Data Entry */}
                    <div className="md:col-span-2 bg-[#f0eeff] p-4 rounded-[8px] border border-[#cec8f6] print:bg-white print:border-[#d6d0c8]">
                         <div className="flex items-center justify-between mb-3">
                            <label className="text-xs font-bold text-purple-700 flex items-center gap-2 print:text-black">
                                <Activity className="w-4 h-4" /> CPK DATA (Creatine Phosphokinase)
                            </label>
                         </div>
                         
                         <div className="flex gap-3 mb-3 items-end print:hidden">
                            <div className="flex-1">
                                <label className="text-[10px] text-[#736b64] block mb-1">Date</label>
                                <input 
                                    type="date" 
                                    className="w-full text-xs border-[#d6d0c8] rounded"
                                    value={newCpk.date}
                                    onChange={e => setNewCpk({...newCpk, date: e.target.value})} 
                                />
                            </div>
                            <div className="flex-1">
                                <label className="text-[10px] text-[#736b64] block mb-1">CPK Value (U/L)</label>
                                <input 
                                    type="number" 
                                    className="w-full text-xs border-[#d6d0c8] rounded"
                                    placeholder="e.g. 2500"
                                    value={newCpk.value}
                                    onChange={e => setNewCpk({...newCpk, value: e.target.value})} 
                                />
                            </div>
                            <button 
                                onClick={handleAddCpk}
                                className="bg-purple-600 hover:bg-purple-700 text-white p-1.5 rounded transition shadow-[0_1px_4px_rgba(0,0,0,0.05)]"
                                title="Add CPK"
                            >
                                <Plus className="w-4 h-4" />
                            </button>
                         </div>

                         {/* CPK List */}
                         {cpkEntries.length > 0 && (
                             <div className="bg-white rounded border border-purple-100 overflow-hidden print:border-[#d6d0c8]">
                                 <table className="w-full text-xs text-left">
                                     <thead className="bg-purple-100/50 text-purple-700 font-bold print:bg-[#ebe8e2] print:text-black">
                                         <tr>
                                             <th className="p-2">Date</th>
                                             <th className="p-2">Value (U/L)</th>
                                             <th className="p-2 text-right print:hidden">Action</th>
                                         </tr>
                                     </thead>
                                     <tbody className="divide-y divide-purple-50 print:divide-slate-200">
                                         {cpkEntries.map((cpk, i) => (
                                             <tr key={i}>
                                                 <td className="p-2 text-[#6b6360]">{new Date(cpk.date).toLocaleDateString()}</td>
                                                 <td className="p-2 font-mono font-bold text-purple-600 print:text-black">{cpk.value}</td>
                                                 <td className="p-2 text-right print:hidden">
                                                     <button onClick={() => removeCpk(i)} className="text-[#736b64] hover:text-[#e07060]">
                                                         <Trash2 className="w-3 h-3" />
                                                     </button>
                                                 </td>
                                             </tr>
                                         ))}
                                     </tbody>
                                 </table>
                             </div>
                         )}
                    </div>

                    {/* Rechallenge Checkbox */}
                    <div className="md:col-span-2 border-t pt-4">
                        <div className="flex items-center gap-2 mb-3">
                            <input 
                                type="checkbox" 
                                id="hasRechallenge" 
                                className="rounded text-teal-600 focus:ring-teal-500"
                                checked={clinicalData.hasRechallenge}
                                onChange={e => handleChange('hasRechallenge', e.target.checked)}
                            />
                            <label htmlFor="hasRechallenge" className="text-sm font-bold text-[#2d2926] cursor-pointer flex items-center gap-2">
                                <RefreshCw className="w-4 h-4" /> Rechallenge (Did the patient restart the drug?)
                            </label>
                        </div>
                        
                        {/* Rechallenge always shown — optional */ (
                            <div className="grid grid-cols-2 gap-4 bg-[#fff0e4] p-4 rounded-[8px] border border-[#f5cfa8] animate-fade-in print:bg-white print:border-[#d6d0c8]">
                                <div>
                                    <label className="text-xs text-[#736b64] font-bold block mb-1">Date Restarted</label>
                                    <input type="date" className="w-full text-sm border-[#d6d0c8] rounded-md" value={clinicalData.restartDate} onChange={e => handleChange('restartDate', e.target.value)} />
                                </div>
                                <div>
                                    <label className="text-xs text-[#736b64] font-bold block mb-1">Date Recurred</label>
                                    <input type="date" className="w-full text-sm border-[#d6d0c8] rounded-md" value={clinicalData.recurrenceDate} onChange={e => handleChange('recurrenceDate', e.target.value)} />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* ANALYZE BUTTON (Hidden on Print) */}
                <div className="mt-6 flex justify-center print:hidden">
                    <button 
                        onClick={() => handleAnalyze()}
                        className="bg-[#1a6b62] hover:bg-[#145a52] text-white px-8 py-3 rounded-[8px] transition flex items-center gap-2 font-[500] text-sm"
                    >
                        View Timeline & Score
                    </button>
                </div>
            </div>

            {/* 2. TIMELINE VISUALIZATION (Shows only after Analyze) */}
            {isAnalyzed && <Timeline />}

            {/* 3. SCORING SECTION (Auto-filled but editable) */}
            {isAnalyzed && (
                <div className="animate-slide-up space-y-6">
                     <div className="print-section">
                        <h2 className="text-sm font-bold text-[#6b6360] uppercase tracking-wider mb-4 border-b border-[#ebe8e2] pb-2 flex items-center gap-2 print:text-black print:border-black">
                            <CheckCircle className="w-4 h-4" /> 2. SAMS-CI Scoring Criteria
                        </h2>
                        
                        <div className="bg-white p-6 rounded-[10px] border border-[#ebe8e2] mb-6 grid grid-cols-1 md:grid-cols-2 gap-6 print:border-0 print:p-0">
                            {/* Q1: Distribution */}
                            <div className="md:col-span-2">
                                <label className="text-xs text-[#736b64] font-bold block mb-1">1. DISTRIBUTION OF SYMPTOMS (Manual Select)</label>
                                <select 
                                    className="w-full text-sm border-[#d6d0c8] rounded-md p-2 bg-yellow-50 focus:ring-teal-500 focus:border-[#2a9d8f] print:appearance-none print:bg-white print:border-0 print:p-0 print:font-bold" 
                                    value={answers.distribution} 
                                    onChange={e => handleScoreChange('distribution', e.target.value)}
                                >
                                    <option value="">ยังไม่ได้ประเมิน</option>
                                    {Object.entries(samsCriteria.distribution).map(([score, label]) => (
                                        <option key={score} value={score}>{label} ({Math.floor(score)} pts)</option>
                                    ))}
                                </select>
                                <p className="text-[10px] text-[#736b64] mt-1 print:hidden">* This criteria depends on physical location, please select manually.</p>
                            </div>

                            {/* Q2: Onset */}
                            <div>
                                <label className="text-xs text-[#736b64] font-bold block mb-1">2. ONSET (Auto-calculated)</label>
                                <div className="p-2 bg-[#f4f2ee] rounded text-sm text-[#2d2926] font-medium mb-1 border border-[#ebe8e2] print:hidden">
                                    Duration: {getDaysDiff(clinicalData.startDate, clinicalData.symptomDate) ?? '-'} days
                                </div>
                                <select 
                                    className="w-full text-sm border-[#d6d0c8] rounded-md p-2 focus:ring-teal-500 focus:border-[#2a9d8f] print:appearance-none print:bg-white print:border-0 print:p-0 print:font-bold" 
                                    value={answers.onset} 
                                    onChange={e => handleScoreChange('onset', e.target.value)}
                                >
                                    <option value="">ยังไม่ได้ประเมิน</option>
                                    {Object.entries(samsCriteria.onset).map(([score, label]) => (
                                        <option key={score} value={score}>{label} ({Math.floor(score)} pts)</option>
                                    ))}
                                </select>
                            </div>

                            {/* Q3: Dechallenge */}
                            <div>
                                <label className="text-xs text-[#736b64] font-bold block mb-1">3. DECHALLENGE (Auto-calculated)</label>
                                <div className="p-2 bg-[#f4f2ee] rounded text-sm text-[#2d2926] font-medium mb-1 border border-[#ebe8e2] print:hidden">
                                    Improvement within: {getDaysDiff(clinicalData.stopDate, clinicalData.improvementDate) ?? '-'} days
                                </div>
                                <select 
                                    className="w-full text-sm border-[#d6d0c8] rounded-md p-2 focus:ring-teal-500 focus:border-[#2a9d8f] print:appearance-none print:bg-white print:border-0 print:p-0 print:font-bold" 
                                    value={answers.dechallenge} 
                                    onChange={e => handleScoreChange('dechallenge', e.target.value)}
                                >
                                    <option value="">ยังไม่ได้ประเมิน</option>
                                    {Object.entries(samsCriteria.dechallenge).sort((a,b) => b[0]-a[0]).map(([score, label]) => (
                                        <option key={score} value={score}>{label} ({score} pts)</option>
                                    ))}
                                </select>
                            </div>

                            {/* Q4: Rechallenge */}
                            <div>
                                <label className="text-xs text-[#736b64] font-bold block mb-1">4. RECHALLENGE (Auto-calculated)</label>
                                <select 
                                    className="w-full text-sm border-[#d6d0c8] rounded-md p-2 focus:ring-teal-500 focus:border-[#2a9d8f] print:appearance-none print:bg-white print:border-0 print:p-0 print:font-bold" 
                                    value={answers.rechallenge} 
                                    onChange={e => handleScoreChange('rechallenge', e.target.value)}
                                >
                                    <option value="">ยังไม่ได้ rechallenge</option>
                                    {Object.entries(samsCriteria.rechallenge).sort((a,b) => b[0]-a[0]).map(([score, label]) => (
                                        <option key={score} value={score}>{label} ({score} pts)</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    {dateWarnings.map((t) => <div key={t} className="text-sm font-semibold text-[#8c3322]">ตรวจวันที่: {t}</div>)}
                    {result.missing.length > 0 && <div className="text-sm text-[#7a5500]">ยังขาด: {result.missing.join(', ')} จึงยังไม่แปลผลคะแนนรวม</div>}
                    {result.missing.length === 0 && result.breakdown.rechallenge === null && (
                        <div className="text-sm text-[#7a5500]">ยังไม่ได้ rechallenge คะแนนนี้เป็นค่าเบื้องต้น (สูงสุดได้ 8 จาก 11)</div>
                    )}
                    {/* RESULT CARD */}
                    {result && (
                        <div className="print-section break-inside-avoid">
                            <div className="border-2 border-teal-500 rounded-[10px] overflow-hidden shadow-md bg-white print:border-black">
                                <div className={`${result.colorClass} text-white px-5 py-6 flex justify-between items-center print:text-black print:bg-white print:border-b-2 print:border-black`}>
                                    <div>
                                        <h3 className="text-2xl font-bold flex items-center gap-2" style={{ color: 'inherit' }}>
                                            <AlertCircle className="w-6 h-6" /> SAMS-CI Score
                                        </h3>
                                        <p className="text-sm text-white/90 print:text-black/60 mt-1">Likelihood of Statin-Associated Muscle Symptoms</p>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-3xl font-bold print:text-xl">{result.total}</div>
                                        <div className="text-sm font-bold uppercase tracking-wide bg-black/20 px-3 py-1 rounded inline-block mt-2 print:bg-[#f4f2ee] print:text-black">
                                            {result.text}
                                        </div>
                                    </div>
                                </div>
                                <div className="bg-white p-4">
                                    <table className="w-full table-auto text-sm">
                                        <thead className="bg-[#faf9f7] text-[#736b64] border-b print:bg-[#ebe8e2] print:text-black">
                                            <tr>
                                                <th className="py-2 px-3 text-left">Criteria</th>
                                                <th className="py-2 px-3 text-right">Points</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y">
                                            <tr><td className="py-2 px-3">1. Distribution (Manual)</td><td className="py-2 px-3 text-right font-bold">{result.breakdown.distribution ?? '-'}</td></tr>
                                            <tr><td className="py-2 px-3">2. Onset</td><td className="py-2 px-3 text-right font-bold">{result.breakdown.onset ?? '-'}</td></tr>
                                            <tr><td className="py-2 px-3">3. Dechallenge</td><td className="py-2 px-3 text-right font-bold">{result.breakdown.dechallenge ?? '-'}</td></tr>
                                            <tr><td className="py-2 px-3">4. Rechallenge</td><td className="py-2 px-3 text-right font-bold">{result.breakdown.rechallenge ?? '-'}</td></tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default SamsAssessment;