import React, { useState, useMemo, useEffect, useRef } from 'react';
import { NaranjoCard } from '../components/Naranjo';
import { applyAuto, naranjoFromLabs, setManual, sumScores } from '../lib/scoring';

// --- 1. CONFIGURATION & REFERENCE RANGES ---


// ✅ Reference Ranges (Hematologic Parameters)
const LAB_CONFIG = {
    Hb: { label: "Hemoglobin (Hb)", min: 12.0, max: 16.0, unit: "g/dL" },
    Hct: { label: "Hematocrit (Hct)", min: 36.0, max: 50.0, unit: "%" },
    WBC: { label: "White Blood Cells", min: 4.0, max: 10.0, unit: "x10^3/µL" },
    Plt: { label: "Platelets (Plt)", min: 150, max: 450, unit: "x10^3/µL" },
    ANC: { label: "Abs Neutrophil Count", min: 1500, max: 8000, unit: "cells/µL" },
    Retic: { label: "Reticulocyte", min: 0.5, max: 2.5, unit: "%" },
    LDH: { label: "Lactate Dehydrogenase", min: 140, max: 280, unit: "U/L" }
};

// ✅ Types of Drug-Induced Hematologic Disorders
const DISORDER_TYPES = [
    "Immune Hemolytic Anemia (DIIHA)",
    "Immune Thrombocytopenia (DITP)",
    "Neutropenia / Agranulocytosis",
    "Aplastic Anemia",
    "Megaloblastic Anemia",
    "Methemoglobinemia",
    "Other Hematologic Disorder"
];

// --- HELPER ---
const formatDate = (d) => new Date(d).toLocaleDateString('th-TH', {day: 'numeric', month: 'short'});
const formatFullDate = (d) => new Date(d).toLocaleDateString('th-TH', {day: 'numeric', month: 'short', year: '2-digit'});

// Function to check lab value against reference (Return deviation info)
const analyzeLabValue = (type, value) => {
    const conf = LAB_CONFIG[type];
    if (!conf || !value || value === "") return { status: 'Unknown', deviation: 0, text: '-', color: 'text-[#736b64]', bg: 'bg-[#faf9f7]', border: 'border-[#ebe8e2]' };
    
    const num = parseFloat(value);
    if (isNaN(num)) return { status: 'Unknown', deviation: 0, text: '-', color: 'text-[#736b64]', bg: 'bg-[#faf9f7]', border: 'border-[#ebe8e2]' };

    // Deviation: ยิ่งมากยิ่งผิดปกติ (0 = ปกติ)
    if (num < conf.min) {
        return { 
            status: 'Low', 
            deviation: conf.min - num, 
            text: `Low (${num})`, 
            color: 'text-red-700 font-bold', 
            bg: 'bg-red-50',
            border: 'border-red-200'
        };
    }
    if (num > conf.max) {
        return { 
            status: 'High', 
            deviation: num - conf.max, 
            text: `High (${num})`, 
            color: 'text-red-700 font-bold', 
            bg: 'bg-red-50',
            border: 'border-red-200'
        };
    }
    return { 
        status: 'Normal', 
        deviation: 0, 
        text: `Normal (${num})`, 
        color: 'text-green-700', 
        bg: 'bg-green-50',
        border: 'border-green-200'
    };
};

// --- CORE LOGIC (สูตรอยู่ใน lib/scoring.js) ---
// กรอบเวลาที่ค่า lab ควรฟื้นหลังหยุดยา แยกตามชนิดความผิดปกติ
const dechallengeWindow = (t = '') => /DITP|Thrombocytopenia/.test(t) ? 7 : /Aplastic|Megaloblastic/.test(t) ? 30 : 14;

const calculateScores = (drugs, labs, onset, currentScores, disorderType) => {
    const groups = {};
    drugs.forEach(d => { const k = d.name.trim().toLowerCase(); (groups[k] = groups[k] || []).push(d); });
    const out = { ...currentScores };
    Object.entries(groups).forEach(([k, periods]) => {
        out[k] = applyAuto(out[k], naranjoFromLabs(periods, labs, onset, analyzeLabValue, dechallengeWindow(disorderType)));
    });
    return out;
};

