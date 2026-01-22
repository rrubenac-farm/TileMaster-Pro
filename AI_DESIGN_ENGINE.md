# AI Design Engine Specification

## Overview

The AI Design Engine is the core intelligence layer of TileMaster Pro. It generates optimal tile drainage designs by analyzing terrain, applying engineering constraints, and optimizing for cost and performance.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        AI Design Engine                              │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐              │
│  │   Terrain   │    │  Hydraulic  │    │    Cost     │              │
│  │  Analyzer   │───▶│  Calculator │───▶│  Optimizer  │              │
│  └─────────────┘    └─────────────┘    └─────────────┘              │
│         │                  │                  │                      │
│         ▼                  ▼                  ▼                      │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐              │
│  │   Pattern   │    │    Pipe     │    │   Design    │              │
│  │  Generator  │───▶│   Sizer    │───▶│  Validator  │              │
│  └─────────────┘    └─────────────┘    └─────────────┘              │
│         │                  │                  │                      │
│         └──────────────────┼──────────────────┘                      │
│                            ▼                                         │
│                   ┌─────────────────┐                                │
│                   │ Design Ranker   │                                │
│                   │ & Presenter     │                                │
│                   └─────────────────┘                                │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Module 1: Terrain Analyzer

### Purpose
Analyze terrain surface to identify drainage patterns, problem areas, and optimal tile routing.

### Algorithms

#### Flow Direction (D8 Algorithm)
```typescript
/**
 * Calculate flow direction for each cell using D8 algorithm
 * Each cell flows to one of 8 neighbors with steepest descent
 */
function calculateFlowDirection(dem: RasterDEM): FlowDirectionGrid {
  const directions = new Grid(dem.width, dem.height);
  
  // Direction codes (following ESRI convention)
  // 1=E, 2=SE, 4=S, 8=SW, 16=W, 32=NW, 64=N, 128=NE
  const dx = [1, 1, 0, -1, -1, -1, 0, 1];
  const dy = [0, 1, 1, 1, 0, -1, -1, -1];
  const dirCodes = [1, 2, 4, 8, 16, 32, 64, 128];
  
  for (let y = 0; y < dem.height; y++) {
    for (let x = 0; x < dem.width; x++) {
      const elev = dem.getValue(x, y);
      let maxDrop = 0;
      let flowDir = 0;
      
      for (let i = 0; i < 8; i++) {
        const nx = x + dx[i];
        const ny = y + dy[i];
        
        if (dem.isValid(nx, ny)) {
          const neighborElev = dem.getValue(nx, ny);
          const distance = (i % 2 === 0) ? dem.cellSize : dem.cellSize * Math.SQRT2;
          const drop = (elev - neighborElev) / distance;
          
          if (drop > maxDrop) {
            maxDrop = drop;
            flowDir = dirCodes[i];
          }
        }
      }
      
      directions.setValue(x, y, flowDir);
    }
  }
  
  return directions;
}
```

#### Flow Accumulation
```typescript
/**
 * Calculate flow accumulation - number of upstream cells
 * Used to identify natural drainage channels
 */
function calculateFlowAccumulation(
  dem: RasterDEM, 
  flowDir: FlowDirectionGrid
): FlowAccumulationGrid {
  const accum = new Grid(dem.width, dem.height, 1); // Start with 1 (self)
  
  // Process cells from highest to lowest elevation
  const sortedCells = getSortedCellsByElevation(dem, 'descending');
  
  for (const cell of sortedCells) {
    const downstream = getDownstreamCell(cell, flowDir);
    if (downstream) {
      accum.addValue(downstream.x, downstream.y, accum.getValue(cell.x, cell.y));
    }
  }
  
  return accum;
}
```

