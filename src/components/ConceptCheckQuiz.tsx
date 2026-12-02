import { useState } from 'react';
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { QUIZ_QUESTIONS } from '../model/ensoModel';

export function ConceptCheckQuiz() {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});

  const handleSelect = (qId: number, optionIdx: number) => {
    setSelectedAnswers((prev) => ({ ...prev, [qId]: optionIdx }));
  };

  const handleReset = () => {
    setSelectedAnswers({});
  };

  const answeredCount = Object.keys(selectedAnswers).length;

  return (
    <section id="quiz" className="scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            수업 핵심 개념 확인
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            위 시뮬레이션에서 관찰한 내용을 바탕으로 세 가지 핵심 질문을 확인해 보세요.
          </p>
        </div>

        {answeredCount > 0 && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            다시 풀기
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {QUIZ_QUESTIONS.map((q) => {
          const chosen = selectedAnswers[q.id];
          const isAnswered = chosen !== undefined;
          const isCorrect = chosen === q.correctIndex;

          return (
            <div
              key={q.id}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5"
            >
              <div>
                <div className="text-xs font-mono tabular-nums text-slate-500 mb-2">
                  문항 0{q.id}
                </div>
                <h3 className="text-sm font-semibold text-slate-900 leading-relaxed mb-4">
                  {q.question}
                </h3>

                <div className="space-y-2">
                  {q.options.map((opt, idx) => {
                    const isThisChosen = chosen === idx;
                    const isThisCorrect = q.correctIndex === idx;

                    let btnStyle =
                      'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
                    if (isAnswered) {
                      if (isThisCorrect) {
                        btnStyle =
                          'border-emerald-600 bg-emerald-50 text-emerald-950 font-medium';
                      } else if (isThisChosen) {
                        btnStyle = 'border-red-500 bg-red-50 text-red-950';
                      } else {
                        btnStyle = 'border-slate-200 bg-slate-50/50 text-slate-400';
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelect(q.id, idx)}
                        className={`w-full text-left px-3 py-2.5 rounded-md border text-xs leading-relaxed transition-colors cursor-pointer ${btnStyle}`}
                      >
                        <span className="font-mono tabular-nums mr-1.5 text-slate-500">
                          {idx + 1}.
                        </span>
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isAnswered && (
                <div
                  className={`mt-4 pt-3 border-t text-xs leading-relaxed ${
                    isCorrect
                      ? 'border-emerald-100 text-emerald-900'
                      : 'border-red-100 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold mb-1">
                    {isCorrect ? (
                      <>
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-emerald-700">정답입니다</span>
                      </>
                    ) : (
                      <>
                        <XCircle
                          className="w-4 h-4 text-red-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-red-700">오답입니다</span>
                      </>
                    )}
                  </div>
                  <p className="text-slate-600">{q.explanation}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
