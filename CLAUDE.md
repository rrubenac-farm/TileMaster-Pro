# CLAUDE.md - TileMaster Pro Development Guide

## Project Overview

TileMaster Pro is an AI-powered agricultural tile drainage design system. This document provides essential context for Claude when working on this codebase.

---

## Quick Reference

### Project Structure
```
tilemaster-pro/
├── apps/
│   ├── web/                    # React web application
│   ├── mobile/                 # React Native mobile app
│   └── desktop/                # Electron desktop app
├── packages/
│   ├── core/                   # Shared business logic
│   │   ├── hydraulics/         # Hydraulic calculations
│   │   ├── design/             # Design generation algorithms
│   │   ├── terrain/            # Terrain modeling
│   │   ├── ai/                 # AI optimization engine
│   │   └── types/              # TypeScript types
│   ├── database/               # Database schemas & migrations
│   ├── api/                    # Backend API
│   └── ui/                     # Shared UI components
├── services/
│   ├── tile-service/           # Main backend service
│   ├── ai-service/             # AI/ML service
│   └── export-service/         # Report/export generation
└── docs/                       # Documentation
```

### Tech Stack
- **Frontend**: React 18, TypeScript, Vite, TailwindCSS
- **Mapping**: MapLibre GL JS, Deck.gl, TurfJS
- **Backend**: Node.js, Fastify, TypeScript
- **Database**: PostgreSQL + PostGIS
- **AI/ML**: TensorFlow.js, custom optimization algorithms
- **Mobile**: React Native
- **Desktop**: Electron

---

## Critical Engineering Standards

### Hydraulic Calculations

**ALWAYS use these exact formulas:**

#### Manning's Equation (US Units)
```typescript
// Q = flow rate (cfs)
// n = Manning's roughness coefficient
// A = cross-sectional area (sq ft)
// R = hydraulic radius (ft) = A / wetted perimeter
// S = slope (ft/ft)

function manningFlow(n: number, A: number, R: number, S: number): number {
  return (1.486 / n) * A * Math.pow(R, 2/3) * Math.pow(S, 0.5);
}

// For circular pipe flowing full:
function fullPipeFlow(diameter: number, slope: number, manningN: number): number {
  const A = Math.PI * Math.pow(diameter, 2) / 4;
  const R = diameter / 4;
  return manningFlow(manningN, A, R, slope);
}
```

#### Manning's n Values (MUST USE THESE)
```typescript
export const MANNING_N = {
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
} as const;
```

#### Drainage Coefficient Conversion
```typescript
// Convert drainage coefficient to flow
// DC in inches/day, Area in acres -> Q in cfs
function drainageFlow(dcInchesPerDay: number, areaAcres: number): number {
  return (dcInchesPerDay * areaAcres) / 23.8;
}
```

#### Hooghoudt Spacing Equation
```typescript
function calculateSpacing(
  K: number,      // Hydraulic conductivity (ft/day)
  d: number,      // Equivalent depth to impermeable (ft)
  H: number,      // Water table midway between drains (ft above drain)
  h: number,      // Design water table at drain (usually 0)
  q: number       // Drainage rate (ft/day)
): number {
  const m = H - h;
  return Math.sqrt((8 * K * d * m + 4 * K * m * m) / q);
}
```

### Coordinate Systems

**ALWAYS handle coordinates correctly:**

```typescript
// All internal storage uses WGS84 (EPSG:4326)
interface Coordinate {
  longitude: number;  // -180 to 180
  latitude: number;   // -90 to 90
  elevation: number;  // Meters, orthometric (not ellipsoid)
}

// Always convert imported data to WGS84
// Always convert elevations using appropriate geoid model
// Store the source CRS and geoid model in metadata
```

### Velocity Constraints
```typescript
export const VELOCITY_LIMITS = {
  minimum: 0.5,     // ft/s - prevent sedimentation
  maximum: {
    corrugatedPE: 4.0,    // ft/s
    smoothPipe: 5.0,      // ft/s
    withRiprap: 8.0,      // ft/s at outlet with protection
  },
} as const;
```