#### Depression Detection
```typescript
/**
 * Find closed depressions (potential ponding areas)
 * These are critical problem areas for drainage design
 */
function findDepressions(dem: RasterDEM): Depression[] {
  const depressions: Depression[] = [];
  const visited = new Set<string>();
  
  // Find all local minima
  const minima = findLocalMinima(dem);
  
  for (const minimum of minima) {
    if (visited.has(cellKey(minimum))) continue;
    
    // Flood fill to find extent of depression
    const depression = floodFillDepression(dem, minimum, visited);
    
    if (depression.area > minDepressionArea) {
      // Calculate volume and pour point
      depression.volume = calculateDepressionVolume(dem, depression);
      depression.pourPoint = findPourPoint(dem, depression);
      depressions.push(depression);
    }
  }
  
  return depressions;
}
```

#### Slope Analysis
```typescript
interface SlopeAnalysis {
  slopeGrid: Grid;            // Slope at each cell (percent)
  aspectGrid: Grid;           // Direction of slope (degrees)
  dominantDirection: number;  // Overall field slope direction
  averageSlope: number;       // Average slope across field
  slopeVariability: number;   // Standard deviation
  
  // Classified zones
  flatAreas: Polygon[];       // < 0.5% slope
  gentleSlopes: Polygon[];    // 0.5% - 2%
  moderateSlopes: Polygon[];  // 2% - 5%
  steepSlopes: Polygon[];     // > 5%
}

function analyzeSlopes(dem: RasterDEM): SlopeAnalysis {
  const slopeGrid = new Grid(dem.width, dem.height);
  const aspectGrid = new Grid(dem.width, dem.height);
  
  for (let y = 1; y < dem.height - 1; y++) {
    for (let x = 1; x < dem.width - 1; x++) {
      // Calculate slope using 3x3 window (Horn's method)
      const dzdx = ((dem.getValue(x+1, y-1) + 2*dem.getValue(x+1, y) + dem.getValue(x+1, y+1)) -
                    (dem.getValue(x-1, y-1) + 2*dem.getValue(x-1, y) + dem.getValue(x-1, y+1))) /
                   (8 * dem.cellSize);
      
      const dzdy = ((dem.getValue(x-1, y+1) + 2*dem.getValue(x, y+1) + dem.getValue(x+1, y+1)) -
                    (dem.getValue(x-1, y-1) + 2*dem.getValue(x, y-1) + dem.getValue(x+1, y-1))) /
                   (8 * dem.cellSize);
      
      const slope = Math.sqrt(dzdx*dzdx + dzdy*dzdy) * 100; // Percent
      const aspect = Math.atan2(dzdy, -dzdx) * 180 / Math.PI;
      
      slopeGrid.setValue(x, y, slope);
      aspectGrid.setValue(x, y, aspect);
    }
  }
  
  return {
    slopeGrid,
    aspectGrid,
    dominantDirection: calculateDominantAspect(aspectGrid),
    averageSlope: calculateMean(slopeGrid),
    slopeVariability: calculateStdDev(slopeGrid),
    flatAreas: classifySlopes(slopeGrid, 0, 0.5),
    gentleSlopes: classifySlopes(slopeGrid, 0.5, 2),
    moderateSlopes: classifySlopes(slopeGrid, 2, 5),
    steepSlopes: classifySlopes(slopeGrid, 5, Infinity),
  };
}
```

---

## Module 2: Pattern Generator

### Purpose
Generate candidate tile layout patterns based on terrain analysis and design parameters.

### Pattern Types

#### 1. Parallel Pattern
```typescript
/**
 * Generate parallel lateral pattern
 * Best for: Uniform slopes, rectangular fields
 */
function generateParallelPattern(
  field: FieldBoundary,
  main: MainlineRoute,
  params: PatternParams
): LateralLayout {
  const laterals: TileLine[] = [];
  
  // Determine lateral direction (perpendicular to dominant slope)
  const lateralDirection = params.lateralDirection || 
    (main.direction + 90) % 360;
  
  // Generate laterals at specified spacing
  let station = params.startStation;
  while (station <= main.length) {
    const connectionPoint = main.getPointAtStation(station);
    
    // Extend lateral in both directions from main
    const lateral = createLateral({
      startPoint: connectionPoint,
      direction: lateralDirection,
      fieldBoundary: field,
      minLength: params.minLateralLength,
      maxLength: params.maxLateralLength,
    });
    
    if (lateral.length >= params.minLateralLength) {
      laterals.push(lateral);
    }
    
    station += params.spacing;
  }
  
  return { pattern: 'parallel', laterals };
}
```

