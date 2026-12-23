import React from 'react';

const tone = (n) => n > 0
  ? { color: '#1a6b62', background: '#e6f4f1', borderColor: '#b2ddd7' }
  : n < 0
    ? { color: '#8c3322', background: '#fdf0ee', borderColor: '#f5b8b8' }
    : { color: '#6b6360', background: '#f4f2ee', borderColor: '#ebe8e2' };
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);

/** แถวคำถามแบบ Naranjo / Weissman: scores = [Yes, No, Unknown] */
export const QuestionRow = ({ q, value, onChange, isManual }) => {
  const n = parseInt(value, 10) || 0;
  const [yes, no] = q.scores;
  return (
    <tr className={`border-b border-[#f4f2ee] last:border-0 print:border-[#d6d0c8] ${q.required ? 'bg-[#fef9f5] print:bg-transparent' : ''}`}>
      <td className="py-3 pl-4 align-middle text-left print:py-1">
        <div className="font-medium text-[#2d2926] text-sm leading-snug print:text-[11px] print:leading-tight">{q.text}</div>
        <div className="flex gap-2 mt-1">
          {q.auto && !isManual && <span className="text-[11px] font-semibold text-[#1a6b62] bg-[#e6f4f1] border border-[#b2ddd7] px-1.5 rounded print:hidden">คำนวณให้</span>}
          {isManual && <span className="text-[11px] font-semibold text-[#4a3ab8] bg-[#f0eeff] border border-[#cec8f6] px-1.5 rounded print:hidden">แก้เอง</span>}
          {q.required && !isManual && <span className="text-[11px] font-semibold text-[#c4620a] bg-[#fff0e4] border border-[#f5cfa8] px-1.5 rounded print:hidden">ต้องประเมินเอง</span>}
        </div>
      </td>
      <td className="py-3 px-3 align-middle w-[38%] print:hidden">
        <select
          aria-label={q.text}
          className="w-full text-sm text-[#2d2926] bg-white border border-[#d6d0c8] rounded-[6px] px-2 py-1.5 cursor-pointer"
          value={n} onChange={onChange}
        >
          <option value={0}>{no === 0 ? 'No / Unknown: 0' : 'Unknown: 0'}</option>
          <option value={yes}>Yes: {signed(yes)}</option>
          {no !== 0 && <option value={no}>No: {signed(no)}</option>}
        </select>
      </td>
      <td className="py-3 pr-4 w-[10%] align-middle text-center print:hidden">
        <span className="inline-flex items-center justify-center min-w-[32px] px-1.5 py-1 rounded-[5px] text-xs font-bold border" style={tone(n)}>{signed(n)}</span>
      </td>
      <td className="hidden print:table-cell py-1 pr-4 text-right text-[10px] text-[#2d2926]">{signed(n)}</td>
    </tr>
  );
};

/** การ์ดคะแนนของยา 1 ตัว: level = { text, color, border } */
export const ScoreCard = ({ questions, group, scoreMap, total, level, hint, onScoreChange }) => (
  <div className={`print-section border-2 ${level.border} rounded-[10px] overflow-hidden bg-white mb-4 break-inside-avoid print:mb-3`}>
    <div className={`${level.color} text-white px-4 py-2 flex justify-between items-center print:text-black print:border-b-2 print:border-black print:py-1`} style={{ WebkitPrintColorAdjust: 'exact' }}>
      <div>
        <h3 className="text-base font-bold print:text-sm" style={{ color: 'inherit' }}>{group.name}</h3>
        <div className="text-xs mt-1">Start: {group.periods[0]?.startDate || '-'}</div>
      </div>
      <div className="text-right">
        <div className="text-2xl font-bold print:text-xl">{total}</div>
        <div className="text-sm font-bold bg-black/20 px-2 py-1 rounded inline-block mt-1 print:bg-transparent print:border print:border-black">{level.text}</div>
      </div>
    </div>
    {hint && <div className="px-4 py-2 text-sm bg-[#fef6e4] text-[#7a5500] border-b border-[#f0d98a]">{hint}</div>}
    <div className="bg-white p-1 print:p-0">
      <table className="w-full table-fixed border-collapse"><tbody>
        {questions.map((q) => (
          <QuestionRow key={q.id} q={q} value={(scoreMap || {})[q.id]} isManual={!!scoreMap?._manual?.[q.id]}
            onChange={(e) => onScoreChange(group.key, q.id, e.target.value)} />
        ))}
      </tbody></table>
    </div>
  </div>
);
