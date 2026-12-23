import React, { useState, useMemo, useEffect } from 'react';
import { NaranjoCard } from '../components/Naranjo';
import { applyAuto, naranjoFromLabs, setManual, sumScores } from '../lib/scoring';

// --- 1. CONFIGURATION & REFERENCE RANGES ---


// ✅ Reference Ranges (Adult)
const LAB_CONFIG = {
    Na: { label: "Sodium (Na)", min: 135, max: 145, unit: "mEq/L" },
    K: { label: "Potassium (K)", min: 3.5, max: 5.0, unit: "mEq/L" },
    Cl: { label: "Chloride (Cl)", min: 96, max: 106, unit: "mEq/L" },
    HCO3: { label: "Bicarb (HCO3)", min: 22, max: 29, unit: "mEq/L" },
    Mg: { label: "Magnesium (Mg)", min: 1.7, max: 2.2, unit: "mg/dL" },
    Ca: { label: "Calcium (Ca)", min: 8.5, max: 10.5, unit: "mg/dL" },
    PO4: { label: "Phosphate (PO4)", min: 2.5, max: 4.5, unit: "mg/dL" }
};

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
const calculateScores = (drugs, labs, onset, currentScores) => {
    const groups = {};
    drugs.forEach(d => { const k = d.name.trim().toLowerCase(); (groups[k] = groups[k] || []).push(d); });
    const out = { ...currentScores };
    Object.entries(groups).forEach(([k, periods]) => {
        out[k] = applyAuto(out[k], naranjoFromLabs(periods, labs, onset, analyzeLabValue));
    });
    return out;
};