#### 2. Herringbone Pattern
```typescript
/**
 * Generate herringbone pattern
 * Best for: Long narrow fields, variable widths
 */
function generateHerringbonePattern(
  field: FieldBoundary,
  main: MainlineRoute,
  params: PatternParams
): LateralLayout {
  const laterals: TileLine[] = [];
  
  // Laterals alternate angles from main
  const angle1 = 45;  // Degrees from perpendicular
  const angle2 = -45;
  
  let station = params.startStation;
  let alternator = true;
  
  while (station <= main.length) {
    const connectionPoint = main.getPointAtStation(station);
    const baseDirection = main.getDirectionAtStation(station) + 90;
    
    // Create lateral at alternating angle
    const lateralDirection = baseDirection + (alternator ? angle1 : angle2);
    
    const lateral = createLateral({
      startPoint: connectionPoint,
      direction: lateralDirection,
      fieldBoundary: field,
      minLength: params.minLateralLength,
      maxLength: params.maxLateralLength,
    });
    
    if (lateral.length >= params.minLateralLength) {
      laterals.push(lateral);
    }
    
    alternator = !alternator;
    station += params.spacing;
  }
  
  return { pattern: 'herringbone', laterals };
}
```

#### 3. Contour Pattern
```typescript
/**
 * Generate contour-following pattern
 * Best for: Irregular terrain, variable slopes
 */
function generateContourPattern(
  field: FieldBoundary,
  terrain: TerrainModel,
  outlet: Point,
  params: PatternParams
): DesignLayout {
  // Route main along low areas
  const main = routeMainAlongLowAreas(terrain, outlet, field);
  
  // Generate laterals following contours
  const laterals: TileLine[] = [];
  
  // Get contour lines at lateral spacing intervals
  const contourInterval = params.spacing * Math.tan(params.averageSlope);
  const contours = terrain.getContours(contourInterval);
  
  for (const contour of contours) {
    // Clip contour to field boundary
    const clipped = clipToField(contour, field);
    
    // Connect contour segments to main
    for (const segment of clipped) {
      const lateral = connectToMain(segment, main, params);
      if (lateral) laterals.push(lateral);
    }
  }
  
  return { main, laterals, pattern: 'contour' };
}
```

#### 4. AI-Optimized Pattern
```typescript
/**
 * AI-optimized pattern using genetic algorithm
 * Best for: Complex fields, cost optimization
 */
async function generateAIOptimizedPattern(
  field: FieldBoundary,
  terrain: TerrainModel,
  outlet: Point,
  params: DesignParameters
): Promise<DesignLayout> {
  
  // Initialize population with different strategies
  const population: Design[] = [
    generateParallelPattern(field, ...),
    generateHerringbonePattern(field, ...),
    generateContourPattern(field, ...),
    ...generateRandomVariations(field, terrain, 10),
  ];
  
  // Genetic algorithm parameters
  const config: GAConfig = {
    populationSize: 50,
    generations: 100,
    mutationRate: 0.1,
    crossoverRate: 0.7,
    eliteCount: 5,
  };
  
  // Fitness function combines multiple objectives
  const fitness = (design: Design): number => {
    const hydraulicScore = evaluateHydraulics(design, terrain);
    const coverageScore = evaluateCoverage(design, field);
    const costScore = evaluateCost(design, params.costWeights);
    const constructabilityScore = evaluateConstructability(design);
    
    return (
      params.weights.hydraulics * hydraulicScore +
      params.weights.coverage * coverageScore +
      params.weights.cost * costScore +
      params.weights.constructability * constructabilityScore
    );
  };
  
  // Run genetic algorithm
  const bestDesign = await runGeneticAlgorithm(population, fitness, config);
  
  return bestDesign;
}
```

### Genetic Algorithm Implementation