// --- UI COMPONENTS ---
// --- MAIN COMPONENT ---
const HemeAssessment = (props) => {
    const { pharmacistNote: externalNote = '' } = props;
    const [drugs, setDrugs] = useState([]);
    const [labs, setLabs] = useState([]); 
    const [onset, setOnset] = useState('');
    const [disorderType, setDisorderType] = useState(DISORDER_TYPES[0]);
    const [scores, setScores] = useState({});
    const [note, setNote] = useState(externalNote || '');

    // Inputs
    const [currentDrug, setCurrentDrug] = useState({ name: '', startDate: '', stopDate: '' });
    
    // Batch Input State
    const [batchDate, setBatchDate] = useState('');
    const [batchValues, setBatchValues] = useState({}); 

    const [isAnalyzed, setIsAnalyzed] = useState(false);
    const [activeTab, setActiveTab] = useState(null);

    // ค่าหลักทั้งหมดอยู่ที่ AssessmentForm (parent) ที่นี่แค่ sync ลงมาแสดง
    const restored = useRef(false);
    useEffect(() => {
        const d = props.drugList || [], l = props.labList || [], o = props.onset || '', sc = props.naranjoScores || {};
        setDrugs(d); setLabs(l); setOnset(o); setScores(sc); setNote(externalNote || '');
        if (props.isSavedCase && !restored.current && d.length > 0) {
            restored.current = true;
            const dt = props.initialData?.analysisResultFull?.rawData?.disorderType || DISORDER_TYPES[0];
            const newScores = calculateScores(d, l, o, sc, dt);
            setDisorderType(dt); setScores(newScores); props.setNaranjoScores?.(newScores);
            setIsAnalyzed(true); setActiveTab(d[0].name.trim().toLowerCase());
        }
    }, [props.isSavedCase, props.initialData, props.drugList, props.labList, props.onset, props.naranjoScores, externalNote]);

    const syncToParent = (newDrugs, newLabs, newOnset, newScores, newDisorder) => {
        if(newDrugs!==undefined) { setDrugs(newDrugs); if(props.setDrugList) props.setDrugList(newDrugs); }
        if(newLabs!==undefined) { setLabs(newLabs); if(props.setLabList) props.setLabList(newLabs); }
        if(newOnset!==undefined) { setOnset(newOnset); if(props.setOnset) props.setOnset(newOnset); }
        if(newScores!==undefined) { setScores(newScores); if(props.setNaranjoScores) props.setNaranjoScores(newScores); }
        if(newDisorder!==undefined) { setDisorderType(newDisorder); }

        if (props.onAnalysisComplete) {
            const d = newDrugs || drugs; const s = newScores || scores; const l = newLabs || labs; const dt = newDisorder || disorderType;
            const groups = {};
            d.forEach(obj => {
                const k = obj.name.trim().toLowerCase();
                if(!groups[k]) groups[k] = { name: obj.name, key: k, total: 0 };
                const sc = s[k] || {};
                groups[k].total = sumScores(sc);
            });
            const ranked = Object.values(groups).sort((a,b)=>b.total-a.total);
            props.onAnalysisComplete({
                rFactor: ranked[0]?.total || 0, type: 'Naranjo', rankedDrugs: ranked,
                rawData: { drugs: d, labs: l, onset: newOnset || onset, naranjoScores: s, pharmacistNote: note, disorderType: dt }
            });
        }
    };

    const performAnalysis = () => {
        // ✅ ส่ง disorderType เข้าไปด้วย
        const newScores = calculateScores(drugs, labs, onset, scores, disorderType);
        syncToParent(undefined, undefined, undefined, newScores, undefined);
        setIsAnalyzed(true);
        if(drugs.length > 0) setActiveTab(drugs[0].name.trim().toLowerCase());
    };

    const addDrug = () => { if(!currentDrug.name || !currentDrug.startDate) return; const n=[...drugs, {...currentDrug, id:Date.now()}]; syncToParent(n,undefined,undefined,undefined,undefined); setCurrentDrug({name:'',startDate:'',stopDate:''}); setIsAnalyzed(false); };
    const removeDrug = (id) => { const n=drugs.filter(d=>d.id!==id); syncToParent(n,undefined,undefined,undefined,undefined); setIsAnalyzed(false); };
    
    // ADD BATCH LABS
    const addBatchLabs = () => {
        if (!batchDate) return alert("กรุณาระบุวันที่เจาะเลือด");
        
        const newEntries = [];
        Object.entries(batchValues).forEach(([type, value]) => {
            if (value && value.trim() !== "") {
                newEntries.push({
                    id: Date.now() + Math.random(),
                    date: batchDate,
                    type: type,
                    value: value
                });
            }
        });

        if (newEntries.length === 0) return alert("กรุณากรอกค่า Lab อย่างน้อย 1 ค่า");

        const combinedLabs = [...labs, ...newEntries].sort((a,b)=>new Date(a.date)-new Date(b.date));
        syncToParent(undefined, combinedLabs, undefined, undefined, undefined);
        
        setBatchValues({});
        setIsAnalyzed(false);
    };

    const removeLab = (id) => { const n=labs.filter(l=>l.id!==id); syncToParent(undefined,n,undefined,undefined,undefined); setIsAnalyzed(false); };

    const changeScore = (k,q,v) => { const n={...scores, [k]: setManual(scores[k], q, v)}; syncToParent(undefined,undefined,undefined,n,undefined); };
    const handleNoteChange = (e) => { const val = e.target.value; setNote(val); if(props.setPharmacistNote) props.setPharmacistNote(val); };

    // Timeline Data
    const timelineData = useMemo(() => {
        if(!onset && drugs.length===0 && labs.length===0) return null;
        const msArr = [
            onset ? new Date(onset).getTime() : null,
            ...drugs.map(d => new Date(d.startDate).getTime()),
            ...drugs.map(d => d.stopDate ? new Date(d.stopDate).getTime() : new Date().getTime()),
            ...labs.map(l => new Date(l.date).getTime())
        ].filter(t => t && !isNaN(t));

        if(msArr.length === 0) return null;
        const points = [...new Set(msArr)].sort((a, b) => a - b);
        const totalPoints = points.length;
        const safeTotal = totalPoints > 1 ? totalPoints - 1 : 1;

        return {
            points, totalPoints,
            getPos: (d) => {
                if(!d) return 0;
                const t = new Date(d).getTime();
                const index = points.indexOf(t);
                if (index === -1) return 0;
                return (index / safeTotal) * 100;
            },
            getDateAtIndex: (i) => points[i]
        };
    }, [onset, drugs, labs]);

    const groupedLabs = useMemo(() => {
        const groups = {};
        labs.forEach(l => {
            if (!groups[l.date]) groups[l.date] = [];
            groups[l.date].push(l);
        });
        return groups;
    }, [labs]);

    const uniqueDrugs = useMemo(()=> [...new Set(drugs.map(d=>d.name.trim().toLowerCase()))].map(k=>drugs.find(d=>d.name.trim().toLowerCase()===k)), [drugs]);

    return (
        <div className="space-y-8 animate-fade-in pb-20">
            {/* INPUTS */}
            <div className="bg-white rounded-[10px] border border-[#ebe8e2] shadow-[0_1px_4px_rgba(0,0,0,0.05)] p-6 mb-6 print:border-black print:shadow-none break-inside-avoid">
                <div className="text-sm font-bold text-[#2d2926] border-b pb-3 mb-4 flex justify-between print:text-black print:border-black">
                    <span>🩸 Hematologic & Drug Data</span>
                    {onset && <span className="text-[#9b3060] bg-[#fbeaf0] px-2 rounded border border-[#f4c0d1] print:text-black print:border-black print:bg-transparent">Onset: {formatDate(onset)}</span>}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Drug Input & Disorder Type */}
                    <div className="space-y-4">
                        
                        {/* ✅ Disorder Type Selector */}
                        <div className="flex flex-col gap-1 mb-4 bg-[#fbeaf0] 50 p-3 rounded-[8px] border border-[#f4c0d1] print:border-black print:bg-transparent">
                            <label className="text-xs font-bold text-[#9b3060] uppercase print:text-black">Disorder Type:</label>
                            <select 
                                className="border border-rose-200 rounded px-2 py-1.5 text-sm font-bold text-[#2d2926] focus:outline-rose-500"
                                value={disorderType}
                                onChange={(e) => {
                                    setDisorderType(e.target.value);
                                    syncToParent(undefined, undefined, undefined, undefined, e.target.value);
                                }}
                            >
                                {DISORDER_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <label className="text-xs font-bold text-[#9b3060] uppercase w-28 print:text-black">ONSET DATE:</label>
                            <input type="date" value={onset} onChange={e=>{syncToParent(undefined,undefined,e.target.value,undefined,undefined); setIsAnalyzed(false);}} className="border rounded px-2 py-1 text-sm font-bold print:border-black"/>
                        </div>
                        <div className="bg-[#faf9f7] p-3 rounded-[8px] border border-[#ebe8e2] print:bg-transparent print:border-black">
                            <div className="flex flex-wrap gap-2 mb-2 print:hidden">
                                <input className="flex-1 min-w-[140px] border border-[#d6d0c8] rounded-[6px] px-2 py-1.5 text-sm focus:outline-none focus:border-[#2a9d8f]" placeholder="Drug Name" value={currentDrug.name} onChange={e=>setCurrentDrug({...currentDrug,name:e.target.value})}/>
                                <div className="min-w-[120px] flex-1"><label className="text-[10px] font-bold text-[#736b64] block mb-1">Start</label><input type="date" className="border rounded w-full px-1 py-1 text-sm" value={currentDrug.startDate} onChange={e=>setCurrentDrug({...currentDrug,startDate:e.target.value})}/></div>
                                <div className="min-w-[120px] flex-1"><label className="text-[10px] font-bold text-[#736b64] block mb-1">Stop</label><input type="date" className="border rounded w-full px-1 py-1 text-sm" value={currentDrug.stopDate} onChange={e=>setCurrentDrug({...currentDrug,stopDate:e.target.value})}/></div>
                            <button onClick={addDrug} className="bg-white text-[#2a9d8f] border border-[#b2ddd7] rounded-[6px] font-[500] px-3 h-8 flex items-center justify-center self-end">+</button>
                            </div>
                            <div className="space-y-1">
                                {drugs.map(d=>(
                                    <div key={d.id} className="flex justify-between items-center bg-white border px-2 py-1 rounded text-xs print:border-black print:bg-transparent">
                                        <span className="font-bold w-1/3 truncate">{d.name}</span>
                                        <span className="text-[#736b64] print:text-black">{formatDate(d.startDate)} - {d.stopDate?formatDate(d.stopDate):'Ongoing'}</span>
                                        <button onClick={()=>removeDrug(d.id)} className="text-[#e07060] font-bold px-2 print:hidden">×</button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Practical Lab Input Panel */}
                    <div className="bg-[#fbeaf0] 30 p-4 rounded border border-[#f4c0d1] print:bg-transparent print:border-black">
                        <div className="text-xs font-bold text-[#9b3060] mb-2 print:text-black uppercase flex justify-between items-center">
                            <span>Hematologic Panel Entry</span>
                        </div>
                        
                        {/* Batch Entry Form */}
                        <div className="print:hidden mb-4 border-b border-rose-200 pb-4">
                            <div className="flex items-center gap-2 mb-3">
                                <label className="text-xs font-bold w-20">Date:</label>
                                <input type="date" className="border rounded px-2 py-1 text-sm w-full font-bold" value={batchDate} onChange={e=>setBatchDate(e.target.value)}/>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-3 mb-3">
                                {Object.entries(LAB_CONFIG).map(([key, conf]) => {
                                    const val = batchValues[key] || '';
                                    const analysis = analyzeLabValue(key, val);
                                    return (
                                        <div key={key} className={`flex flex-col p-2 rounded border ${val ? `${analysis.border} ${analysis.bg}` : 'border-[#ebe8e2] bg-white'}`}>
                                            <div className="flex justify-between items-center mb-1">
                                                <label className="text-[10px] font-bold text-[#6b6360]">{key}</label>
                                                <span className="text-[9px] text-[#736b64]">({conf.min}-{conf.max})</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <input 
                                                    type="number" step="0.1" 
                                                    className={`border rounded px-1 py-0.5 text-sm w-full text-center font-bold ${val ? analysis.color : ''}`}
                                                    placeholder="-" 
                                                    value={val}
                                                    onChange={e => setBatchValues({...batchValues, [key]: e.target.value})}
                                                />
                                                <span className="text-[10px] text-[#736b64] w-10">{conf.unit}</span>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>

                            <button onClick={addBatchLabs} className="w-full bg-[#2a9d8f] text-white px-4 py-2 rounded text-sm font-bold hover:bg-rose-700 shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
                                Record CBC/Lab Results
                            </button>
                        </div>

                        {/* Lab History Table */}
                        <div className="max-h-60 overflow-y-auto print:max-h-none bg-white rounded border border-[#ebe8e2]">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-[#faf9f7] text-[#736b64] font-bold sticky top-0">
                                    <tr>
                                        <th className="p-2 border-b">Date</th>
                                        <th className="p-2 border-b">Values Recorded</th>
                                        <th className="p-2 border-b w-8 print:hidden"></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {Object.entries(groupedLabs).sort((a,b)=>new Date(b[0])-new Date(a[0])).map(([date, items]) => (
                                        <tr key={date} className="border-b last:border-0 hover:bg-[#faf9f7]">
                                            <td className="p-2 font-mono align-top w-20">{formatDate(date)}</td>
                                            <td className="p-2 align-top">
                                                <div className="flex flex-wrap gap-1">
                                                    {items.map(l => {
                                                        const analysis = analyzeLabValue(l.type, l.value);
                                                        return (
                                                            <span key={l.id} className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${analysis.color} ${analysis.bg} ${analysis.border}`}>
                                                                {l.type}: {l.value}
                                                            </span>
                                                        )
                                                    })}
                                                </div>
                                            </td>
                                            <td className="p-2 text-right align-top print:hidden">
                                                <button onClick={() => items.forEach(i => removeLab(i.id))} className="text-[#d6d0c8] hover:text-[#e07060] font-bold">×</button>
                                            </td>
                                        </tr>
                                    ))}
                                    {labs.length === 0 && <tr><td colSpan="3" className="p-4 text-center text-[#d6d0c8]">No lab data recorded</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>

            {/* BUTTON */}
            <div className="mb-6 print:hidden">
                <button onClick={performAnalysis} className="w-full bg-[#1a6b62] hover:bg-[#145a52] text-white py-3 rounded-[8px] font-[500]">
                    View Timeline & Score
                </button>
            </div>

            <div className="bg-white rounded-[10px] border border-[#ebe8e2] shadow-[0_1px_4px_rgba(0,0,0,0.05)] p-6 mb-6 print:border-black print:shadow-none break-inside-avoid">
                <div className="text-sm font-bold text-[#2d2926] border-b pb-3 mb-4 print:text-black print:border-black text-left">Pharmacist note</div>
                <textarea className="w-full h-32 border rounded p-3 text-sm focus:outline-rose-500 print:border-black print:h-auto" placeholder="Enter clinical assessment notes..." value={note} onChange={handleNoteChange}></textarea>
            </div>

            {/* RESULTS & TIMELINE */}
            {isAnalyzed && timelineData && (
                <div className="animate-fade-in space-y-8">
                    <div className="bg-white rounded-[10px] border border-[#ebe8e2] shadow-[0_1px_4px_rgba(0,0,0,0.05)] p-6 overflow-hidden break-inside-avoid page-break-inside-avoid print:border-black print:shadow-none relative flex flex-col">
                        <div className="text-xs font-bold text-[#736b64] uppercase mb-4 tracking-wider flex items-center gap-2 print:text-black"><span className="w-2 h-4 bg-[#fbeaf0] rounded-sm print:bg-black"></span> Timeline Visualization</div>
                        <div className="relative w-full pb-8 mt-8">
                            {/* Grid Lines */}
                            <div className="absolute inset-0 pl-[150px] pointer-events-none">
                                <div className="relative w-full h-full border-l border-[#f4f2ee] print:border-black">
                                    {timelineData.points.map((t, i) => {
                                        const pct = (i / (timelineData.totalPoints > 1 ? timelineData.totalPoints - 1 : 1)) * 100;
                                        return (
                                            <div key={i} className="absolute top-0 bottom-0 border-l border-[#f4f2ee] print:border-[#d6d0c8]" style={{left:`${pct}%`}}>
                                                <div className="absolute -bottom-6 -translate-x-1/2 text-[9px] text-[#736b64] print:text-black whitespace-nowrap">{formatFullDate(new Date(t))}</div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>

                            {/* (1) DRUG SECTION */}
                            <div className="relative z-10 border-b border-[#f4f2ee] pb-4 mb-4">
                                <div className="flex h-6 items-end pb-1">
                                    <div className="w-[150px] shrink-0 font-bold text-xs text-right pr-4 text-[#736b64] print:text-black">DRUG</div>
                                    <div className="flex-1"></div>
                                </div>
                                
                                {/* Onset Line */}
                                {onset && (
                                    <div className="absolute top-0 bottom-0 left-[150px] right-0 pointer-events-none z-0">
                                        <div className="absolute top-[-30px] bottom-0 w-0.5 bg-[#fbeaf0] border-l border-dashed border-rose-500 print:border-black -translate-x-1/2" style={{left:`${timelineData.getPos(onset)}%`}}>
                                            <div className="absolute -top-6 -left-0 -translate-x-1/2 bg-[#2a9d8f] text-white text-[9px] px-2 py-0.5 rounded shadow-[0_1px_4px_rgba(0,0,0,0.05)] font-bold whitespace-nowrap print:bg-transparent print:text-black print:border print:border-black" style={{WebkitPrintColorAdjust:'exact'}}>Onset {formatDate(onset)}</div>
                                        </div>
                                    </div>
                                )}

                                {uniqueDrugs.map(g => {
                                    const periods = drugs.filter(d => d.name.trim().toLowerCase() === g.name.trim().toLowerCase());
                                    return (
                                        <div key={g.id} className="flex h-6 items-center group relative hover:bg-[#faf9f7] rounded">
                                            <div className="w-[150px] shrink-0 pr-4 text-right text-xs font-bold text-[#6b6360] truncate print:text-black">{g.name}</div>
                                            <div className="flex-1 relative h-full">
                                                {periods.map((p, i) => { 
                                                    const s = timelineData.getPos(p.startDate); 
                                                    const e = p.stopDate ? timelineData.getPos(p.stopDate) : 100; 
                                                    const width = Math.max(0.5, e - s); 
                                                    return (
                                                        <div key={i} className="absolute h-1.5 top-2.5 bg-[#2a9d8f] rounded-full opacity-80 print:bg-black" style={{left:`${s}%`, width:`${width}%`, WebkitPrintColorAdjust:'exact'}}>
                                                            <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#1a6b62] border-2 border-white shadow-sm print:bg-black" style={{left: '0%'}}></div>
                                                            {p.stopDate && <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#e07060] border-2 border-white shadow-sm print:bg-black" style={{left: '100%'}}></div>}
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>

                            {/* (2) LAB VALUES SECTION (Stacking Logic downwards) */}
                            <div className="relative z-10">
                                <div className="flex h-6 items-end pb-1">
                                    <div className="w-[150px] shrink-0 pr-4 text-right text-[10px] text-[#736b64] print:text-black font-bold">LAB VALUES</div>
                                    <div className="flex-1"></div>
                                </div>
                                {/* ✅ ปรับเพิ่ม min-h และลบ mt-12 เดิมออก เพื่อให้มีที่งอกลงล่าง */}
                                <div className="flex items-start mt-2 min-h-[120px]">
                                    <div className="w-[150px] shrink-0"></div> 
                                    <div className="flex-1 relative h-full">
                                        {Object.entries(groupedLabs).map(([date, dateLabs]) => {
                                            let pos = timelineData.getPos(date);
                                            if (pos < 0 || pos > 100) return null;
                                            
                                            return (
                                                <div key={date} className="absolute top-0 -translate-x-1/2 flex flex-col items-center group cursor-pointer print:z-50" style={{left:`${pos}%`}}>
                                                    
                                                    {/* ✅ Single Neutral Anchor อยู่ด้านบนสุดของ Lab (ติดแกน x) */}
                                                    <div className="w-2 h-2 rounded-full bg-[#d6d0c8] ring-2 ring-white print:bg-black z-10"></div>
                                                    
                                                    {/* ✅ Values Stack งอกลงด้านล่างแทน */}
                                                    <div className="mt-1.5 flex flex-col gap-1 items-center">
                                                        {dateLabs.map((l, i) => {
                                                             const analysis = analyzeLabValue(l.type, l.value);
                                                             return (
                                                                <div key={i} className={`text-[9px] font-bold px-1 border rounded shadow-[0_1px_4px_rgba(0,0,0,0.05)] whitespace-nowrap print:border-black print:shadow-none opacity-90 hover:opacity-100 hover:scale-110 transition-transform ${analysis.bg} ${analysis.color} ${analysis.border}`}>
                                                                    {l.type}: {l.value}
                                                                </div>
                                                             )
                                                        })}
                                                    </div>
                                                    
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* SCORES */}
                    <div className="print:break-before-auto">
                        <div className="flex flex-wrap gap-2 mb-4 border-b pb-1 print:hidden">{uniqueDrugs.map(d=>{
                            const k = d.name.trim().toLowerCase(); const total=sumScores(scores[k]||{});
                            return <button key={d.id} onClick={()=>setActiveTab(k)} className={`px-4 py-2 rounded-t-lg border-t border-x border-b-0 text-sm font-bold ${activeTab===k?'bg-white text-[#9b3060] -mb-px z-10':'bg-[#faf9f7] text-[#736b64]'}`}>{d.name} ({total})</button>
                        })}</div>
                        <div className="hidden print:block space-y-4">
                            {uniqueDrugs.map(d => {
                                const k = d.name.trim().toLowerCase();
                                const grp = {name: d.name, key: k, periods: drugs.filter(x=>x.name.trim().toLowerCase()===k)};
                                const tot = sumScores(scores[k]||{});
                                return <div key={k} style={{ pageBreakBefore: 'always' }} className="break-inside-avoid"><NaranjoCard key={k} group={grp} scoreMap={scores[k]} total={tot} onScoreChange={()=>{}} /></div>
                            })}
                        </div>
                        <div className="print:hidden">
                            {activeTab && (
                                <NaranjoCard group={{name: uniqueDrugs.find(d=>d.name.trim().toLowerCase()===activeTab)?.name, key:activeTab, periods:drugs.filter(d=>d.name.trim().toLowerCase()===activeTab)}} scoreMap={scores[activeTab]||{}} total={sumScores(scores[activeTab]||{})} onScoreChange={changeScore}/>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default HemeAssessment;