// --- UI COMPONENTS ---
// --- MAIN COMPONENT ---
const ElectroAssessment = (props) => {
    const [drugs, setDrugs] = useState([]);
    const [labs, setLabs] = useState([]); 
    const [onset, setOnset] = useState('');
    const [scores, setScores] = useState({});
    const [note, setNote] = useState('');
    const [hasAutoAnalyzed, setHasAutoAnalyzed] = useState(false);

    // Inputs
    const [currentDrug, setCurrentDrug] = useState({ name: '', startDate: '', stopDate: '' });
    
    // Batch Input State
    const [batchDate, setBatchDate] = useState('');
    const [batchValues, setBatchValues] = useState({}); 

    const [isAnalyzed, setIsAnalyzed] = useState(false);
    const [activeTab, setActiveTab] = useState(null);

    useEffect(() => {
        const src = props.initialData?.savedData || props.initialData || {};
        const initDrugs = props.drugList || src.drugs || src.drugList || [];
        const initLabs = props.labList || src.labs || src.labList || [];
        const initOnset = props.onset || src.onset || src.rashOnset || ''; 
        const initScores = props.naranjoScores || src.naranjoScores || src.scoresMap || {};
        const initNote = props.pharmacistNote || src.pharmacistNote || '';

        setDrugs(initDrugs); setLabs(initLabs); setOnset(initOnset); setScores(initScores); setNote(initNote); 

        if (!hasAutoAnalyzed && props.isSavedCase && initDrugs.length > 0) {
            const newScores = calculateScores(initDrugs, initLabs, initOnset, initScores);
            setScores(newScores); props.setNaranjoScores?.(newScores);
            setIsAnalyzed(true);
            setHasAutoAnalyzed(true);
            if (!activeTab && initDrugs.length > 0) setActiveTab(initDrugs[0].name.trim().toLowerCase());
        }
    }, [props.initialData, props.drugList, props.labList, props.onset, props.naranjoScores, props.pharmacistNote]);

    const syncToParent = (newDrugs, newLabs, newOnset, newScores) => {
        if(newDrugs!==undefined) { setDrugs(newDrugs); if(props.setDrugList) props.setDrugList(newDrugs); }
        if(newLabs!==undefined) { setLabs(newLabs); if(props.setLabList) props.setLabList(newLabs); }
        if(newOnset!==undefined) { setOnset(newOnset); if(props.setOnset) props.setOnset(newOnset); }
        if(newScores!==undefined) { setScores(newScores); if(props.setNaranjoScores) props.setNaranjoScores(newScores); }

        if (props.onAnalysisComplete) {
            const d = newDrugs || drugs; const s = newScores || scores; const l = newLabs || labs;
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
                rawData: { drugs: d, labs: l, onset: newOnset || onset, naranjoScores: s, pharmacistNote: note }
            });
        }
    };

    const performAnalysis = () => {
        const newScores = calculateScores(drugs, labs, onset, scores);
        syncToParent(undefined, undefined, undefined, newScores);
        setIsAnalyzed(true);
        if(drugs.length > 0) setActiveTab(drugs[0].name.trim().toLowerCase());
    };

    const addDrug = () => { if(!currentDrug.name || !currentDrug.startDate) return; const n=[...drugs, {...currentDrug, id:Date.now()}]; syncToParent(n,undefined,undefined,undefined); setCurrentDrug({name:'',startDate:'',stopDate:''}); setIsAnalyzed(false); };
    const removeDrug = (id) => { const n=drugs.filter(d=>d.id!==id); syncToParent(n,undefined,undefined,undefined); setIsAnalyzed(false); };
    
    // ADD BATCH LABS
    const addBatchLabs = () => {
        if (!batchDate) return alert("Please enter collection date.");
        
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
        syncToParent(undefined, combinedLabs, undefined, undefined);
        
        setBatchValues({});
        setIsAnalyzed(false);
    };

    const removeLab = (id) => { const n=labs.filter(l=>l.id!==id); syncToParent(undefined,n,undefined,undefined); setIsAnalyzed(false); };

    const changeScore = (k,q,v) => { const n={...scores, [k]: setManual(scores[k], q, v)}; syncToParent(undefined,undefined,undefined,n); };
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
                    <span>🧪 Electrolyte & Drug Data</span>
                    {onset && <span className="text-indigo-600 bg-indigo-50 px-2 rounded border border-indigo-100 print:text-black print:border-black print:bg-transparent">Imbalance Onset: {formatDate(onset)}</span>}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Drug Input */}
                    <div className="space-y-4">
                        <div className="flex items-center gap-2">
                            <label className="text-xs font-bold text-indigo-600 uppercase w-28 print:text-black">ONSET DATE:</label>
                            <input type="date" value={onset} onChange={e=>{syncToParent(undefined,undefined,e.target.value,undefined); setIsAnalyzed(false);}} className="border rounded px-2 py-1 text-sm font-bold print:border-black"/>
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

                    {/* Practical Lab Input Panel (No Clinical Trend) */}
                    <div className="bg-blue-50/30 p-4 rounded border border-blue-100 print:bg-transparent print:border-black">
                        <div className="text-xs font-bold text-[#2a9d8f] mb-2 print:text-black uppercase flex justify-between items-center">
                            <span>Electrolyte Panel Entry</span>
                        </div>
                        
                        {/* Batch Entry Form */}
                        <div className="print:hidden mb-4 border-b border-blue-200 pb-4">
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
                                                <span className="text-[10px] text-[#736b64] w-8">{conf.unit.split('/')[0]}</span>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>

                            <button onClick={addBatchLabs} className="w-full bg-[#2a9d8f] text-white px-4 py-2 rounded text-sm font-bold hover:bg-[#1a6b62] shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
                                Record Lab Results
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
                <textarea className="w-full h-32 border rounded p-3 text-sm focus:outline-blue-500 print:border-black print:h-auto" placeholder="Enter clinical assessment notes..." value={note} onChange={handleNoteChange}></textarea>
            </div>

            {/* RESULTS & TIMELINE */}
            {isAnalyzed && timelineData && (
                <div className="animate-fade-in space-y-8">
                    <div className="bg-white rounded-[10px] border border-[#ebe8e2] shadow-[0_1px_4px_rgba(0,0,0,0.05)] p-6 overflow-hidden break-inside-avoid page-break-inside-avoid print:border-black print:shadow-none relative flex flex-col">
                        <div className="text-xs font-bold text-[#736b64] uppercase mb-4 tracking-wider flex items-center gap-2 print:text-black"><span className="w-2 h-4 bg-indigo-500 rounded-sm print:bg-black"></span> Timeline Visualization</div>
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
                                        <div className="absolute top-[-30px] bottom-0 w-0.5 bg-indigo-500 border-l border-dashed border-indigo-500 print:border-black -translate-x-1/2" style={{left:`${timelineData.getPos(onset)}%`}}>
                                            <div className="absolute -top-6 -left-0 -translate-x-1/2 bg-indigo-600 text-white text-[9px] px-2 py-0.5 rounded shadow-[0_1px_4px_rgba(0,0,0,0.05)] font-bold whitespace-nowrap print:bg-transparent print:text-black print:border print:border-black" style={{WebkitPrintColorAdjust:'exact'}}>Onset {formatDate(onset)}</div>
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

                            {/* (2) LAB VALUES SECTION (Stacking Logic without Dots) */}
                            <div className="relative z-10">
                                <div className="flex h-6 items-end pb-1">
                                    <div className="w-[150px] shrink-0 pr-4 text-right text-[10px] text-[#736b64] print:text-black font-bold">LAB VALUES</div>
                                    <div className="flex-1"></div>
                                </div>
                                <div className="flex items-center mt-12 h-16">
                                    <div className="w-[150px] shrink-0"></div> 
                                    <div className="flex-1 relative h-full">
                                        {Object.entries(groupedLabs).map(([date, dateLabs]) => {
                                            let pos = timelineData.getPos(date);
                                            if (pos < 0 || pos > 100) return null;
                                            
                                            return (
                                                <div key={date} className="absolute top-0 -translate-x-1/2 flex flex-col items-center group cursor-pointer print:z-50" style={{left:`${pos}%`}}>
                                                    {/* Values Stack */}
                                                    <div className="absolute bottom-2 flex flex-col-reverse gap-1 items-center">
                                                        {dateLabs.map((l, i) => {
                                                             const analysis = analyzeLabValue(l.type, l.value);
                                                             return (
                                                                <div key={i} className={`text-[9px] font-bold px-1 border rounded shadow-[0_1px_4px_rgba(0,0,0,0.05)] whitespace-nowrap print:border-black print:shadow-none opacity-90 hover:opacity-100 hover:scale-110 transition-transform ${analysis.bg} ${analysis.color} ${analysis.border}`}>
                                                                    {l.type}: {l.value}
                                                                </div>
                                                             )
                                                        })}
                                                    </div>
                                                    
                                                    {/* ✅ Single Neutral Anchor (No Colored Dots) */}
                                                    <div className="w-2 h-2 rounded-full bg-[#d6d0c8] ring-2 ring-white print:bg-black"></div>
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
                            return <button key={d.id} onClick={()=>setActiveTab(k)} className={`px-4 py-2 rounded-t-lg border-t border-x border-b-0 text-sm font-bold ${activeTab===k?'bg-white text-indigo-600 -mb-px z-10':'bg-[#faf9f7] text-[#736b64]'}`}>{d.name} ({total})</button>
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

export default ElectroAssessment;