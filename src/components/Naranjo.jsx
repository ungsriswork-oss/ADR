import React from 'react';
import { ScoreCard } from './ScoreTable';
import { interpretNaranjo } from '../lib/scoring';
import { QUESTIONS } from './naranjoQuestions';

const LEVEL = {
  Definite: { color: 'bg-rose-900', border: 'border-rose-900' },
  Probable: { color: 'bg-orange-700', border: 'border-orange-700' },
  Possible: { color: 'bg-yellow-700', border: 'border-yellow-700' },
  Doubtful: { color: 'bg-[#6b6360]', border: 'border-[#6b6360]' },
};

export const NaranjoCard = ({ scoreMap, total, hint, ...rest }) => {
  const text = interpretNaranjo(total);
  return <ScoreCard questions={QUESTIONS} scoreMap={scoreMap} total={total} hint={hint} level={{ text, ...LEVEL[text] }} {...rest} />;
};
