import { useEffect, useRef } from 'react';
import {
  COMPARISON_ROWS,
  EnsoMode,
  clamp,
  getSeaSurfaceOffsetPx,
  getSubsurfaceTemperature,
  getSurfaceTemperature,
  getThermoclineDepth,
  temperatureToRgb,
} from '../model/ensoModel';
import { ColorLegend } from './ColorLegend';

interface MiniCrossSectionProps {
  mode: EnsoMode;
  isActive: boolean;
  onSelect: (mode: EnsoMode) => void;
}

function MiniCrossSection({ mode, isActive, onSelect }: MiniCrossSectionProps) {
  const alpha = mode === 'normal' ? 0 : 1;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;

    for (let px = 0; px < w; px++) {
      const xNorm = px / (w - 1);
      const surfOffset = getSeaSurfaceOffsetPx(xNorm, alpha) * 0.45;
      const surfY = 8 - surfOffset;

      for (let py = 0; py < h; py++) {
        const idx = (py * w + px) * 4;
        if (py < surfY) {
          data[idx + 3] = 0;
          continue;
        }
        const zNorm = clamp((py - surfY) / (h - surfY), 0, 1);
        const temp = getSubsurfaceTemperature(xNorm, zNorm, alpha);
        const [r, g, b] = temperatureToRgb(temp);
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }, [alpha]);

  // Compute thermocline polyline in 0..320 x 0..108 SVG coordinates
  const tcPoints = Array.from({ length: 25 })
    .map((_, idx) => {
      const xNorm = idx / 24;
      const x = 28 + xNorm * 264;
      const surfY = 38 - getSeaSurfaceOffsetPx(xNorm, alpha) * 0.45;
      const z = getThermoclineDepth(xNorm, alpha);
      const y = surfY + z * (108 - surfY);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const westSst = getSurfaceTemperature(0.08, alpha).toFixed(1);
  const eastSst = getSurfaceTemperature(0.92, alpha).toFixed(1);

  return (
    <button
      type="button"
      onClick={() => onSelect(mode)}
      className={`text-left w-full rounded-lg border p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
        isActive
          ? 'border-sky-600 bg-sky-50/40'
          : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            {mode === 'normal' ? '평상시 (Normal)' : '엘니뇨 (El Niño)'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {mode === 'normal'
              ? '강한 무역풍 · 동태평양 용승 활발 · 가파른 수온약층'
              : '무역풍 약화 · 따뜻한 해수 동진 · 완만한 수온약층'}
          </p>
        </div>
        <span className="text-xs font-medium text-sky-700 whitespace-nowrap shrink-0">
          {isActive ? '현재 선택됨' : '위 모형에 적용 →'}
        </span>
      </div>

      <div className="relative w-full aspect-[320/116] rounded border border-slate-200 bg-sky-50/70 overflow-hidden">
        <canvas
          ref={canvasRef}
          width={240}
          height={78}
          style={{
            position: 'absolute',
            left: `${(28 / 320) * 100}%`,
            top: `${(30 / 116) * 100}%`,
            width: `${(264 / 320) * 100}%`,
            height: `${(78 / 116) * 100}%`,
          }}
        />

        <svg viewBox="0 0 320 116" className="relative z-10 w-full h-full block">
          {/* Trade wind arrow */}
          {mode === 'normal' ? (
            <g>
              <line
                x1="215"
                y1="19"
                x2="112"
                y2="19"
                stroke="#0F172A"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <polygon points="103,19 115,13.5 115,24.5" fill="#0F172A" />
              <text
                x="160"
                y="11"
                textAnchor="middle"
                className="fill-slate-800 text-[9px] font-semibold"
              >
                무역풍 강함 (동 → 서)
              </text>
            </g>
          ) : (
            <g>
              <line
                x1="184"
                y1="19"
                x2="138"
                y2="19"
                stroke="#475569"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <polygon points="132,19 140,15.5 140,22.5" fill="#475569" />
              <text
                x="160"
                y="11"
                textAnchor="middle"
                className="fill-slate-700 text-[9px] font-semibold"
              >
                무역풍 약화
              </text>
            </g>
          )}

          {/* Thermocline curve */}
          <path
            d={tcPoints}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeOpacity="0.85"
          />
          <path
            d={tcPoints}
            fill="none"
            stroke="#0F172A"
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />

          {/* Upwelling arrow in East Pacific */}
          {mode === 'normal' ? (
            <g>
              <line
                x1="274"
                y1="96"
                x2="274"
                y2="56"
                stroke="#E0F2FE"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <polygon points="274,50 270,58 278,58" fill="#E0F2FE" />
            </g>
          ) : (
            <g opacity="0.45">
              <line
                x1="274"
                y1="96"
                x2="274"
                y2="78"
                stroke="#E0F2FE"
                strokeWidth="1.5"
                strokeDasharray="2 2"
              />
              <polygon points="274,73 271,79 277,79" fill="#E0F2FE" />
            </g>
          )}

          {/* Land left & right */}
          <path d="M 0 28 L 20 28 L 28 38 L 28 108 L 0 108 Z" fill="#475569" />
          <path d="M 320 24 L 300 24 L 292 38 L 292 108 L 320 108 Z" fill="#334155" />
          <rect x="0" y="108" width="320" height="8" fill="#1E293B" />

          {/* Labels */}
          <text
            x="14"
            y="72"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="8.5"
            fontWeight="700"
          >
            서
          </text>
          <text
            x="306"
            y="72"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="8.5"
            fontWeight="700"
          >
            동
          </text>
        </svg>
      </div>

      <div className="mt-2.5 flex items-center justify-between text-xs font-mono tabular-nums text-slate-600">
        <span>서태평양 표층: {westSst}°C</span>
        <span>동태평양 표층: {eastSst}°C</span>
      </div>
    </button>
  );
}

interface SideBySideComparisonProps {
  activeMode: EnsoMode;
  onSelectMode: (mode: EnsoMode) => void;
}

export function SideBySideComparison({
  activeMode,
  onSelectMode,
}: SideBySideComparisonProps) {
  return (
    <section id="comparison" className="scroll-mt-20">
      <div className="mb-5">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
          평상시와 엘니뇨 나란히 비교하기
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          두 상태 모두 동일한 수온 색 범례(12°C 파란색 ~ 30°C 붉은색)를 사용하여 표층 수온과 수온약층 기울기 차이를 직접 비교할 수 있습니다.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
        <MiniCrossSection
          mode="normal"
          isActive={activeMode === 'normal'}
          onSelect={onSelectMode}
        />
        <MiniCrossSection
          mode="elnino"
          isActive={activeMode === 'elnino'}
          onSelect={onSelectMode}
        />
      </div>

      <div className="mb-6">
        <ColorLegend compact />
      </div>

      {/* Structured Curriculum Comparison Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <th className="py-3 px-4 font-semibold w-1/4">비교 요소</th>
              <th className="py-3 px-4 font-semibold w-3/8">평상시</th>
              <th className="py-3 px-4 font-semibold w-3/8">엘니뇨</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {COMPARISON_ROWS.map((row) => (
              <tr key={row.factor} className="hover:bg-slate-50/70">
                <td className="py-3 px-4 font-semibold text-slate-900">
                  {row.factor}
                </td>
                <td className="py-3 px-4 text-slate-700">{row.normal}</td>
                <td className="py-3 px-4 text-slate-700">{row.elnino}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