```typescript
interface GAConfig {
  populationSize: number;
  generations: number;
  mutationRate: number;
  crossoverRate: number;
  eliteCount: number;
}

async function runGeneticAlgorithm(
  initialPopulation: Design[],
  fitnessFunction: (d: Design) => number,
  config: GAConfig
): Promise<Design> {
  
  let population = [...initialPopulation];
  
  // Ensure population size
  while (population.length < config.populationSize) {
    population.push(mutateDesign(randomChoice(population), 0.3));
  }
  
  for (let gen = 0; gen < config.generations; gen++) {
    // Evaluate fitness
    const scored = population.map(d => ({
      design: d,
      fitness: fitnessFunction(d),
    }));
    
    // Sort by fitness (higher is better)
    scored.sort((a, b) => b.fitness - a.fitness);
    
    // Keep elite
    const newPopulation = scored
      .slice(0, config.eliteCount)
      .map(s => s.design);
    
    // Generate offspring
    while (newPopulation.length < config.populationSize) {
      // Tournament selection
      const parent1 = tournamentSelect(scored, 3);
      const parent2 = tournamentSelect(scored, 3);
      
      let offspring: Design;
      
      if (Math.random() < config.crossoverRate) {
        offspring = crossoverDesigns(parent1, parent2);
      } else {
        offspring = Math.random() < 0.5 ? parent1 : parent2;
      }
      
      if (Math.random() < config.mutationRate) {
        offspring = mutateDesign(offspring, 0.1);
      }
      
      newPopulation.push(offspring);
    }
    
    population = newPopulation;
    
    // Progress callback
    if (gen % 10 === 0) {
      console.log(`Generation ${gen}: Best fitness = ${scored[0].fitness}`);
    }
  }
  
  // Return best design
  const finalScored = population.map(d => ({
    design: d,
    fitness: fitnessFunction(d),
  }));
  finalScored.sort((a, b) => b.fitness - a.fitness);
  
  return finalScored[0].design;
}
```

### Mutation Operators

```typescript
/**
 * Mutate a design by making small random changes
 */
function mutateDesign(design: Design, intensity: number): Design {
  const mutated = cloneDesign(design);
  
  // Choose mutation type
  const mutationType = randomChoice([
    'shift_lateral',
    'add_lateral',
    'remove_lateral',
    'adjust_spacing',
    'reroute_main',
    'change_connection_point',
  ]);
  
  switch (mutationType) {
    case 'shift_lateral':
      // Move a random lateral by small distance
      const lateral = randomChoice(mutated.laterals);
      lateral.shiftPerpendicular(randomGaussian(0, intensity * 10)); // feet
      break;
      
    case 'add_lateral':
      // Add a new lateral in underdrained area
      const underdrained = findUnderdrainedAreas(mutated);
      if (underdrained.length > 0) {
        const area = randomChoice(underdrained);
        const newLateral = createLateralInArea(area, mutated.main);
        mutated.laterals.push(newLateral);
      }
      break;
      
    case 'remove_lateral':
      // Remove a lateral with minimal coverage impact
      if (mutated.laterals.length > 5) {
        const redundant = findMostRedundantLateral(mutated);
        mutated.laterals = mutated.laterals.filter(l => l.id !== redundant.id);
      }
      break;
      
    case 'adjust_spacing':
      // Uniformly adjust spacing
      const factor = 1 + randomGaussian(0, intensity * 0.2);
      adjustLateralSpacing(mutated, factor);
      break;
      
    case 'reroute_main':
      // Modify main line routing
      const vertex = randomChoice(mutated.main.vertices.slice(1, -1));
      vertex.shift(randomGaussian(0, intensity * 20), randomGaussian(0, intensity * 20));
      break;
  }
  
  return mutated;
}
```

### Crossover Operators

