/** Demo configuration for the closed grinding circuit. All values are simulation assumptions. */

export interface ThresholdBand {
  warnEnter: number;
  warnRecover: number;
  errorEnter: number;
  errorRecover: number;
}

export interface SimConfig {
  inputs: {
    feedDryTph: number;
    millWaterTph: number;
    sumpWaterTph: number;
  };
  initial: {
    millSolidsT: number;
    millWaterT: number;
    sumpSolidsT: number;
    sumpWaterT: number;
    bearingTempC: number;
    vibrationMmS: number;
    p80Um: number;
  };
  solidsDensityTPerM3: number;
  waterDensityTPerM3: number;
  sumpCapacityM3: number;
  millDischargeCoefficient: number;
  sumpDischargeCoefficient: number;
  solidsReturnFraction: number;
  waterReturnFraction: number;
  millPowerKw: number;
  millSpeedRpm: number;
  pumpNominalM3h: number;
  events: {
    durationSec: { pump: number; bearing: number; classification: number };
    pumpScale: number;
    bearingTempAddC: number;
    bearingVibrationAdd: number;
    classificationReturnFraction: number;
    classificationP80AddUm: number;
  };
  alert: {
    enterSeconds: number;
    recoverSeconds: number;
  };
  dynamics: {
    bearingTauSec: number;
    vibrationTauSec: number;
    p80TauSec: number;
  };
  thresholds: {
    bmTemp: ThresholdBand;
    bmVibration: ThresholdBand;
    suLevelHigh: ThresholdBand;
    suLevelLow: ThresholdBand;
    puFlow: ThresholdBand;
    puPressure: ThresholdBand;
    cyP80: ThresholdBand;
    fdFeedLow: ThresholdBand;
    fdFeedHigh: ThresholdBand;
  };
}

export const SIM_CONFIG: SimConfig = {
  inputs: { feedDryTph: 60, millWaterTph: 20, sumpWaterTph: 60 },
  initial: {
    millSolidsT: 90,
    millWaterT: 30,
    sumpSolidsT: 60,
    sumpWaterT: 40,
    bearingTempC: 55,
    vibrationMmS: 2,
    p80Um: 75,
  },
  solidsDensityTPerM3: 2.7,
  waterDensityTPerM3: 1,
  sumpCapacityM3: 115,
  millDischargeCoefficient: 2,
  sumpDischargeCoefficient: 3,
  solidsReturnFraction: 2 / 3,
  waterReturnFraction: 1 / 3,
  millPowerKw: 600,
  millSpeedRpm: 16,
  pumpNominalM3h: 186.667,
  events: {
    durationSec: { pump: 90, bearing: 120, classification: 150 },
    pumpScale: 0.35,
    bearingTempAddC: 25,
    bearingVibrationAdd: 3,
    classificationReturnFraction: 0.5,
    classificationP80AddUm: 40,
  },
  alert: { enterSeconds: 3, recoverSeconds: 5 },
  dynamics: { bearingTauSec: 45, vibrationTauSec: 25, p80TauSec: 60 },
  thresholds: {
    bmTemp: { warnEnter: 65, warnRecover: 63, errorEnter: 70, errorRecover: 68 },
    bmVibration: { warnEnter: 3.5, warnRecover: 3.3, errorEnter: 4, errorRecover: 3.8 },
    suLevelHigh: { warnEnter: 75, warnRecover: 73, errorEnter: 85, errorRecover: 83 },
    suLevelLow: { warnEnter: 30, warnRecover: 32, errorEnter: 20, errorRecover: 22 },
    puFlow: { warnEnter: 150, warnRecover: 160, errorEnter: 110, errorRecover: 125 },
    puPressure: { warnEnter: 85, warnRecover: 92, errorEnter: 70, errorRecover: 80 },
    cyP80: { warnEnter: 90, warnRecover: 86, errorEnter: 100, errorRecover: 95 },
    fdFeedLow: { warnEnter: 48, warnRecover: 50, errorEnter: 40, errorRecover: 43 },
    fdFeedHigh: { warnEnter: 72, warnRecover: 70, errorEnter: 80, errorRecover: 77 },
  },
};

export const BASELINE_KPI = {
  feedDryTph: 60,
  overflowDryTph: 60,
  millPowerKw: 600,
  p80Um: 75,
  circulatingLoadPct: 200,
  levelPct: 54.1,
  specificEnergyKwhPerT: 10,
} as const;

export function mergeConfig(overrides?: DeepPartial<SimConfig>): SimConfig {
  if (!overrides) return structuredClone(SIM_CONFIG);
  const merge = (base: unknown, patch: unknown): unknown => {
    if (patch === undefined) return base;
    if (typeof base !== 'object' || base === null || Array.isArray(base)) return patch;
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    for (const [key, value] of Object.entries(patch as Record<string, unknown>)) out[key] = merge(out[key], value);
    return out;
  };
  return merge(structuredClone(SIM_CONFIG), overrides) as SimConfig;
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K];
};