### Cover Requirements
```typescript
export const COVER_REQUIREMENTS = {
  minimum: 2.5,     // ft - frost and traffic protection
  preferred: 3.0,   // ft - optimal
  maximum: 5.0,     // ft - economical limit
  underRoad: 4.0,   // ft - minimum under roads
} as const;
```

---

## Code Patterns

### Calculation Functions

All calculation functions MUST:
1. Include JSDoc with formula reference
2. Validate inputs before calculation
3. Return typed results with units
4. Include uncertainty/confidence when applicable

```typescript
/**
 * Calculate pipe capacity using Manning's equation
 * 
 * Formula: Q = (1.486/n) × A × R^(2/3) × S^(1/2)
 * Reference: USDA-NRCS Engineering Field Handbook, Chapter 14
 * 
 * @param diameter - Pipe inner diameter in feet
 * @param slope - Pipe slope in ft/ft (not percent)
 * @param manningN - Manning's roughness coefficient
 * @returns Flow capacity in cubic feet per second
 * @throws {ValidationError} If inputs are out of valid range
 */
export function calculatePipeCapacity(
  diameter: number,
  slope: number,
  manningN: number
): CalculationResult<number> {
  // Validate inputs
  if (diameter <= 0) throw new ValidationError('Diameter must be positive');
  if (slope <= 0) throw new ValidationError('Slope must be positive');
  if (manningN <= 0) throw new ValidationError('Manning n must be positive');
  
  const A = Math.PI * Math.pow(diameter, 2) / 4;
  const R = diameter / 4;
  const Q = (1.486 / manningN) * A * Math.pow(R, 2/3) * Math.pow(slope, 0.5);
  
  return {
    value: Q,
    unit: 'cfs',
    formula: 'manning',
    inputs: { diameter, slope, manningN },
    confidence: 0.95, // High confidence for standard formula
  };
}
```

### Design Generation

Design generation follows this pipeline:
```
Terrain Analysis → Drainage Requirements → Main Routing → 
Lateral Layout → Pipe Sizing → Grade Optimization → 
Structure Placement → Validation → Cost Estimation
```

Each step should be:
- Independently testable
- Stateless (pure function)
- Well-documented
- Validated

### Data Models

```typescript
// Use discriminated unions for tile elements
type TileElement = 
  | { type: 'main'; data: MainlineData }
  | { type: 'lateral'; data: LateralData }
  | { type: 'structure'; data: StructureData };

// Always include audit fields
interface BaseEntity {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  version: number;
}

// Geometry always uses GeoJSON
interface TileLine extends BaseEntity {
  geometry: GeoJSON.LineString;
  properties: TileLineProperties;
}
```

---

## Testing Requirements

### Unit Tests

All calculation functions need comprehensive tests:

```typescript
describe('calculatePipeCapacity', () => {
  it('should calculate correct capacity for standard conditions', () => {
    // 8" pipe at 0.1% grade, corrugated PE
    const result = calculatePipeCapacity(8/12, 0.001, 0.014);
    expect(result.value).toBeCloseTo(0.83, 2); // ~0.83 cfs
  });
  
  it('should match NRCS drainage table values', () => {
    // Verify against published tables
    const testCases = [
      { diameter: 4/12, slope: 0.001, n: 0.015, expected: 0.16 },
      { diameter: 6/12, slope: 0.001, n: 0.015, expected: 0.47 },
      { diameter: 8/12, slope: 0.001, n: 0.014, expected: 0.83 },
      // ... more cases from NRCS tables
    ];
    
    testCases.forEach(({ diameter, slope, n, expected }) => {
      const result = calculatePipeCapacity(diameter, slope, n);
      expect(result.value).toBeCloseTo(expected, 1);
    });
  });
  
  it('should reject invalid inputs', () => {
    expect(() => calculatePipeCapacity(-1, 0.001, 0.015)).toThrow();
    expect(() => calculatePipeCapacity(0.5, 0, 0.015)).toThrow();
  });
});
```

### Integration Tests

Test complete design workflows:

```typescript
describe('Design Generation', () => {
  it('should generate valid design for standard field', async () => {
    const field = loadTestField('standard-40-acre');
    const design = await generateDesign(field, defaultOptions);
    
    // Validate all hydraulics
    const hydraulicErrors = validateHydraulics(design);
    expect(hydraulicErrors).toHaveLength(0);
    
    // Validate all grades
    const gradeErrors = validateGrades(design);
    expect(gradeErrors).toHaveLength(0);
    
    // Validate coverage
    expect(design.summary.percentCoverage).toBeGreaterThan(95);
  });
});
```

---

## Common Tasks

### Adding a New Pipe Sizing Algorithm

1. Create function in `packages/core/hydraulics/`
2. Add comprehensive tests comparing to known values
3. Document formula source and assumptions
4. Add to pipe sizing options in design engine
5. Update UI to expose new option

### Adding a New Export Format

1. Create exporter in `services/export-service/exporters/`
2. Implement the `Exporter` interface
3. Add format to export options
4. Add E2E test with sample design
5. Document any limitations

### Adding a New Soil Database

1. Add data source to `packages/core/soil/`
2. Implement lookup interface
3. Add caching layer
4. Create tests with known soil series
5. Update UI soil selection

---

## Performance Guidelines

### Map Rendering

- Use vector tiles for base maps
- Cluster points when > 1000 visible
- Use WebGL layers for tile lines (Deck.gl)
- Debounce pan/zoom events
- Cache terrain tiles aggressively

### Calculations

- Use Web Workers for heavy calculations
- Batch coordinate transforms
- Cache TIN surfaces
- Lazy-load detailed profiles

### Database

- Always use spatial indexes (GIST)
- Paginate large result sets
- Use materialized views for dashboards
- Index commonly filtered fields

---

## Error Handling

```typescript
// Use typed errors
class HydraulicError extends Error {
  constructor(
    message: string,
    public code: string,
    public details: Record<string, any>
  ) {
    super(message);
    this.name = 'HydraulicError';
  }
}

// Always provide actionable messages
throw new HydraulicError(
  'Pipe capacity insufficient for drainage area',
  'UNDERSIZED_PIPE',
  {
    pipeSize: 4,
    requiredCapacity: 1.2,
    actualCapacity: 0.16,
    suggestion: 'Increase pipe size to 8" or reduce drainage area',
  }
);
```

---

## AI/ML Guidelines

### Design Optimization

The AI engine uses:
1. **Genetic algorithms** for layout optimization
2. **Gradient descent** for grade optimization
3. **Random forest** for cost prediction
4. **Neural network** for terrain analysis

### Training Data

- Never train on client data without consent
- Anonymize all training data
- Version training datasets
- Document model performance metrics

### Inference

- Always provide confidence scores
- Allow user override of AI suggestions
- Log AI decisions for debugging
- Graceful fallback if AI unavailable

---

## Security

- Never log GPS coordinates with user identity
- Encrypt data at rest and in transit
- Implement row-level security in PostGIS
- Validate all coordinate inputs (prevent injection)
- Rate limit API endpoints
- Sanitize file uploads

---

## References

### Engineering Standards
- USDA-NRCS Engineering Field Handbook, Chapter 14
- ASABE Standards EP260, EP480
- State drainage guides (varies by state)
- Soil Survey Geographic Database (SSURGO)

### Code Standards
- ESLint with TypeScript recommended rules
- Prettier for formatting
- Conventional commits
- Comprehensive JSDoc

---

## Getting Help

When stuck on:
- **Hydraulic calculations**: Reference NRCS Chapter 14
- **Coordinate transforms**: Use PROJ library via GDAL
- **Map rendering**: Check MapLibre examples
- **AI optimization**: Review genetic algorithm parameters

---

## Checklist for PRs

- [ ] All calculations have unit tests
- [ ] Engineering formulas match NRCS standards
- [ ] Coordinate systems handled correctly
- [ ] Error messages are actionable
- [ ] Performance impact considered
- [ ] Documentation updated
- [ ] No hardcoded values (use constants)
- [ ] TypeScript types are accurate