```typescript
/**
 * Combine two parent designs to create offspring
 */
function crossoverDesigns(parent1: Design, parent2: Design): Design {
  const crossoverType = randomChoice([
    'main_from_one_laterals_from_other',
    'spatial_split',
    'attribute_blend',
  ]);
  
  switch (crossoverType) {
    case 'main_from_one_laterals_from_other':
      // Take main from one parent, laterals from other
      return {
        main: cloneMainline(parent1.main),
        laterals: parent2.laterals.map(l => adaptLateralToMain(l, parent1.main)),
      };
      
    case 'spatial_split':
      // Split field spatially, take different parent's design for each half
      const splitLine = randomSplitLine(parent1.field);
      return {
        main: mergeMainlines(parent1.main, parent2.main, splitLine),
        laterals: [
          ...parent1.laterals.filter(l => isLeftOfLine(l, splitLine)),
          ...parent2.laterals.filter(l => !isLeftOfLine(l, splitLine)),
        ],
      };
      
    case 'attribute_blend':
      // Blend design parameters
      return {
        main: parent1.main,
        laterals: parent1.laterals,
        params: {
          spacing: (parent1.params.spacing + parent2.params.spacing) / 2,
          minGrade: Math.min(parent1.params.minGrade, parent2.params.minGrade),
          // ... blend other parameters
        },
      };
  }
}
```

---

## Module 3: Pipe Sizer

### Purpose
Determine optimal pipe sizes for all tile lines based on drainage requirements.

### Sizing Algorithm

```typescript
/**
 * Size all pipes in a design
 * Works from outlets upstream
 */
function sizeAllPipes(design: Design, params: DrainageParams): SizedDesign {
  // Build drainage network graph
  const network = buildDrainageNetwork(design);
  
  // Process from downstream to upstream
  const sorted = topologicalSort(network, 'upstream_first');
  
  for (const node of sorted) {
    const tileLine = design.getTileLine(node.id);
    
    // Calculate contributing area
    const contributingArea = calculateContributingArea(node, network);
    
    // Calculate required flow
    const requiredFlow = drainageFlow(
      params.drainageCoefficient,
      contributingArea
    );
    
    // Add flow from upstream connections
    const upstreamFlow = node.upstreamConnections.reduce(
      (sum, conn) => sum + conn.flow,
      0
    );
    
    const totalFlow = requiredFlow + upstreamFlow;
    
    // Determine minimum pipe size
    const minSize = findMinimumPipeSize(
      totalFlow,
      tileLine.grade,
      params.pipeType,
      params.velocityLimits
    );
    
    // Apply minimum size rules
    const finalSize = Math.max(
      minSize,
      params.minimumLateralSize,
      node.type === 'main' ? params.minimumMainSize : 0
    );
    
    tileLine.setPipeSize(finalSize);
    tileLine.setCapacity(calculatePipeCapacity(finalSize, tileLine.grade, params.pipeType));
    tileLine.setVelocity(totalFlow / pipeArea(finalSize));
    
    // Store flow for downstream calculations
    node.flow = totalFlow;
  }
  
  return design;
}

/**
 * Find minimum pipe size that handles required flow
 */
function findMinimumPipeSize(
  requiredFlow: number,
  grade: number,
  pipeType: PipeType,
  velocityLimits: VelocityLimits
): number {
  const availableSizes = [4, 5, 6, 8, 10, 12, 15, 18, 24, 30, 36]; // inches
  
  for (const size of availableSizes) {
    const capacity = calculatePipeCapacity(
      size / 12, // Convert to feet
      grade / 100, // Convert percent to decimal
      MANNING_N[pipeType][size]
    );
    
    if (capacity >= requiredFlow) {
      // Check velocity
      const area = Math.PI * Math.pow(size / 12 / 2, 2);
      const velocity = requiredFlow / area;
      
      if (velocity >= velocityLimits.minimum && velocity <= velocityLimits.maximum) {
        return size;
      }
    }
  }
  
  // If no single pipe works, may need dual pipes or different grade
  throw new HydraulicError('No suitable pipe size found', 'UNDERSIZED', {
    requiredFlow,
    grade,
    maxCapacity: calculatePipeCapacity(36/12, grade/100, MANNING_N[pipeType][36]),
  });
}
```

---

## Module 4: Grade Optimizer

### Purpose
Optimize tile grades to minimize excavation while maintaining hydraulic function.

### Optimization Algorithm

