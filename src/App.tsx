import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { ColorLegend } from './components/ColorLegend';
import { ConceptCheckQuiz } from './components/ConceptCheckQuiz';
import { PacificCrossSection } from './components/PacificCrossSection';
import { SideBySideComparison } from './components/SideBySideComparison';
import {
  EnsoMode,
  LayerVisibility,
  alphaToWindStrength,
  getConceptSummary,
  windStrengthToAlpha,
} from './model/ensoModel';

const DEFAULT_LAYERS: LayerVisibility = {
  atmosphere: true,
  currents: true,
  thermocline: true,
  sstGraph: true,
};

export default function App() {
  const [targetAlpha, setTargetAlpha] = useState<number>(0); // 0 = 평상시, 1 = 엘니뇨
  const [displayAlpha, setDisplayAlpha] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);

  const displayAlphaRef = useRef(0);

  // Smoothly ease displayAlpha toward targetAlpha for clear visual cause-and-effect
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      displayAlphaRef.current = targetAlpha;
      setDisplayAlpha(targetAlpha);
      return;
    }

    let rafId = 0;
    let last = performance.now();

    const animate = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const current = displayAlphaRef.current;
      const diff = targetAlpha - current;

      if (Math.abs(diff) < 0.002) {
        displayAlphaRef.current = targetAlpha;
        setDisplayAlpha(targetAlpha);
        return;
      }

      const next = current + diff * Math.min(1, dt * 8.5);
      displayAlphaRef.current = next;
      setDisplayAlpha(next);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [targetAlpha]);

  const activeMode: EnsoMode = targetAlpha < 0.5 ? 'normal' : 'elnino';
  const windStrength = alphaToWindStrength(targetAlpha);
  const summary = getConceptSummary(displayAlpha);

  const handleSelectMode = (mode: EnsoMode) => {
    setTargetAlpha(mode === 'normal' ? 0 : 1);
  };

  const handleWindSliderChange = (value: number) => {
    setTargetAlpha(windStrengthToAlpha(value));
  };

  const handleReset = () => {
    setTargetAlpha(0);
    setIsPlaying(true);
    setLayers(DEFAULT_LAYERS);
  };

  const toggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: Brand wordmark — Nav links — 1 Primary Action */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#simulation"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            적도 태평양 엘니뇨 시뮬레이션
          </a>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
            aria-label="주요 섹션 이동"
          >
            <a
              href="#simulation"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              단면 시뮬레이션
            </a>
            <a
              href="#comparison"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              나란히 비교
            </a>
            <a
              href="#quiz"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              핵심 개념 확인
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              평상시로 초기화
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[1320px] px-4 sm:px-6 py-6 sm:py-8 space-y-12">
        {/* Simulation Section */}
        <section id="simulation" className="scroll-mt-20">
          {/* Clean Editorial Title + Unboxed Metadata */}
          <div className="mb-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
              <span>고등학교 지구과학 수업용 개념 모형</span>
              <span aria-hidden="true">·</span>
              <span>실제 관측 자료 없는 원리 탐구 모델</span>
              <span aria-hidden="true">·</span>
              <span>로그인 없이 즉시 사용</span>
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 text-balance">
              평상시와 엘니뇨의 대기·해양 연직 단면 비교
            </h1>
          </div>

          {/* Primary Toolbar: State Selector + Playback + Layer Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 rounded-lg border border-slate-200 bg-white px-4 py-3">
            {/* Primary State Toggle: 평상시 / 엘니뇨 */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                상태 선택
              </span>
              <div
                className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/80"
                role="group"
                aria-label="적도 태평양 상태 선택"
              >
                <button
                  type="button"
                  onClick={() => handleSelectMode('normal')}
                  aria-pressed={targetAlpha < 0.5}
                  className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    targetAlpha < 0.5
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  평상시
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMode('elnino')}
                  aria-pressed={targetAlpha >= 0.5}
                  className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    targetAlpha >= 0.5
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  엘니뇨
                </button>
              </div>
            </div>

            {/* Layer Toggles & Play/Pause */}
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="표시 요소 선택"
              >
                {(
                  [
                    { key: 'sstGraph', label: '표층 수온 그래프' },
                    { key: 'atmosphere', label: '무역풍 · 대기순환' },
                    { key: 'currents', label: '해류 · 용승' },
                    { key: 'thermocline', label: '수온약층 경계선' },
                  ] as const
                ).map(({ key, label }) => {
                  const active = layers[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleLayer(key)}
                      aria-pressed={active}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'border-slate-800 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="h-5 w-px bg-slate-200 hidden sm:block mx-1" />

              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    흐름 일시정지
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    흐름 재생
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Two-Zone Sandbox: Interactive Cross-Section (Left) + Control & Concept Deck (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Stage Zone (8/12 columns on desktop) */}
            <div className="lg:col-span-8 space-y-2.5">
              <PacificCrossSection
                alpha={displayAlpha}
                isPlaying={isPlaying}
                layers={layers}
              />
              <ColorLegend />
            </div>

            {/* Control & Concept Deck (4/12 columns on desktop) */}
            <aside className="lg:col-span-4 space-y-4">
              {/* Trade Wind Slider Control */}
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label
                    htmlFor="wind-strength-slider"
                    className="text-sm font-semibold text-slate-900"
                  >
                    무역풍 세기 조절
                  </label>
                  <span className="text-sm font-mono font-semibold tabular-nums text-sky-700">
                    {windStrength}%
                  </span>
                </div>

                <input
                  id="wind-strength-slider"
                  type="range"
                  min={25}
                  max={100}
                  step={1}
                  value={windStrength}
                  onChange={(e) => handleWindSliderChange(Number(e.target.value))}
                  className="science-slider w-full"
                  aria-label="무역풍 세기 조절 (25% 엘니뇨에서 100% 평상시까지)"
                />

                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <button
                    type="button"
                    onClick={() => handleSelectMode('elnino')}
                    className="hover:text-red-600 font-medium cursor-pointer"
                  >
                    약함 25% (엘니뇨)
                  </button>
                  <span>중간 변화 과정</span>
                  <button
                    type="button"
                    onClick={() => handleSelectMode('normal')}
                    className="hover:text-sky-600 font-medium cursor-pointer"
                  >
                    강함 100% (평상시)
                  </button>
                </div>
              </div>

              {/* Real-Time Conceptual State Summary */}
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
                  <h2 className="text-sm font-bold text-slate-900">
                    관찰 요소 요약
                  </h2>
                  <span
                    className={`text-xs font-bold ${
                      displayAlpha < 0.35
                        ? 'text-sky-700'
                        : displayAlpha > 0.65
                          ? 'text-red-600'
                          : 'text-amber-700'
                    }`}
                  >
                    {summary.stateLabel}
                  </span>
                </div>

                <dl className="space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">무역풍</dt>
                    <dd className="text-right font-semibold text-slate-900">
                      {summary.windLabel}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">서태평양 표층 수온</dt>
                    <dd className="text-right font-mono font-semibold tabular-nums text-slate-900">
                      약 {summary.westSst.toFixed(1)}°C
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">동태평양 표층 수온</dt>
                    <dd className="text-right font-mono font-semibold tabular-nums text-slate-900">
                      약 {summary.eastSst.toFixed(1)}°C
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">동서 표층 수온 차</dt>
                    <dd className="text-right font-mono font-semibold tabular-nums text-slate-900">
                      약 {summary.sstDiff.toFixed(1)}°C
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">동태평양 용승</dt>
                    <dd className="text-right font-semibold text-slate-900">
                      {summary.upwellingLabel}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">수온약층 기울기</dt>
                    <dd className="text-right font-semibold text-slate-900">
                      {summary.slopeLabel}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* 4-Step Causal Explanation */}
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <h2 className="text-sm font-bold text-slate-900 mb-3">
                  원리 흐름 살펴보기
                </h2>
                <ol className="space-y-2.5">
                  {summary.causalSteps.map((item) => (
                    <li key={item.step} className="text-xs leading-relaxed">
                      <div className="font-semibold text-slate-900">
                        {item.step}
                      </div>
                      <p className="text-slate-600 mt-0.5">{item.detail}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </aside>
          </div>
        </section>

        <hr className="border-slate-200" />

        {/* Side-by-Side Comparison Section */}
        <SideBySideComparison
          activeMode={activeMode}
          onSelectMode={handleSelectMode}
        />

        <hr className="border-slate-200" />

        {/* Concept Check Quiz Section */}
        <ConceptCheckQuiz />
      </main>

      <footer className="border-t border-slate-200 bg-white mt-8">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            고등학교 지구과학 엘니뇨 개념 모형 시뮬레이션
          </span>
          <span>
            실제 위성·부이 관측 자료가 아닌 교육용 개념 모형으로 작동합니다.
          </span>
        </div>
      </footer>
    </div>
  );
}
