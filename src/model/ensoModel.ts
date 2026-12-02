export type EnsoMode = 'normal' | 'elnino';

export interface LayerVisibility {
  atmosphere: boolean;
  currents: boolean;
  thermocline: boolean;
  sstGraph: boolean;
}

export interface ColorStop {
  temp: number;
  r: number;
  g: number;
  b: number;
}

export const TEMP_MIN = 12;
export const TEMP_MAX = 30;

// Unified color scale shared by Normal, El Niño, Side-by-Side, and Legend
// Blue (cold) -> Sky Blue -> Pale Amber -> Orange -> Red (warm)
export const TEMP_COLOR_STOPS: ColorStop[] = [
  { temp: 12, r: 29, g: 78, b: 216 },   // #1D4ED8 Deep Cold Blue
  { temp: 16, r: 37, g: 99, b: 235 },   // #2563EB Cobalt Blue
  { temp: 20, r: 56, g: 189, b: 248 },  // #38BDF8 Cool Sky Blue
  { temp: 23.5, r: 253, g: 230, b: 138 }, // #FDE68A Transition Thermocline Band
  { temp: 26.5, r: 249, g: 115, b: 22 },  // #F97316 Warm Orange
  { temp: 30, r: 220, g: 38, b: 38 },   // #DC2626 Warm Red
];

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function temperatureToRgb(temp: number): [number, number, number] {
  const t = clamp(temp, TEMP_MIN, TEMP_MAX);
  for (let i = 0; i < TEMP_COLOR_STOPS.length - 1; i++) {
    const c1 = TEMP_COLOR_STOPS[i];
    const c2 = TEMP_COLOR_STOPS[i + 1];
    if (t >= c1.temp && t <= c2.temp) {
      const ratio = (t - c1.temp) / (c2.temp - c1.temp);
      return [
        Math.round(lerp(c1.r, c2.r, ratio)),
        Math.round(lerp(c1.g, c2.g, ratio)),
        Math.round(lerp(c1.b, c2.b, ratio)),
      ];
    }
  }
  const last = TEMP_COLOR_STOPS[TEMP_COLOR_STOPS.length - 1];
  return [last.r, last.g, last.b];
}