```typescript
/**
 * Optimize grades using gradient descent
 */
function optimizeGrades(design: Design, constraints: GradeConstraints): Design {
  // Initialize with simple grade from outlet
  initializeGrades(design);
  
  // Gradient descent parameters
  const learningRate = 0.01;
  const iterations = 1000;
  const convergenceThreshold = 0.0001;
  
  for (let i = 0; i < iterations; i++) {
    let totalGradient = 0;
    
    for (const line of design.allLines) {
      // Calculate gradient of cost function
      const gradient = calculateGradeGradient(line, design, constraints);
      
      // Update grade
      const newGrade = line.grade - learningRate * gradient;
      
      // Apply constraints
      line.grade = Math.max(
        constraints.minGrade,
        Math.min(constraints.maxGrade, newGrade)
      );
      
      totalGradient += Math.abs(gradient);
    }
    
    // Check convergence
    if (totalGradient < convergenceThreshold) {
      break;
    }
  }
  
  // Verify hydraulics after optimization
  verifyHydraulics(design);
  
  return design;
}

/**
 * Calculate gradient for grade optimization
 * Objective: Minimize excavation while maintaining hydraulic function
 */
function calculateGradeGradient(
  line: TileLine,
  design: Design,
  constraints: GradeConstraints
): number {
  const epsilon = 0.001; // Small change for numerical gradient
  
  // Current cost
  const currentCost = evaluateLineCost(line, design, constraints);
  
  // Cost with slightly higher grade
  line.grade += epsilon;
  const higherGradeCost = evaluateLineCost(line, design, constraints);
  line.grade -= epsilon;
  
  // Numerical gradient
  return (higherGradeCost - currentCost) / epsilon;
}

function evaluateLineCost(
  line: TileLine,
  design: Design,
  constraints: GradeConstraints
): number {
  // Excavation cost (primary objective)
  const excavationCost = calculateExcavationVolume(line) * constraints.costPerCubicYard;
  
  // Hydraulic penalty (ensure adequate flow)
  const hydraulicPenalty = calculateHydraulicPenalty(line, design);
  
  // Cover penalty (maintain minimum cover)
  const coverPenalty = calculateCoverPenalty(line, constraints);
  
  // Grade change penalty (prefer uniform grades)
  const gradeChangePenalty = calculateGradeChangePenalty(line);
  
  return excavationCost + hydraulicPenalty + coverPenalty + gradeChangePenalty;
}
```

---

## Module 5: Design Validator

### Purpose
Validate designs against all engineering and constructability requirements.

### Validation Rules

