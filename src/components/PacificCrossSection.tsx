import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayerVisibility,
  clamp,
  getSeaSurfaceOffsetPx,
  getSubsurfaceTemperature,
  getSurfaceTemperature,
  getThermoclineDepth,
  lerp,
  temperatureToCss,
  temperatureToRgb,
} from '../model/ensoModel';

interface PacificCrossSectionProps {
  alpha: number; // 0 = 평상시, 1 = 엘니뇨
  isPlaying: boolean;
  layers: LayerVisibility;
}

interface ProbeInfo {
  xNorm: number;
  zNorm: number;
  svgX: number;
  svgY: number;
  temp: number;
  depthM: number;
  regionLabel: string;
}

const SVG_W = 960;
const SVG_H = 445;

const OCEAN_LEFT = 92;
const OCEAN_RIGHT = 868;
const OCEAN_W = OCEAN_RIGHT - OCEAN_LEFT; // 776
const OCEAN_SURFACE_BASE = 162;
const OCEAN_BOTTOM = 412;
const OCEAN_H = OCEAN_BOTTOM - OCEAN_SURFACE_BASE; // 250

const SST_CHART_W = 960;
const SST_CHART_H = 104;

export function PacificCrossSection({
  alpha,
  isPlaying,
  layers,
}: PacificCrossSectionProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sstCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [phase, setPhase] = useState(0);
  const [probe, setProbe] = useState<ProbeInfo | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Continuous flow animation loop for wind/current/upwelling/rain particles
  useEffect(() => {
    if (!isPlaying || prefersReducedMotion) return;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      setPhase((prev) => (prev + dt) % 1000);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, prefersReducedMotion]);

  // Render 2D ocean cross-section thermal field onto <canvas>
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width; // 388
    const h = canvas.height; // 136 (includes sea surface headroom)
    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;

    // Headroom at top of canvas so sea surface slope (up to +8px in SVG) isn't clipped
    const headroomPx = 12; // in SVG coords ~12px above OCEAN_SURFACE_BASE
    const totalSvgSpan = OCEAN_H + headroomPx;

    for (let px = 0; px < w; px++) {
      const xNorm = px / (w - 1);
      const surfaceOffsetSvg = getSeaSurfaceOffsetPx(xNorm, alpha);
      const surfaceYSvg = OCEAN_SURFACE_BASE - surfaceOffsetSvg;

      for (let py = 0; py < h; py++) {
        const ySvg = (OCEAN_SURFACE_BASE - headroomPx) + (py / (h - 1)) * totalSvgSpan;
        const idx = (py * w + px) * 4;

        if (ySvg < surfaceYSvg) {
          // Above water surface -> transparent so sky shows through
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
          continue;
        }

        const zNorm = clamp((ySvg - surfaceYSvg) / (OCEAN_BOTTOM - surfaceYSvg), 0, 1);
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

  // Render horizontal SST ribbon inside top SST chart
  useEffect(() => {
    const canvas = sstCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;

    for (let px = 0; px < w; px++) {
      const xNorm = px / (w - 1);
      const sst = getSurfaceTemperature(xNorm, alpha);
      const [r, g, b] = temperatureToRgb(sst);
      for (let py = 0; py < h; py++) {
        const idx = (py * w + px) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }, [alpha]);

  // Precompute SVG paths for sea surface, thermocline, and SST curve
  const {
    seaSurfacePath,
    thermoclinePath,
    thermoclineLabelPos,
    sstLinePath,
    westSst,
    eastSst,
    westTcY,
    eastTcY,
  } = useMemo(() => {
    const steps = 64;
    const surfacePts: string[] = [];
    const tcPts: string[] = [];
    const sstPts: string[] = [];

    for (let i = 0; i <= steps; i++) {
      const xNorm = i / steps;
      const x = OCEAN_LEFT + xNorm * OCEAN_W;
      const surfOffset = getSeaSurfaceOffsetPx(xNorm, alpha);
      const surfY = OCEAN_SURFACE_BASE - surfOffset;
      surfacePts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${surfY.toFixed(1)}`);

      const tcNorm = getThermoclineDepth(xNorm, alpha);
      const tcY = surfY + tcNorm * (OCEAN_BOTTOM - surfY);
      tcPts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${tcY.toFixed(1)}`);

      // SST chart y range: 16°C -> 74px, 31°C -> 18px
      const sst = getSurfaceTemperature(xNorm, alpha);
      const sstY = 74 - ((sst - 16) / (31 - 16)) * 56;
      sstPts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${sstY.toFixed(1)}`);
    }

    const midXNorm = 0.5;
    const midSurfY = OCEAN_SURFACE_BASE - getSeaSurfaceOffsetPx(midXNorm, alpha);
    const midTcY =
      midSurfY + getThermoclineDepth(midXNorm, alpha) * (OCEAN_BOTTOM - midSurfY);

    const wSurfY = OCEAN_SURFACE_BASE - getSeaSurfaceOffsetPx(0.06, alpha);
    const eSurfY = OCEAN_SURFACE_BASE - getSeaSurfaceOffsetPx(0.94, alpha);

    return {
      seaSurfacePath: surfacePts.join(' '),
      thermoclinePath: tcPts.join(' '),
      thermoclineLabelPos: {
        x: OCEAN_LEFT + midXNorm * OCEAN_W,
        y: midTcY,
      },
      sstLinePath: sstPts.join(' '),
      westSst: getSurfaceTemperature(0.06, alpha),
      eastSst: getSurfaceTemperature(0.94, alpha),
      westTcY: wSurfY + getThermoclineDepth(0.06, alpha) * (OCEAN_BOTTOM - wSurfY),
      eastTcY: eSurfY + getThermoclineDepth(0.94, alpha) * (OCEAN_BOTTOM - eSurfY),
    };
  }, [alpha]);

  // Trade wind parameters
  const windStrengthRatio = 1 - alpha * 0.72; // 1.0 in Normal, 0.28 in El Niño
  const windSpeed = lerp(110, 28, alpha);
  const windCount = alpha < 0.45 ? 4 : alpha < 0.75 ? 3 : 2;
  const windArrowLen = lerp(128, 56, alpha);
  const windStrokeW = lerp(5.5, 2.4, alpha);

  // Convective cloud / rainfall center shifts from West (0.14) to Central-East (0.62)
  const cloudCenterNorm = lerp(0.15, 0.62, alpha);
  const cloudCenterX = OCEAN_LEFT + cloudCenterNorm * OCEAN_W;

  // Upwelling strength (1 -> 0.15)
  const upwellingOpacity = lerp(1, 0.22, alpha);
  const upwellingSpeed = lerp(42, 10, alpha);

  // Surface current speed & direction
  const westFlowSpeed = lerp(85, 18, alpha);
  const eastWarmSpread = clamp((alpha - 0.3) / 0.7, 0, 1);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * SVG_H;

    if (svgX < OCEAN_LEFT || svgX > OCEAN_RIGHT || svgY > OCEAN_BOTTOM) {
      setProbe(null);
      return;
    }

    const xNorm = clamp((svgX - OCEAN_LEFT) / OCEAN_W, 0, 1);
    const surfY = OCEAN_SURFACE_BASE - getSeaSurfaceOffsetPx(xNorm, alpha);
    if (svgY < surfY) {
      setProbe(null);
      return;
    }

    const zNorm = clamp((svgY - surfY) / (OCEAN_BOTTOM - surfY), 0, 1);
    const temp = getSubsurfaceTemperature(xNorm, zNorm, alpha);
    const depthM = Math.round(zNorm * 300);

    let regionLabel = '중앙 태평양';
    if (xNorm < 0.33) regionLabel = '서태평양';
    else if (xNorm > 0.67) regionLabel = '동태평양';

    setProbe({
      xNorm,
      zNorm,
      svgX,
      svgY,
      temp,
      depthM,
      regionLabel,
    });
  };

  return (
    <div className="w-full select-none">
      {/* Synchronized Surface Temperature (SST) Profile Strip */}
      {layers.sstGraph && (
        <div className="mb-2.5 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-800">
                표층 수온 분포 (SST)
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-slate-500">
                아래 단면도의 서태평양–동태평양 위치와 수직으로 일치합니다
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              <span className="text-slate-700">
                서태평양{' '}
                <strong
                  className="font-semibold"
                  style={{ color: westSst > 25 ? '#DC2626' : '#0284C7' }}
                >
                  {westSst.toFixed(1)}°C
                </strong>
              </span>
              <span className="text-slate-300" aria-hidden="true">
                |
              </span>
              <span className="text-slate-700">
                동태평양{' '}
                <strong
                  className="font-semibold"
                  style={{ color: eastSst > 24.5 ? '#DC2626' : '#1D4ED8' }}
                >
                  {eastSst.toFixed(1)}°C
                </strong>
              </span>
            </div>
          </div>

          <div className="relative w-full">
            {/* Synchronized SST Color Ribbon aligned with ocean bounds */}
            <svg
              viewBox={`0 0 ${SST_CHART_W} ${SST_CHART_H}`}
              className="w-full h-auto block overflow-visible"
              aria-label="서태평양에서 동태평양까지의 표층 수온 분포 그래프"
            >
              {/* Grid lines */}
              {[20, 25, 30].map((tempTick) => {
                const ty = 74 - ((tempTick - 16) / (31 - 16)) * 56;
                return (
                  <g key={tempTick}>
                    <line
                      x1={OCEAN_LEFT}
                      y1={ty}
                      x2={OCEAN_RIGHT}
                      y2={ty}
                      stroke="#E2E8F0"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x={OCEAN_LEFT - 8}
                      y={ty + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono tabular-nums"
                    >
                      {tempTick}°C
                    </text>
                  </g>
                );
              })}

              {/* SST Color Strip at bottom of SST chart */}
              <foreignObject
                x={OCEAN_LEFT}
                y={82}
                width={OCEAN_W}
                height={14}
              >
                <canvas
                  ref={sstCanvasRef}
                  width={300}
                  height={8}
                  className="w-full h-full rounded-sm border border-slate-200 block"
                />
              </foreignObject>

              {/* SST Line Curve */}
              <path
                d={sstLinePath}
                fill="none"
                stroke="#0F172A"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* West & East SST Dots */}
              <circle
                cx={OCEAN_LEFT + 0.06 * OCEAN_W}
                cy={74 - ((westSst - 16) / 15) * 56}
                r="4.5"
                fill={temperatureToCss(westSst)}
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <circle
                cx={OCEAN_LEFT + 0.94 * OCEAN_W}
                cy={74 - ((eastSst - 16) / 15) * 56}
                r="4.5"
                fill={temperatureToCss(eastSst)}
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />

              {/* Side region labels aligned */}
              <text
                x={OCEAN_LEFT / 2}
                y={93}
                textAnchor="middle"
                className="fill-slate-600 text-[11px] font-semibold"
              >
                서태평양
              </text>
              <text
                x={OCEAN_RIGHT + (SST_CHART_W - OCEAN_RIGHT) / 2}
                y={93}
                textAnchor="middle"
                className="fill-slate-600 text-[11px] font-semibold"
              >
                동태평양
              </text>
            </svg>
          </div>
        </div>
      )}

      {/* Main Cross-Section Stage */}
      <div className="relative rounded-lg border border-slate-200 bg-white overflow-hidden">
        {/* Ocean Thermal Field Canvas positioned behind the SVG layer */}
        <div className="relative w-full aspect-[960/445]">
          <canvas
            ref={canvasRef}
            width={388}
            height={138}
            style={{
              position: 'absolute',
              left: `${(OCEAN_LEFT / SVG_W) * 100}%`,
              top: `${((OCEAN_SURFACE_BASE - 12) / SVG_H) * 100}%`,
              width: `${(OCEAN_W / SVG_W) * 100}%`,
              height: `${((OCEAN_H + 12) / SVG_H) * 100}%`,
              pointerEvents: 'none',
            }}
          />

          {/* Interactive Vector Diagram Overlay */}
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="relative z-10 w-full h-full block cursor-crosshair"
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setProbe(null)}
            role="img"
            aria-label="적도 태평양 서태평양-동태평양 대기 및 해양 연직 단면도"
          >
            <defs>
              <linearGradient id="skyGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#EFF6FF" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#F8FAFC" stopOpacity="0.82" />
              </linearGradient>
              <linearGradient id="landWestGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#64748B" />
                <stop offset="100%" stopColor="#475569" />
              </linearGradient>
              <linearGradient id="landEastGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#475569" />
                <stop offset="100%" stopColor="#334155" />
              </linearGradient>
              <clipPath id="atmosphereClip">
                <rect x={OCEAN_LEFT} y={0} width={OCEAN_W} height={OCEAN_SURFACE_BASE + 12} />
              </clipPath>
              <clipPath id="oceanClip">
                <rect
                  x={OCEAN_LEFT}
                  y={OCEAN_SURFACE_BASE - 14}
                  width={OCEAN_W}
                  height={OCEAN_H + 14}
                />
              </clipPath>
            </defs>

            {/* Sky Backdrop (only above ocean surface so canvas underneath shows cleanly) */}
            <rect
              x={0}
              y={0}
              width={SVG_W}
              height={OCEAN_SURFACE_BASE - 12}
              fill="url(#skyGradient)"
            />
            {/* Fill subtle sky gaps around sloped sea surface edges */}
            <path
              d={`M ${OCEAN_LEFT} ${OCEAN_SURFACE_BASE - 14} L ${OCEAN_RIGHT} ${OCEAN_SURFACE_BASE - 14} L ${OCEAN_RIGHT} ${OCEAN_SURFACE_BASE + 12} L ${OCEAN_LEFT} ${OCEAN_SURFACE_BASE + 12} Z`}
              fill="#F8FAFC"
              opacity="0.0"
            />

            {/* Header Labels inside Diagram: 서태평양 (Left) & 동태평양 (Right) */}
            <g>
              <text
                x={OCEAN_LEFT + 14}
                y={26}
                className="fill-slate-900 text-[15px] font-bold"
              >
                서태평양 (서쪽)
              </text>
              <text
                x={OCEAN_LEFT + 14}
                y={43}
                className="fill-slate-500 text-[11px]"
              >
                인도네시아 · 호주 북부 부근
              </text>

              <text
                x={OCEAN_RIGHT - 14}
                y={26}
                textAnchor="end"
                className="fill-slate-900 text-[15px] font-bold"
              >
                동태평양 (동쪽)
              </text>
              <text
                x={OCEAN_RIGHT - 14}
                y={43}
                textAnchor="end"
                className="fill-slate-500 text-[11px]"
              >
                남아메리카 페루 연안
              </text>
            </g>

            {/* Atmosphere: Convective Cloud, Rain & Walker Circulation */}
            {layers.atmosphere && (
              <g clipPath="url(#atmosphereClip)">
                {/* Rising Air & Rain Cloud over Warmest Water */}
                <g transform={`translate(${cloudCenterX}, 68)`}>
                  {/* Rising warm moist air arrows */}
                  {[-24, 0, 24].map((dx, i) => {
                    const riseOffset = ((phase * 28 + i * 16) % 44);
                    return (
                      <g
                        key={dx}
                        transform={`translate(${dx}, ${58 - riseOffset * 0.45})`}
                        opacity={0.75}
                      >
                        <line
                          x1="0"
                          y1="14"
                          x2="0"
                          y2="-4"
                          stroke="#EA580C"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                        <polygon points="-4,-2 4,-2 0,-9" fill="#EA580C" />
                      </g>
                    );
                  })}

                  {/* Rain streaks */}
                  {[-34, -18, -2, 14, 30].map((rx, idx) => {
                    const dropY = ((phase * 65 + idx * 14) % 36);
                    return (
                      <line
                        key={rx}
                        x1={rx}
                        y1={14 + dropY * 0.4}
                        x2={rx - 3}
                        y2={23 + dropY * 0.4}
                        stroke="#0284C7"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        opacity="0.65"
                      />
                    );
                  })}

                  {/* Cumulus Cloud Silhouette */}
                  <g transform="translate(-52, -16)">
                    <path
                      d="M 18 28 C 8 28 4 21 8 14 C 10 9 16 8 21 10 C 26 2 39 1 46 8 C 52 3 64 5 67 13 C 75 11 84 16 84 23 C 84 27 79 28 73 28 Z"
                      fill="#94A3B8"
                      opacity="0.35"
                      transform="translate(2, 3)"
                    />
                    <path
                      d="M 18 28 C 8 28 4 21 8 14 C 10 9 16 8 21 10 C 26 2 39 1 46 8 C 52 3 64 5 67 13 C 75 11 84 16 84 23 C 84 27 79 28 73 28 Z"
                      fill="#E2E8F0"
                      stroke="#94A3B8"
                      strokeWidth="1.2"
                    />
                  </g>

                  <text
                    x="0"
                    y="-22"
                    textAnchor="middle"
                    className="fill-slate-700 text-[11px] font-semibold"
                  >
                    {alpha < 0.45
                      ? '상승 기류 · 구름 발달 (강수)'
                      : '상승 기류 이동 · 중·동태평양 강수 증가'}
                  </text>
                </g>

                {/* Descending Air Indicator over Cooler Region */}
                <g
                  transform={`translate(${
                    alpha < 0.45 ? OCEAN_RIGHT - 105 : OCEAN_LEFT + 110
                  }, 76)`}
                  opacity={0.75}
                >
                  <line
                    x1="0"
                    y1="-14"
                    x2="0"
                    y2="14"
                    stroke="#0284C7"
                    strokeWidth="2"
                    strokeDasharray="3 3"
                  />
                  <polygon points="-4,12 4,12 0,19" fill="#0284C7" />
                  <text
                    x="0"
                    y="-20"
                    textAnchor="middle"
                    className="fill-slate-600 text-[11px] font-medium"
                  >
                    하강 기류 · 건조
                  </text>
                </g>

                {/* Trade Wind Arrows (동 -> 서) */}
                <g>
                  {Array.from({ length: windCount }).map((_, idx) => {
                    const laneSpread = idx / Math.max(1, windCount - 1);
                    const baseX = OCEAN_RIGHT - 70 - laneSpread * (OCEAN_W - 220);
                    const travelSpan = OCEAN_W - 140;
                    const shiftedOffset = (phase * windSpeed + idx * 145) % travelSpan;
                    let arrowStartX = baseX - shiftedOffset;
                    if (arrowStartX < OCEAN_LEFT + windArrowLen + 20) {
                      arrowStartX += travelSpan;
                    }
                    const y = idx % 2 === 0 ? 124 : 138;
                    const arrowEndX = arrowStartX - windArrowLen;
                    const headSize = lerp(11, 6.5, alpha);

                    return (
                      <g key={idx} opacity={lerp(0.95, 0.72, alpha)}>
                        <line
                          x1={arrowStartX}
                          y1={y}
                          x2={arrowEndX + headSize * 0.6}
                          y2={y}
                          stroke="#0F172A"
                          strokeWidth={windStrokeW}
                          strokeLinecap="round"
                        />
                        <polygon
                          points={`${arrowEndX},${y} ${arrowEndX + headSize},${y - headSize * 0.55} ${arrowEndX + headSize},${y + headSize * 0.55}`}
                          fill="#0F172A"
                        />
                      </g>
                    );
                  })}

                  {/* Trade Wind Label Badge on Sky */}
                  <g transform={`translate(${OCEAN_LEFT + OCEAN_W / 2}, 103)`}>
                    <rect
                      x="-96"
                      y="-13"
                      width="192"
                      height="22"
                      rx="4"
                      fill="#FFFFFF"
                      fillOpacity="0.9"
                      stroke="#CBD5E1"
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="2"
                      textAnchor="middle"
                      className="fill-slate-900 text-[12px] font-semibold"
                    >
                      {alpha < 0.35
                        ? '무역풍 강함 (동 → 서)'
                        : alpha > 0.7
                          ? '무역풍 약화 (동 → 서)'
                          : `무역풍 세기 ${Math.round(windStrengthRatio * 100)}%`}
                    </text>
                  </g>
                </g>
              </g>
            )}

            {/* Sea Surface Boundary Line */}
            <path
              d={seaSurfacePath}
              fill="none"
              stroke="#0F172A"
              strokeWidth="2"
              strokeOpacity="0.65"
            />

            {/* Ocean Currents & Coastal Upwelling Arrows */}
            {layers.currents && (
              <g clipPath="url(#oceanClip)">
                {/* Westward Surface Current Arrows */}
                {[0.25, 0.55, 0.8].map((pos, idx) => {
                  const span = OCEAN_W - 140;
                  const move = (phase * westFlowSpeed + idx * 170) % span;
                  let xStart = OCEAN_RIGHT - 65 - move;
                  if (xStart < OCEAN_LEFT + 70) xStart += span;
                  const xNorm = clamp((xStart - OCEAN_LEFT) / OCEAN_W, 0, 1);
                  const ySurf = OCEAN_SURFACE_BASE - getSeaSurfaceOffsetPx(xNorm, alpha) + 18;
                  const len = lerp(64, 24, alpha);

                  if (alpha > 0.72 && idx > 0) return null;

                  return (
                    <g key={`w-${pos}`} opacity={lerp(0.9, 0.45, alpha)}>
                      <line
                        x1={xStart}
                        y1={ySurf}
                        x2={xStart - len}
                        y2={ySurf}
                        stroke="#FFFFFF"
                        strokeWidth={lerp(3.2, 1.8, alpha)}
                        strokeLinecap="round"
                      />
                      <polygon
                        points={`${xStart - len - 6},${ySurf} ${xStart - len + 2},${ySurf - 4.5} ${xStart - len + 2},${ySurf + 4.5}`}
                        fill="#FFFFFF"
                      />
                    </g>
                  );
                })}

                {/* Eastward Warm Water Spread during El Niño */}
                {eastWarmSpread > 0.05 &&
                  [0.25, 0.52].map((pos, idx) => {
                    const span = OCEAN_W - 170;
                    const move = (phase * 48 + idx * 180) % span;
                    const xStart = OCEAN_LEFT + 75 + move;
                    const xNorm = clamp((xStart - OCEAN_LEFT) / OCEAN_W, 0, 1);
                    const ySurf =
                      OCEAN_SURFACE_BASE - getSeaSurfaceOffsetPx(xNorm, alpha) + 22;
                    const len = 54 * eastWarmSpread;

                    return (
                      <g key={`e-${pos}`} opacity={eastWarmSpread * 0.92}>
                        <line
                          x1={xStart}
                          y1={ySurf}
                          x2={xStart + len}
                          y2={ySurf}
                          stroke="#FEF08A"
                          strokeWidth="3"
                          strokeLinecap="round"
                        />
                        <polygon
                          points={`${xStart + len + 7},${ySurf} ${xStart + len - 2},${ySurf - 4.5} ${xStart + len - 2},${ySurf + 4.5}`}
                          fill="#FEF08A"
                        />
                      </g>
                    );
                  })}

                {/* Label for Surface Current */}
                <text
                  x={OCEAN_LEFT + OCEAN_W * 0.42}
                  y={OCEAN_SURFACE_BASE + 40}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="11"
                  fontWeight="600"
                  style={{ textShadow: '0 1px 3px rgba(15,23,42,0.75)' }}
                >
                  {alpha < 0.45
                    ? '표층 해류: 따뜻한 물이 서쪽으로 이동'
                    : '표층 해류 변화: 따뜻한 물이 동쪽으로 확산'}
                </text>

                {/* East Pacific Coastal Upwelling Arrows */}
                {[0, 1, 2].map((i) => {
                  const ux = OCEAN_RIGHT - 34 - i * 24;
                  const travel = 115;
                  const move = (phase * upwellingSpeed + i * 38) % travel;
                  const baseY = OCEAN_BOTTOM - 22 - move;
                  const len = lerp(34, 16, alpha);

                  return (
                    <g key={`up-${i}`} opacity={upwellingOpacity}>
                      <line
                        x1={ux}
                        y1={baseY}
                        x2={ux}
                        y2={baseY - len}
                        stroke="#E0F2FE"
                        strokeWidth={lerp(3.2, 1.8, alpha)}
                        strokeDasharray={alpha > 0.65 ? '4 3' : undefined}
                        strokeLinecap="round"
                      />
                      <polygon
                        points={`${ux},${baseY - len - 7} ${ux - 5},${baseY - len + 2} ${ux + 5},${baseY - len + 2}`}
                        fill="#E0F2FE"
                      />
                    </g>
                  );
                })}

                <text
                  x={OCEAN_RIGHT - 56}
                  y={OCEAN_BOTTOM - 16}
                  textAnchor="middle"
                  fill="#E0F2FE"
                  fontSize="11"
                  fontWeight="600"
                  opacity={lerp(1, 0.65, alpha)}
                  style={{ textShadow: '0 1px 3px rgba(15,23,42,0.85)' }}
                >
                  {alpha < 0.45 ? '찬 해수 용승 활발' : '용승 약화'}
                </text>
              </g>
            )}

            {/* Thermocline Boundary Curve & Slope Callout */}
            {layers.thermocline && (
              <g clipPath="url(#oceanClip)">
                {/* White casing for legibility over both red and blue water */}
                <path
                  d={thermoclinePath}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="5"
                  strokeOpacity="0.82"
                  strokeLinecap="round"
                />
                <path
                  d={thermoclinePath}
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="2.5"
                  strokeDasharray="7 5"
                  strokeLinecap="round"
                />

                {/* West & East depth marker dots on thermocline */}
                <circle
                  cx={OCEAN_LEFT + 0.06 * OCEAN_W}
                  cy={westTcY}
                  r="4"
                  fill="#0F172A"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <circle
                  cx={OCEAN_LEFT + 0.94 * OCEAN_W}
                  cy={eastTcY}
                  r="4"
                  fill="#0F172A"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />

                {/* Thermocline Label Pill-free Crisp Box */}
                <g
                  transform={`translate(${thermoclineLabelPos.x}, ${
                    thermoclineLabelPos.y + 18
                  })`}
                >
                  <rect
                    x="-76"
                    y="-12"
                    width="152"
                    height="22"
                    rx="4"
                    fill="#0F172A"
                    fillOpacity="0.88"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {alpha < 0.35
                      ? '수온약층 (기울기 가파름)'
                      : alpha > 0.7
                        ? '수온약층 (기울기 완만함)'
                        : '수온약층 경계'}
                  </text>
                </g>
              </g>
            )}

            {/* West Pacific Landmass (Left) */}
            <path
              d={`M 0 112 L 48 112 L 64 134 L 78 148 L ${OCEAN_LEFT} 168 L ${OCEAN_LEFT} ${OCEAN_BOTTOM} L 0 ${OCEAN_BOTTOM} Z`}
              fill="url(#landWestGrad)"
            />
            <path
              d={`M 0 112 L 48 112 L 64 134 L 78 148 L ${OCEAN_LEFT} 168`}
              fill="none"
              stroke="#334155"
              strokeWidth="1.5"
            />
            <text
              x={44}
              y={260}
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="13"
              fontWeight="700"
            >
              서태평양
            </text>
            <text
              x={44}
              y={278}
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize="10"
            >
              인도네시아
            </text>

            {/* East Pacific Landmass (Right) */}
            <path
              d={`M ${SVG_W} 94 L 916 94 L 896 128 L 880 150 L ${OCEAN_RIGHT} 170 L ${OCEAN_RIGHT} ${OCEAN_BOTTOM} L ${SVG_W} ${OCEAN_BOTTOM} Z`}
              fill="url(#landEastGrad)"
            />
            <path
              d={`M ${SVG_W} 94 L 916 94 L 896 128 L 880 150 L ${OCEAN_RIGHT} 170`}
              fill="none"
              stroke="#1E293B"
              strokeWidth="1.5"
            />
            <text
              x={914}
              y={260}
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="13"
              fontWeight="700"
            >
              동태평양
            </text>
            <text
              x={914}
              y={278}
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize="10"
            >
              페루 연안
            </text>

            {/* Sea Floor Base */}
            <rect
              x={0}
              y={OCEAN_BOTTOM}
              width={SVG_W}
              height={SVG_H - OCEAN_BOTTOM}
              fill="#1E293B"
            />
            <text
              x={SVG_W / 2}
              y={OCEAN_BOTTOM + 21}
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize="11"
            >
              적도 태평양 심해층 (차가운 물 분포 · 개념 깊이 약 300m 기준)
            </text>

            {/* Conceptual Depth Axis Ticks */}
            {[0, 100, 200, 300].map((m) => {
              const y = OCEAN_SURFACE_BASE + (m / 300) * OCEAN_H;
              return (
                <g key={m}>
                  <line
                    x1={OCEAN_LEFT}
                    y1={y}
                    x2={OCEAN_LEFT + 7}
                    y2={y}
                    stroke="#FFFFFF"
                    strokeOpacity="0.65"
                    strokeWidth="1.5"
                  />
                  <text
                    x={OCEAN_LEFT - 6}
                    y={y + 4}
                    textAnchor="end"
                    fill="#F1F5F9"
                    fontSize="10"
                    className="font-mono tabular-nums"
                  >
                    {m}m
                  </text>
                </g>
              );
            })}

            {/* Interactive Hover Temperature Probe */}
            {probe && (
              <g pointerEvents="none">
                <line
                  x1={probe.svgX}
                  y1={OCEAN_SURFACE_BASE - 8}
                  x2={probe.svgX}
                  y2={OCEAN_BOTTOM}
                  stroke="#FFFFFF"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  strokeOpacity="0.8"
                />
                <circle
                  cx={probe.svgX}
                  cy={probe.svgY}
                  r="5"
                  fill={temperatureToCss(probe.temp)}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                {/* Tooltip Box */}
                <g
                  transform={`translate(${
                    probe.svgX > SVG_W * 0.65 ? probe.svgX - 166 : probe.svgX + 12
                  }, ${Math.max(170, Math.min(probe.svgY - 26, OCEAN_BOTTOM - 58))})`}
                >
                  <rect
                    width="154"
                    height="48"
                    rx="6"
                    fill="#0F172A"
                    fillOpacity="0.92"
                    stroke="#334155"
                    strokeWidth="1"
                  />
                  <text x="10" y="18" fill="#CBD5E1" fontSize="11" fontWeight="500">
                    {probe.regionLabel} · 깊이 약 {probe.depthM}m
                  </text>
                  <text
                    x="10"
                    y="37"
                    fill="#FFFFFF"
                    fontSize="13"
                    fontWeight="700"
                    className="font-mono tabular-nums"
                  >
                    개념 수온 {probe.temp.toFixed(1)}°C
                  </text>
                </g>
              </g>
            )}
          </svg>
        </div>

        {/* Bottom Interactive Hint Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500">
          <span>
            단면도 안의 해수 영역에 마우스를 올리면 위치·깊이별 개념 수온을 확인할 수 있습니다.
          </span>
          <span className="font-mono tabular-nums text-slate-600">
            수온약층 깊이: 서태평양 약 {Math.round(getThermoclineDepth(0.08, alpha) * 300)}m · 동태평양 약{' '}
            {Math.round(getThermoclineDepth(0.92, alpha) * 300)}m
          </span>
        </div>
      </div>
    </div>
  );
}