export function temperatureToCss(temp: number): string {
  const [r, g, b] = temperatureToRgb(temp);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Converts windStrength (20..100%) to alpha (0 = 평상시, 1 = 엘니뇨).
 * Normal = 100% wind (alpha = 0), El Niño = 25% wind (alpha = 1).
 */
export function windStrengthToAlpha(windStrength: number): number {
  return clamp((100 - windStrength) / 75, 0, 1);
}

export function alphaToWindStrength(alpha: number): number {
  return Math.round(lerp(100, 25, clamp(alpha, 0, 1)));
}

/**
 * Normalized thermocline depth z in [0, 1] (0 = sea surface, 1 = 300m deep)
 * xNorm in [0, 1] (0 = West Pacific, 1 = East Pacific)
 */
export function getThermoclineDepth(xNorm: number, alpha: number): number {
  const x = clamp(xNorm, 0, 1);
  // Normal: Deep in West (0.58 -> ~174m), Shallow in East (0.14 -> ~42m)
  const zNormal = 0.58 - 0.44 * Math.pow(x, 1.12);
  // El Niño: Flattened slope — West shoals slightly (0.37), East deepens (0.32)
  const zElNino = 0.37 - 0.05 * Math.pow(x, 1.05);
  return lerp(zNormal, zElNino, clamp(alpha, 0, 1));
}

/**
 * Conceptual sea surface elevation offset in pixels (positive = higher sea level)
 */
export function getSeaSurfaceOffsetPx(xNorm: number, alpha: number): number {
  const x = clamp(xNorm, 0, 1);
  // Normal: West Pacific piled up (~12px higher than East)
  const offsetNormal = 7 * (1 - 2 * Math.pow(x, 0.9));
  // El Niño: Nearly level across equatorial Pacific
  const offsetElNino = 1.2 * (1 - 2 * x);
  return lerp(offsetNormal, offsetElNino, clamp(alpha, 0, 1));
}

/**
 * Conceptual Sea Surface Temperature (°C)
 */
export function getSurfaceTemperature(xNorm: number, alpha: number): number {
  const x = clamp(xNorm, 0, 1);
  // Normal: West ~29.6°C (Red), East ~19.2°C (Cool Blue due to upwelling)
  const upwellingCooling = 5.2 * Math.pow(Math.max(0, (x - 0.32) / 0.68), 1.55);
  const tNormal = 29.6 - 5.2 * x - upwellingCooling;

  // El Niño: Warm pool spreads eastward; Central/East Pacific warms strongly (~26.5–28.4°C)
  const tElNino = 26.8 + 1.6 * Math.sin(Math.PI * Math.pow(x, 0.88)) - 0.4 * x;

  return lerp(tNormal, tElNino, clamp(alpha, 0, 1));
}

/**
 * Conceptual Subsurface Temperature (°C) at normalized position (xNorm, zNorm)
 */
export function getSubsurfaceTemperature(
  xNorm: number,
  zNorm: number,
  alpha: number
): number {
  const x = clamp(xNorm, 0, 1);
  const z = clamp(zNorm, 0, 1);
  const tSurf = getSurfaceTemperature(x, alpha);
  const tDeep = 11.5;
  const zTc = getThermoclineDepth(x, alpha);
  const thickness = lerp(0.115, 0.135, clamp(alpha, 0, 1));

  const raw = (depth: number) => 0.5 * (1 - Math.tanh((depth - zTc) / thickness));
  const r0 = raw(0);
  const r1 = raw(1);
  const norm = (raw(z) - r1) / (r0 - r1);

  return tDeep + (tSurf - tDeep) * clamp(norm, 0, 1);
}

export interface ConceptSummary {
  stateLabel: string;
  windLabel: string;
  westSst: number;
  eastSst: number;
  sstDiff: number;
  westThermoclineM: number;
  eastThermoclineM: number;
  slopeLabel: string;
  upwellingLabel: string;
  westWeather: string;
  eastWeather: string;
  causalSteps: { step: string; detail: string }[];
}

export function getConceptSummary(alpha: number): ConceptSummary {
  const a = clamp(alpha, 0, 1);
  const westSst = getSurfaceTemperature(0.08, a);
  const eastSst = getSurfaceTemperature(0.92, a);
  const westTc = Math.round(getThermoclineDepth(0.08, a) * 300);
  const eastTc = Math.round(getThermoclineDepth(0.92, a) * 300);

  let stateLabel = '전환 중간 단계';
  if (a < 0.25) stateLabel = '평상시';
  else if (a > 0.75) stateLabel = '엘니뇨';

  const isElNino = a >= 0.5;

  return {
    stateLabel,
    windLabel:
      a < 0.3
        ? '강한 무역풍 (동 → 서)'
        : a > 0.7
          ? '무역풍 약화'
          : '무역풍 점차 약화 중',
    westSst,
    eastSst,
    sstDiff: Math.abs(westSst - eastSst),
    westThermoclineM: westTc,
    eastThermoclineM: eastTc,
    slopeLabel:
      a < 0.3
        ? '가파름 (서쪽 깊고 동쪽 얕음)'
        : a > 0.7
          ? '완만함 (동서 깊이 차 감소)'
          : '기울기 완만해지는 중',
    upwellingLabel:
      a < 0.3
        ? '활발함 (심층 찬 해수 상승)'
        : a > 0.7
          ? '약화됨 (찬 해수 상승 감소)'
          : '용승 약화 진행 중',
    westWeather: isElNino
      ? '상승 기류 약화 · 건조 및 가뭄 경향'
      : '강한 상승 기류 · 구름 발달 및 강수 증가',
    eastWeather: isElNino
      ? '상승 기류 발달 · 강수 및 홍수 위험 증가'
      : '하강 기류 우세 · 맑고 건조한 날씨',
    causalSteps: isElNino
      ? [
          {
            step: '1. 무역풍 약화',
            detail: '동쪽에서 서쪽으로 부는 무역풍의 세기가 평상시보다 약해집니다.',
          },
          {
            step: '2. 따뜻한 해수 동진',
            detail: '서태평양에 쌓여 있던 따뜻한 표층 해수가 동태평양 쪽으로 이동합니다.',
          },
          {
            step: '3. 용승 약화 및 수온 상승',
            detail: '동태평양의 연안 용승이 약해지고 표층 수온이 붉은색 영역처럼 높아집니다.',
          },
          {
            step: '4. 수온약층 완만 & 기상 변화',
            detail: '동태평양 수온약층이 깊어져 기울기가 완만해지고, 강수 구역이 동쪽으로 이동합니다.',
          },
        ]
      : [
          {
            step: '1. 강한 무역풍 유지',
            detail: '적도 부근에서 동쪽에서 서쪽으로 부는 무역풍이 강하게 붑니다.',
          },
          {
            step: '2. 따뜻한 표층수 서쪽 축적',
            detail: '따뜻한 표층 해수가 서태평양으로 밀려가 두꺼운 온수층을 이룹니다.',
          },
          {
            step: '3. 동태평양 연안 용승 활발',
            detail: '표층수가 빠져나간 동태평양을 채우기 위해 심층의 찬 물이 활발히 올라옵니다.',
          },
          {
            step: '4. 가파른 수온약층 기울기',
            detail: '서태평양은 수온약층이 깊고 동태평양은 얕아 기울기가 가파르게 나타납니다.',
          },
        ],
  };
}

export interface ComparisonRow {
  factor: string;
  normal: string;
  elnino: string;
}

export const COMPARISON_ROWS: ComparisonRow[] = [
  {
    factor: '무역풍 세기',
    normal: '강함 (동 → 서 방향)',
    elnino: '평상시보다 약화됨',
  },
  {
    factor: '표층 해수 이동',
    normal: '서태평양으로 강하게 이동·축적',
    elnino: '서쪽 이동 약화, 따뜻한 물이 동쪽으로 확산',
  },
  {
    factor: '서태평양 표층 수온',
    normal: '높음 (따뜻한 물, 붉은색)',
    elnino: '평상시보다 약간 낮아짐',
  },
  {
    factor: '동태평양 표층 수온',
    normal: '낮음 (차가운 물, 파란색)',
    elnino: '평상시보다 크게 상승 (붉은색 영역 확장)',
  },
  {
    factor: '동태평양 연안 용승',
    normal: '활발함 (심층 냉수 상승)',
    elnino: '약화됨',
  },
  {
    factor: '수온약층 기울기',
    normal: '가파름 (서쪽 깊음 / 동쪽 얕음)',
    elnino: '완만함 (동태평양 수온약층이 깊어짐)',
  },
  {
    factor: '대기 순환 및 강수',
    normal: '서태평양 비 많음 · 동태평양 건조',
    elnino: '중·동태평양 강수 증가 · 서태평양 건조',
  },
];

export interface QuizQuestion {
  id: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 1,
    question: '엘니뇨가 발생했을 때 적도 태평양의 무역풍 세기는 평상시와 비교해 어떻게 변하나요?',
    options: [
      '무역풍이 평상시보다 강해진다.',
      '무역풍이 평상시보다 약해진다.',
      '무역풍의 세기는 변하지 않고 수온만 변한다.',
    ],
    correctIndex: 1,
    explanation:
      '엘니뇨는 적도 태평양에서 동쪽에서 서쪽으로 부는 무역풍이 평상시보다 약해지면서 시작됩니다.',
  },
  {
    id: 2,
    question: '엘니뇨 시기에 동태평양(페루 연안)의 표층 수온과 용승 변화로 옳은 것은?',
    options: [
      '용승이 약화되어 표층 수온이 평상시보다 높아진다.',
      '용승이 강해져 표층 수온이 평상시보다 낮아진다.',
      '용승은 강해지지만 표층 수온은 평상시보다 높아진다.',
    ],
    correctIndex: 0,
    explanation:
      '무역풍 약화로 표층수가 서쪽으로 덜 밀려가므로 동태평양의 찬 해수 용승이 약해지고, 따뜻한 물이 동쪽으로 퍼져 표층 수온이 높아집니다.',
  },
  {
    id: 3,
    question: '평상시와 비교한 엘니뇨 시기의 적도 태평양 수온약층 기울기 변화로 옳은 것은?',
    options: [
      '동태평양 수온약층이 얕아져 기울기가 더 가팔라진다.',
      '동태평양 수온약층이 깊어져 기울기가 완만해진다.',
      '서태평양 수온약층이 더 깊어지고 동태평양은 변하지 않는다.',
    ],
    correctIndex: 1,
    explanation:
      '엘니뇨 시기에는 따뜻한 물이 동태평양으로 이동해 쌓이고 용승이 약해지면서 동태평양의 수온약층 깊이가 깊어져, 동서 간 수온약층 기울기가 완만해집니다.',
  },
];
