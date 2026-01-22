/**
 * Hydraulic calculations for tile drainage design
 * Reference: USDA-NRCS Engineering Field Handbook, Chapter 14
 */

// Manning's n values by pipe type and diameter (inches)
export const MANNING_N: Record<string, number | Record<number, number>> = {
  corrugatedPE: {
    4: 0.015,
    5: 0.015,
    6: 0.015,
    8: 0.014,
    10: 0.013,
    12: 0.012,
    15: 0.012,
    18: 0.011,
    24: 0.010,
  },
  smoothPVC: 0.009,
  smoothHDPE: 0.009,
  concrete: 0.013,
  corrugatedMetal: 0.024,
};

// Velocity limits (ft/s)
export const VELOCITY_LIMITS = {
  minimum: 0.5, // prevent sedimentation
  maximum: {
    corrugatedPE: 4.0,
    smoothPipe: 5.0,
    withRiprap: 8.0,
  },
};

// Cover requirements (ft)
export const COVER_REQUIREMENTS = {
  minimum: 2.5,
  preferred: 3.0,
  maximum: 5.0,
  underRoad: 4.0,
};

// Standard pipe sizes (inches)
export const PIPE_SIZES = [4, 5, 6, 8, 10, 12, 15, 18, 24];

/**
 * Get Manning's n for a given pipe type and diameter
 */
export function getManningN(pipeType: string, diameter: number): number {
  const n = MANNING_N[pipeType];
  if (typeof n === 'number') return n;
  if (typeof n === 'object') {
    // Find closest size
    const sizes = Object.keys(n).map(Number).sort((a, b) => a - b);
    for (const size of sizes) {
      if (diameter <= size) return n[size] ?? 0.015;
    }
    return n[sizes[sizes.length - 1] ?? 24] ?? 0.010;
  }
  return 0.015; // default
}

/**
 * Manning's equation for flow (US units)
 * Q = (1.486/n) * A * R^(2/3) * S^(1/2)
 *
 * @param manningN - Manning's roughness coefficient
 * @param area - Cross-sectional area (sq ft)
 * @param hydraulicRadius - Hydraulic radius (ft) = A / wetted perimeter
 * @param slope - Slope (ft/ft)
 * @returns Flow rate in cfs
 */
export function manningFlow(
  manningN: number,
  area: number,
  hydraulicRadius: number,
  slope: number
): number {
  if (slope <= 0 || area <= 0 || hydraulicRadius <= 0 || manningN <= 0) {
    return 0;
  }
  return (1.486 / manningN) * area * Math.pow(hydraulicRadius, 2 / 3) * Math.pow(slope, 0.5);
}

/**
 * Calculate pipe capacity for a circular pipe flowing full
 *
 * @param diameterInches - Pipe diameter in inches
 * @param slopePercent - Slope in percent (e.g., 0.1 for 0.1%)
 * @param pipeType - Pipe material type
 * @returns Object with flow (cfs) and velocity (ft/s)
 */
export function pipeCapacity(
  diameterInches: number,
  slopePercent: number,
  pipeType: string
): { flow: number; velocity: number; area: number } {
  const diameterFt = diameterInches / 12;
  const slope = slopePercent / 100; // convert percent to ft/ft
  const area = Math.PI * Math.pow(diameterFt, 2) / 4;
  const hydraulicRadius = diameterFt / 4;
  const manningN = getManningN(pipeType, diameterInches);

  const flow = manningFlow(manningN, area, hydraulicRadius, slope);
  const velocity = flow / area;

  return { flow, velocity, area };
}

/**
 * Convert drainage coefficient to required flow
 *
 * @param dcInchesPerDay - Drainage coefficient (inches/day)
 * @param areaAcres - Drainage area (acres)
 * @returns Required flow in cfs
 */
export function drainageFlow(dcInchesPerDay: number, areaAcres: number): number {
  return (dcInchesPerDay * areaAcres) / 23.8;
}

/**
 * Find minimum pipe size for given drainage requirements
 *
 * @param dcInchesPerDay - Drainage coefficient (inches/day)
 * @param areaAcres - Drainage area (acres)
 * @param slopePercent - Available slope (percent)
 * @param pipeType - Pipe material type
 * @returns Recommended pipe size in inches, or null if no standard size works
 */
export function recommendPipeSize(
  dcInchesPerDay: number,
  areaAcres: number,
  slopePercent: number,
  pipeType: string
): { size: number; flow: number; velocity: number; capacity: number; ratio: number } | null {
  const requiredFlow = drainageFlow(dcInchesPerDay, areaAcres);

  for (const size of PIPE_SIZES) {
    const { flow, velocity } = pipeCapacity(size, slopePercent, pipeType);

    if (flow >= requiredFlow) {
      // Check velocity constraints
      const minVel = VELOCITY_LIMITS.minimum;
      const maxVel = pipeType.includes('smooth') ? VELOCITY_LIMITS.maximum.smoothPipe : VELOCITY_LIMITS.maximum.corrugatedPE;

      if (velocity >= minVel && velocity <= maxVel) {
        return {
          size,
          flow: requiredFlow,
          velocity,
          capacity: flow,
          ratio: requiredFlow / flow,
        };
      }
    }
  }

  return null;
}

/**
 * Calculate grade between two points
 *
 * @param startElev - Starting elevation (ft)
 * @param endElev - Ending elevation (ft)
 * @param distance - Horizontal distance (ft)
 * @returns Grade as percent and ft/ft
 */
export function calculateGrade(
  startElev: number,
  endElev: number,
  distance: number
): { percent: number; ftPerFt: number; fall: number } {
  const fall = startElev - endElev;
  const ftPerFt = distance > 0 ? fall / distance : 0;
  const percent = ftPerFt * 100;

  return { percent, ftPerFt, fall };
}

/**
 * Calculate cover depth
 *
 * @param groundElev - Ground surface elevation (ft)
 * @param invertElev - Pipe invert elevation (ft)
 * @param pipeDiameterInches - Pipe diameter (inches)
 * @returns Cover depth and validation
 */
export function calculateCover(
  groundElev: number,
  invertElev: number,
  pipeDiameterInches: number
): { cover: number; meetsMinimum: boolean; exceedsMaximum: boolean } {
  const pipeDiameterFt = pipeDiameterInches / 12;
  const pipeTop = invertElev + pipeDiameterFt;
  const cover = groundElev - pipeTop;

  return {
    cover,
    meetsMinimum: cover >= COVER_REQUIREMENTS.minimum,
    exceedsMaximum: cover > COVER_REQUIREMENTS.maximum,
  };
}

/**
 * Hooghoudt drain spacing equation
 *
 * @param K - Hydraulic conductivity (ft/day)
 * @param d - Equivalent depth to impermeable layer (ft)
 * @param H - Desired water table height midway between drains (ft above drain)
 * @param q - Drainage rate (ft/day) - convert from in/day by dividing by 12
 * @returns Drain spacing in feet
 */
export function hooghoudtSpacing(K: number, d: number, H: number, q: number): number {
  if (q <= 0 || K <= 0) return 0;
  const m = H; // assuming h (water at drain) = 0
  return Math.sqrt((8 * K * d * m + 4 * K * m * m) / q);
}