```typescript
interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

async function validateDesign(
  design: Design,
  constraints: DesignConstraints
): Promise<ValidationResult> {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  
  // 1. Hydraulic validations
  for (const line of design.allLines) {
    // Check capacity
    if (line.flow > line.capacity) {
      errors.push({
        code: 'INSUFFICIENT_CAPACITY',
        line: line.id,
        message: `Pipe capacity (${line.capacity.toFixed(2)} cfs) insufficient for flow (${line.flow.toFixed(2)} cfs)`,
        suggestion: `Increase pipe size to ${findMinimumPipeSize(line.flow, line.grade, line.pipeType)}"`
      });
    }
    
    // Check velocity
    if (line.velocity < constraints.minVelocity) {
      warnings.push({
        code: 'LOW_VELOCITY',
        line: line.id,
        message: `Velocity (${line.velocity.toFixed(2)} ft/s) below minimum (${constraints.minVelocity} ft/s). Sedimentation risk.`,
      });
    }
    
    if (line.velocity > constraints.maxVelocity) {
      errors.push({
        code: 'HIGH_VELOCITY',
        line: line.id,
        message: `Velocity (${line.velocity.toFixed(2)} ft/s) exceeds maximum (${constraints.maxVelocity} ft/s). Erosion risk.`,
      });
    }
  }
  
  // 2. Grade validations
  for (const line of design.allLines) {
    if (line.grade < constraints.minGrade) {
      errors.push({
        code: 'GRADE_TOO_LOW',
        line: line.id,
        message: `Grade (${line.grade.toFixed(3)}%) below minimum (${constraints.minGrade}%)`,
      });
    }
    
    if (line.grade > constraints.maxGrade) {
      warnings.push({
        code: 'GRADE_HIGH',
        line: line.id,
        message: `Grade (${line.grade.toFixed(3)}%) above recommended maximum (${constraints.maxGrade}%)`,
      });
    }
    
    // Check for negative grades
    if (line.hasNegativeGrade()) {
      errors.push({
        code: 'NEGATIVE_GRADE',
        line: line.id,
        message: 'Line has sections with negative grade (uphill flow)',
        location: line.getNegativeGradeLocations(),
      });
    }
  }
  
  // 3. Cover validations
  for (const line of design.allLines) {
    const coverProfile = line.getCoverProfile();
    
    for (const point of coverProfile) {
      if (point.cover < constraints.minCover) {
        errors.push({
          code: 'INSUFFICIENT_COVER',
          line: line.id,
          station: point.station,
          message: `Cover (${point.cover.toFixed(2)} ft) below minimum (${constraints.minCover} ft)`,
        });
      }
      
      if (point.cover > constraints.maxCover) {
        warnings.push({
          code: 'EXCESSIVE_DEPTH',
          line: line.id,
          station: point.station,
          message: `Depth (${point.cover.toFixed(2)} ft) exceeds economical limit (${constraints.maxCover} ft)`,
        });
      }
    }
  }
  
  // 4. Connectivity validations
  const connectivity = analyzeConnectivity(design);
  
  if (connectivity.orphanLines.length > 0) {
    errors.push({
      code: 'ORPHAN_LINES',
      message: 'Design contains lines not connected to outlet',
      lines: connectivity.orphanLines,
    });
  }
  
  if (!connectivity.outletReachable) {
    errors.push({
      code: 'NO_OUTLET',
      message: 'Design has no valid outlet',
    });
  }
  
  // 5. Coverage validation
  const coverage = calculateCoverage(design);
  
  if (coverage.percentCovered < constraints.minCoverage) {
    warnings.push({
      code: 'LOW_COVERAGE',
      message: `Coverage (${coverage.percentCovered.toFixed(1)}%) below target (${constraints.minCoverage}%)`,
      underdrainedAreas: coverage.underdrainedAreas,
    });
  }
  
  // 6. Spacing validation
  const spacing = analyzeSpacing(design);
  
  for (const area of spacing.tightlySpacedAreas) {
    warnings.push({
      code: 'TIGHT_SPACING',
      message: `Spacing (${area.spacing.toFixed(1)} ft) tighter than necessary`,
      area: area.polygon,
    });
  }
  
  for (const area of spacing.widelySpacedAreas) {
    warnings.push({
      code: 'WIDE_SPACING',
      message: `Spacing (${area.spacing.toFixed(1)} ft) exceeds recommended for soil type`,
      area: area.polygon,
    });
  }
  
  // 7. Structure validation
  validateStructures(design, constraints, errors, warnings);
  
  // 8. Obstruction validation
  validateObstructions(design, constraints, errors, warnings);
  
  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}
```

---

## Module 6: Cost Estimator

### Purpose
Provide accurate cost estimates for designs.

### Cost Model

```typescript
interface CostEstimate {
  materials: MaterialCosts;
  labor: LaborCosts;
  equipment: EquipmentCosts;
  subtotal: number;
  contingency: number;
  total: number;
  breakdown: CostBreakdown;
}

function estimateCosts(
  design: Design,
  pricing: PricingData
): CostEstimate {
  
  // Materials
  const materials = calculateMaterialCosts(design, pricing);
  
  // Labor
  const labor = calculateLaborCosts(design, pricing);
  
  // Equipment
  const equipment = calculateEquipmentCosts(design, pricing);
  
  const subtotal = materials.total + labor.total + equipment.total;
  const contingency = subtotal * pricing.contingencyPercent;
  
  return {
    materials,
    labor,
    equipment,
    subtotal,
    contingency,
    total: subtotal + contingency,
    breakdown: generateBreakdown(design, materials, labor, equipment),
  };
}

