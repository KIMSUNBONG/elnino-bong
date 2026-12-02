import { TEMP_COLOR_STOPS, TEMP_MAX, TEMP_MIN } from '../model/ensoModel';

interface ColorLegendProps {
  compact?: boolean;
}

export function ColorLegend({ compact = false }: ColorLegendProps) {
  const gradientStops = TEMP_COLOR_STOPS.map((stop) => {
    const pct = ((stop.temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * 100;
    return `rgb(${stop.r}, ${stop.g}, ${stop.b}) ${pct.toFixed(1)}%`;
  }).join(', ');

  const ticks = [12, 16, 20, 24, 28, 30];

  return (
    <div
      className={`w-full rounded-lg border border-slate-200 bg-white ${
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
          <span>수온 색 범례 (개념 수온)</span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="font-normal text-slate-500">
            평상시와 엘니뇨 모두 동일한 기준 적용
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium">
          <span className="flex items-center gap-1.5 text-blue-700">
            <span
              className="inline-block w-2.5 h-2.5 rounded-sm bg-blue-700"
              aria-hidden="true"
            />
            차가운 물
          </span>
          <span className="flex items-center gap-1.5 text-red-600">
            <span
              className="inline-block w-2.5 h-2.5 rounded-sm bg-red-600"
              aria-hidden="true"
            />
            따뜻한 물
          </span>
        </div>
      </div>

      <div
        className="h-3.5 w-full rounded border border-slate-200"
        style={{ background: `linear-gradient(to right, ${gradientStops})` }}
        role="img"
        aria-label="12도에서 30도까지 파란색에서 붉은색으로 변하는 수온 색 범례"
      />

      <div className="relative mt-1.5 flex justify-between text-[11px] font-mono tabular-nums text-slate-600">
        {ticks.map((t) => (
          <span key={t}>{t}°C</span>
        ))}
      </div>
    </div>
  );
}