function calculateMaterialCosts(design: Design, pricing: PricingData): MaterialCosts {
  const pipe: PipeCost[] = [];
  const fittings: FittingCost[] = [];
  const structures: StructureCost[] = [];
  
  // Aggregate pipe by size
  const pipeBySize = new Map<number, number>();
  
  for (const line of design.allLines) {
    const size = line.pipeSize;
    const current = pipeBySize.get(size) || 0;
    pipeBySize.set(size, current + line.length);
  }
  
  for (const [size, length] of pipeBySize) {
    const unitPrice = pricing.getPipePrice(size, design.pipeType);
    pipe.push({
      size: `${size}"`,
      length: Math.ceil(length),
      unitPrice,
      total: Math.ceil(length) * unitPrice,
    });
  }
  
  // Count fittings
  const fittingCounts = countFittings(design);
  
  for (const [type, count] of Object.entries(fittingCounts)) {
    const unitPrice = pricing.getFittingPrice(type);
    fittings.push({
      type,
      quantity: count,
      unitPrice,
      total: count * unitPrice,
    });
  }
  
  // Structures
  for (const structure of design.structures) {
    const unitPrice = pricing.getStructurePrice(structure.type, structure.size);
    structures.push({
      type: structure.type,
      size: structure.size,
      quantity: 1,
      unitPrice,
      total: unitPrice,
    });
  }
  
  return {
    pipe,
    fittings,
    structures,
    total: sum(pipe.map(p => p.total)) + 
           sum(fittings.map(f => f.total)) + 
           sum(structures.map(s => s.total)),
  };
}

function calculateLaborCosts(design: Design, pricing: PricingData): LaborCosts {
  // Estimate labor hours based on quantities
  const installationHours = design.totalLength / pricing.installationRate; // ft/hour
  const surveyHours = design.field.acres * pricing.surveyRatePerAcre;
  
  return {
    installation: {
      hours: installationHours,
      rate: pricing.laborRate,
      total: installationHours * pricing.laborRate,
    },
    survey: {
      hours: surveyHours,
      rate: pricing.surveyLaborRate,
      total: surveyHours * pricing.surveyLaborRate,
    },
    total: installationHours * pricing.laborRate + surveyHours * pricing.surveyLaborRate,
  };
}
```

---

## API Reference

### Design Generation Endpoint

```typescript
POST /api/v1/designs/generate

Request:
{
  fieldId: string;
  surveyId: string;
  outlet: {
    latitude: number;
    longitude: number;
    elevation: number;
  };
  parameters: {
    drainageCoefficient: number;  // inches/day
    targetSpacing: number | 'auto';  // feet or automatic
    minCover: number;  // feet
    maxCover: number;  // feet
    minGrade: number;  // percent
    maxGrade: number;  // percent
    pipeType: 'corrugated_pe' | 'smooth_hdpe' | 'pvc';
    lateralSize: number;  // minimum lateral size (inches)
    patterns: ('parallel' | 'herringbone' | 'contour' | 'ai_optimized')[];
  };
  options: {
    maxDesigns: number;  // Maximum designs to return
    optimizationLevel: 'quick' | 'standard' | 'thorough';
    includeCostEstimate: boolean;
  };
}

Response:
{
  designs: DesignOption[];
  generationTime: number;
  terrainAnalysis: TerrainAnalysisSummary;
}
```

---

## Performance Targets

| Operation | Target Time | Max Memory |
|-----------|-------------|------------|
| Terrain analysis (40 acres) | < 2 seconds | 200 MB |
| Pattern generation | < 5 seconds | 100 MB |
| Pipe sizing | < 1 second | 50 MB |
| Grade optimization | < 10 seconds | 100 MB |
| Full design generation | < 30 seconds | 500 MB |
| Cost estimation | < 1 second | 50 MB |

---

## Testing Requirements

1. **Unit tests** for all hydraulic calculations against NRCS published values
2. **Integration tests** for complete design pipelines
3. **Benchmark tests** for performance regression
4. **Golden tests** for AI-generated designs on reference fields
5. **Fuzz testing** for edge cases in terrain analysis
