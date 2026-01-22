# TileMaster Pro: AI-Powered Agricultural Tile Drainage Design System

## Project Overview

Build a comprehensive, production-ready agricultural tile drainage design application that provides all functionality of Trimble WM Subsurface while being more intuitive, AI-enhanced, and cost-optimized. The system should serve agricultural drainage contractors, farmers, and engineers who design and install subsurface drainage systems.

---

## Core Product Requirements

### 1. Multi-Tenant Data Architecture

#### Hierarchy Structure
```
Organization (Contractor/Company)
├── Clients (Landowners/Farmers)
│   ├── Farms
│   │   ├── Fields
│   │   │   ├── Surveys
│   │   │   ├── Designs
│   │   │   ├── As-Built Records
│   │   │   └── Maintenance Logs
```

#### Data Management Requirements
- Full CRUD operations at each hierarchy level
- Role-based access control (Admin, Designer, Field Crew, View-Only)
- Data import/export at any level
- Archival and soft-delete functionality
- Audit logging for all changes
- Multi-user collaboration with conflict resolution
- Offline capability with sync

---

### 2. Survey Data Management

#### Import Formats (Must Support All)
- **GPS/GNSS Data**
  - Trimble (.jxl, .job, .dc)
  - Topcon (.xml, .gc3)
  - Leica (.xml, .fld)
  - Generic NMEA sentences
  - RTK corrected positions
  
- **Point Cloud / LiDAR**
  - LAS/LAZ files
  - Drone photogrammetry outputs
  - TIN surfaces
  
- **CAD/GIS**
  - DXF/DWG (AutoCAD)
  - Shapefile (.shp)
  - GeoJSON
  - KML/KMZ
  - GeoTIFF (elevation rasters)
  
- **Spreadsheet**
  - CSV with coordinates
  - Excel with named columns
  - Custom delimiter files

#### Survey Point Types
```typescript
interface SurveyPoint {
  id: string;
  latitude: number;          // WGS84
  longitude: number;         // WGS84
  elevation: number;         // Meters, orthometric height
  geoidHeight?: number;      // For ellipsoid to orthometric conversion
  horizontalAccuracy: number; // Meters
  verticalAccuracy: number;   // Meters
  timestamp: Date;
  pointType: PointType;
  code?: string;             // Field code
  description?: string;
  attributes: Record<string, any>;
}

enum PointType {
  GROUND_SHOT = 'ground_shot',
  OUTLET = 'outlet',
  INLET = 'inlet', 
  OBSTRUCTION = 'obstruction',
  WATERWAY = 'waterway',
  TILE_EXISTING = 'tile_existing',
  STRUCTURE = 'structure',
  BOUNDARY = 'boundary',
  WETLAND = 'wetland',
  UTILITY = 'utility',
  ROAD = 'road',
  DITCH = 'ditch',
  CONTROL_POINT = 'control_point'
}
```

#### Coordinate System Handling
- Support all common coordinate reference systems (EPSG codes)
- Automatic datum transformations
- Geoid models for orthometric height (GEOID18, GEOID12B, EGM2008, EGM96)
- Local coordinate system definition
- Project coordinate system with automatic reprojection
- Display units configuration (feet/meters, decimal degrees/DMS)

---

### 3. Terrain Modeling Engine

#### Surface Generation
```typescript
interface TerrainModel {
  // TIN (Triangulated Irregular Network) generation
  generateTIN(points: SurveyPoint[], options: TINOptions): TINSurface;
  
  // Contour generation
  generateContours(surface: TINSurface, interval: number): ContourSet;
  
  // Grid/Raster generation
  generateDEM(surface: TINSurface, resolution: number): RasterDEM;
  
  // Breakline enforcement
  enforceBreaklines(surface: TINSurface, breaklines: Polyline[]): TINSurface;
  
  // Surface smoothing
  smoothSurface(surface: TINSurface, method: SmoothMethod): TINSurface;
}

interface TINOptions {
  boundaryMethod: 'convex_hull' | 'concave_hull' | 'alpha_shape' | 'custom';
  maxEdgeLength?: number;
  interpolationMethod: 'linear' | 'natural_neighbor' | 'idw' | 'kriging';
  excludeOutliers: boolean;
  outlierThreshold?: number; // Standard deviations
}
```

#### Hydrological Analysis
- Flow direction calculation (D8, D-Infinity)
- Flow accumulation
- Watershed delineation
- Depression filling
- Stream/channel identification
- Ponding area detection
- Natural drainage pattern analysis

---

### 4. Tile Design Engine (Core Engineering)

#### Hydraulic Calculations

##### Manning's Equation for Pipe Flow
```
Q = (1/n) * A * R^(2/3) * S^(1/2)

Where:
- Q = Flow rate (m³/s or cfs)
- n = Manning's roughness coefficient
- A = Cross-sectional flow area
- R = Hydraulic radius (A/P)
- P = Wetted perimeter
- S = Slope (m/m or ft/ft)
```

##### Drainage Coefficient
```typescript
interface DrainageCoefficient {
  // Regional standards
  getRecommendedDC(
    soilType: SoilType,
    cropType: CropType,
    climate: ClimateZone,
    drainageGoal: DrainageGoal
  ): number; // inches/day or mm/day
  
  // Common values:
  // - General crops: 3/8" to 1/2" per day
  // - High-value crops: 1/2" to 3/4" per day  
  // - Organic soils: 1/2" to 1" per day
}
```

##### Pipe Sizing Formula
```typescript
function calculatePipeSize(params: {
  drainageArea: number;      // acres or hectares
  drainageCoeff: number;     // in/day or mm/day
  slope: number;             // percent or decimal
  manningN: number;          // roughness coefficient
  maxVelocity?: number;      // ft/s or m/s (scouring limit)
  minVelocity?: number;      // ft/s or m/s (sedimentation limit)
}): PipeSizeResult {
  
  // Calculate required flow
  // Q (cfs) = DC (in/day) × Area (acres) / 23.8
  const flowRequired = params.drainageCoeff * params.drainageArea / 23.8;
  
  // Iterate pipe sizes to find minimum that handles flow
  // Check velocity constraints
  // Return optimal size with safety factor
}
```

##### Manning's n Values (Built-in Database)
```typescript
const manningCoefficients = {
  corrugatedPE: {
    '4"': 0.015,
    '6"': 0.015,
    '8"': 0.014,
    '10"': 0.013,
    '12"': 0.012,
    '15"': 0.012,
    '18"': 0.011,
    '24"': 0.010,
  },
  smoothPVC: 0.009,
  smoothHDPE: 0.009,
  concrete: 0.013,
  corrugatedMetal: 0.024,
  clay: 0.013,
};
```

#### Tile Spacing Calculations

##### Hooghoudt Equation
```
S = √((8 * K * d * (H - h) + 4 * K * (H - h)²) / q)

Where:
- S = Drain spacing (m)
- K = Hydraulic conductivity (m/day)
- d = Equivalent depth to impermeable layer
- H = Water table height midway between drains
- h = Water table height at drain
- q = Drainage rate (m/day)
```

##### Equivalent Depth (d) Calculation
```typescript
function calculateEquivalentDepth(
  actualDepth: number,      // to impermeable layer
  drainRadius: number,
  drainSpacing: number
): number {
  // Hooghoudt's equivalent depth formula
  // Accounts for convergence near drains
  
  const d = actualDepth / (
    1 + (actualDepth / drainSpacing) * 
    (8 / Math.PI) * 
    Math.log(actualDepth / drainRadius)
  );
  
  return d;
}
```

##### Ernst Equation (Layered Soils)
```typescript
function ernstSpacing(layers: SoilLayer[]): number {
  // For stratified soils with different K values
  // Accounts for horizontal and vertical conductivity
}
```

#### Grade Design

##### Minimum/Maximum Grades
```typescript
const gradeConstraints = {
  minimum: {
    laterals: 0.1,      // 0.1% minimum for flow
    mains: 0.05,        // Can be lower for larger pipes
  },
  maximum: {
    standard: 2.0,      // 2% standard maximum
    withVelocityCheck: 5.0, // Higher allowed if velocity OK
  },
  optimal: {
    laterals: 0.2,      // 0.2% optimal for laterals
    mains: 0.1,         // 0.1% optimal for mains
  }
};
```

##### Grade Calculation Along Tile Run
```typescript
interface GradeCalculation {
  startStation: number;
  endStation: number;
  startElevation: number;  // Invert elevation
  endElevation: number;
  grade: number;           // Percent
  length: number;
  
  // For variable grade designs
  gradeBreaks?: GradeBreak[];
}

function calculateTileInverts(
  surfaceProfile: ElevationProfile,
  startDepth: number,        // At outlet
  minCover: number,          // Minimum soil cover
  maxCover: number,          // Maximum economical depth  
  gradeConstraints: GradeConstraints
): InvertProfile {
  // Algorithm to optimize grade while maintaining cover
}
```

#### Cut/Fill Calculations

```typescript
interface CutVolume {
  station: number;
  groundElevation: number;
  invertElevation: number;
  pipeOD: number;
  trenchWidth: number;
  bedding: number;
  cutDepth: number;         // Ground to bottom of trench
  
  // Cross-sectional area
  calculateCrossSection(): number;
}

function calculateTotalExcavation(
  tileRun: TileRun,
  trenchProfile: TrenchProfile
): ExcavationSummary {
  // Integrate cut volumes along entire run
  // Account for pipe displacement
  // Consider bedding material
  // Calculate spoil volume
}
```

---

### 5. AI-Powered Design Generation

#### Automatic Design Algorithm

```typescript
interface AIDesignEngine {
  generateDesigns(params: DesignParameters): DesignOption[];
}

interface DesignParameters {
  field: Field;
  terrain: TerrainModel;
  outlet: OutletLocation;
  
  // Constraints
  constraints: {
    minCover: number;
    maxCover: number;
    minGrade: number;
    maxGrade: number;
    maxLateralLength: number;
    
    // Obstacles to avoid
    obstacles: Obstacle[];
    
    // Wetlands/no-drain zones
    exclusionZones: Polygon[];
    
    // Existing infrastructure
    existingTile: TileLine[];
    utilities: Utility[];
  };
  
  // Design preferences
  preferences: {
    pattern: 'parallel' | 'herringbone' | 'random' | 'contour' | 'ai_optimized';
    targetSpacing: number | 'calculate_from_soil';
    mainlineStrategy: 'shortest' | 'follow_low' | 'minimize_depth';
    
    // Cost weights for optimization
    costWeights: {
      pipeLength: number;
      excavation: number;
      fittings: number;
      structures: number;
    };
  };
  
  // Soil data
  soil: {
    type: SoilType;
    hydraulicConductivity: number;
    depthToRestrictiveLayer: number;
    layers?: SoilLayer[];
  };
  
  // Drainage requirements
  drainage: {
    coefficient: number;
    waterTableTarget: number;
  };
}
```

#### Design Generation Steps

```typescript
async function generateOptimalDesigns(params: DesignParameters): Promise<DesignOption[]> {
  
  // 1. Analyze terrain
  const terrainAnalysis = await analyzeTerrain(params.terrain);
  // - Identify natural drainage paths
  // - Find low points (potential wet spots)
  // - Calculate slope directions
  // - Identify ridges and valleys
  
  // 2. Determine drainage requirements
  const drainageReqs = calculateDrainageRequirements(
    params.soil,
    params.drainage,
    terrainAnalysis
  );
  // - Calculate optimal spacing
  // - Determine pipe sizes needed
  // - Account for soil variability
  
  // 3. Generate main line options
  const mainOptions = generateMainlineOptions(
    params.outlet,
    terrainAnalysis,
    params.constraints
  );
  // - Route from outlet following terrain
  // - Consider multiple main configurations
  // - Optimize for grade and depth
  
  // 4. Generate lateral patterns for each main
  const designs: DesignOption[] = [];
  
  for (const main of mainOptions) {
    // Generate different pattern options
    const patterns = [
      generateParallelPattern(main, params),
      generateHerringbonePattern(main, params),
      generateContourPattern(main, params),
      generateAIOptimizedPattern(main, params),
    ];
    
    for (const pattern of patterns) {
      // 5. Size all pipes
      const sizedDesign = sizePipes(pattern, drainageReqs);
      
      // 6. Optimize grades
      const gradedDesign = optimizeGrades(sizedDesign, params.constraints);
      
      // 7. Add structures
      const structuredDesign = addStructures(gradedDesign);
      
      // 8. Calculate costs
      const costedDesign = calculateCosts(structuredDesign, params.preferences.costWeights);
      
      // 9. Validate design
      const validated = validateDesign(costedDesign, params.constraints);
      
      if (validated.isValid) {
        designs.push(validated.design);
      }
    }
  }
  
  // 10. Rank and return top options
  return rankDesigns(designs, params.preferences);
}
```

#### AI Optimization Features

```typescript
interface AIOptimizationFeatures {
  // Machine learning for pattern recognition
  learnFromHistoricalDesigns(designs: CompletedDesign[]): void;
  
  // Genetic algorithm for layout optimization
  evolveOptimalLayout(
    initialPopulation: Design[],
    fitnessFunction: (d: Design) => number,
    generations: number
  ): Design;
  
  // Cost optimization
  minimizeCost(design: Design, constraints: Constraints): Design;
  
  // Performance prediction
  predictDrainagePerformance(design: Design, soil: SoilData): PerformancePrediction;
  
  // Identify problem areas
  identifyPotentialIssues(design: Design, terrain: TerrainModel): Issue[];
  
  // Suggest improvements
  suggestImprovements(design: Design): Improvement[];
}
```

#### Design Output Options

For each generated design, provide:

```typescript
interface DesignOption {
  id: string;
  name: string;
  description: string;
  
  // Design geometry
  mains: TileLine[];
  laterals: TileLine[];
  structures: Structure[];
  
  // Summary statistics
  summary: {
    totalLength: number;
    mainLength: number;
    lateralLength: number;
    
    // By pipe size
    lengthBySize: Record<string, number>;
    
    // Coverage
    areaServed: number;
    percentCoverage: number;
    averageSpacing: number;
    
    // Depths
    averageDepth: number;
    minDepth: number;
    maxDepth: number;
    
    // Structures
    structureCount: Record<string, number>;
  };
  
  // Cost estimate
  cost: {
    materials: MaterialCost;
    labor: LaborCost;
    equipment: EquipmentCost;
    total: number;
    costPerAcre: number;
  };
  
  // Performance metrics
  performance: {
    drainageCapacity: number;
    estimatedWaterTableDrop: number;
    drainageTime: number; // Hours to drain
    
    // Risk areas
    potentialWetSpots: Polygon[];
    underdrainedAreas: Polygon[];
  };
  
  // Pros/cons
  advantages: string[];
  disadvantages: string[];
  
  // Comparison rank
  rank: number;
  score: number;
}
```

---

### 6. Material & Cost Estimation

#### Material Database

```typescript
interface MaterialDatabase {
  // Pipe products
  pipes: {
    id: string;
    manufacturer: string;
    type: 'corrugated_pe' | 'smooth_hdpe' | 'pvc' | 'concrete';
    nominalSize: number;
    innerDiameter: number;
    outerDiameter: number;
    lengthPerCoil: number;     // For flexible pipe
    lengthPerSection: number;  // For rigid pipe
    manningN: number;
    maxDepth: number;          // Structural rating
    perforation?: 'none' | 'standard' | 'sock';
    costPerFoot: number;
  }[];
  
  // Fittings
  fittings: {
    id: string;
    type: 'tee' | 'wye' | 'elbow' | 'reducer' | 'coupling' | 'cap';
    sizes: number[];           // Compatible pipe sizes
    material: string;
    cost: number;
  }[];
  
  // Structures
  structures: {
    id: string;
    type: 'surface_inlet' | 'junction_box' | 'outlet' | 'control_structure';
    sizes: number[];
    material: string;
    description: string;
    cost: number;
  }[];
  
  // Filter/envelope material
  filterMaterials: {
    type: 'gravel' | 'geotextile' | 'sock';
    costPerUnit: number;
    unit: string;
  }[];
}
```

#### Cost Calculation

```typescript
interface CostEstimate {
  // Materials
  materials: {
    pipe: {
      items: { size: string; length: number; unitCost: number; total: number }[];
      subtotal: number;
    };
    fittings: {
      items: { type: string; quantity: number; unitCost: number; total: number }[];
      subtotal: number;
    };
    structures: {
      items: { type: string; quantity: number; unitCost: number; total: number }[];
      subtotal: number;
    };
    filter: {
      type: string;
      quantity: number;
      unitCost: number;
      total: number;
    };
    materialTotal: number;
  };
  
  // Labor
  labor: {
    installation: {
      hours: number;
      rate: number;
      total: number;
    };
    survey: {
      hours: number;
      rate: number;
      total: number;
    };
    laborTotal: number;
  };
  
  // Equipment
  equipment: {
    trencher: { hours: number; rate: number; total: number };
    excavator: { hours: number; rate: number; total: number };
    other: { description: string; cost: number }[];
    equipmentTotal: number;
  };
  
  // Summary
  subtotal: number;
  contingency: number;        // Percentage
  contingencyAmount: number;
  grandTotal: number;
  
  // Metrics
  costPerAcre: number;
  costPerFoot: number;
}
```

---

### 7. Interactive Map Interface

#### Map Requirements

```typescript
interface MapInterface {
  // Base layers
  baseLayers: {
    satellite: boolean;       // High-res aerial imagery
    topographic: boolean;     // USGS topo maps
    street: boolean;          // Road/address layer
    soil: boolean;            // SSURGO soil data overlay
    lidar: boolean;           // LiDAR hillshade
    custom: CustomLayer[];    // User-uploaded layers
  };
  
  // Survey data display
  surveyDisplay: {
    showPoints: boolean;
    pointSymbology: SymbologyRules;
    showLabels: boolean;
    labelFields: string[];
    
    // Elevation visualization
    contours: {
      show: boolean;
      interval: number;
      indexInterval: number;
      style: ContourStyle;
    };
    
    colorRamp: {
      show: boolean;
      type: 'elevation' | 'slope' | 'aspect' | 'flow_accumulation';
      palette: ColorPalette;
    };
    
    // 3D visualization
    enable3D: boolean;
    exaggeration: number;
  };
  
  // Design display
  designDisplay: {
    // Tile lines
    showTileLines: boolean;
    colorBy: 'size' | 'type' | 'grade' | 'depth' | 'custom';
    showDirectionArrows: boolean;
    
    // Profile view
    showProfileOnHover: boolean;
    
    // Structures
    showStructures: boolean;
    structureSymbols: StructureSymbology;
    
    // Coverage visualization
    showDrainageArea: boolean;
    showSpacingZones: boolean;
    highlightProblemAreas: boolean;
  };
  
  // Drawing tools
  drawingTools: {
    point: boolean;
    line: boolean;
    polygon: boolean;
    measure: boolean;
    
    // Tile design tools
    drawTileLine: (options: TileDrawOptions) => void;
    drawMainline: (options: MainDrawOptions) => void;
    markOutlet: () => void;
    defineExclusionZone: () => void;
    markObstacle: () => void;
  };
  
  // Selection & editing
  selection: {
    selectByClick: boolean;
    selectByBox: boolean;
    selectByPolygon: boolean;
    multiSelect: boolean;
    
    // Edit operations
    moveSelected: () => void;
    deleteSelected: () => void;
    editAttributes: () => void;
    
    // Tile-specific edits
    adjustGrade: () => void;
    resizePipe: () => void;
    splitLine: () => void;
    joinLines: () => void;
  };
  
  // Measurement tools
  measurements: {
    distance: () => void;
    area: () => void;
    elevation: () => void;      // Point elevation query
    profile: () => void;        // Elevation profile along line
    slope: () => void;          // Slope between two points
    cutDepth: () => void;       // Depth from surface to design
  };
}
```

#### Profile View

```typescript
interface ProfileView {
  // Display along selected tile line
  showProfile(tileLine: TileLine): void;
  
  // Profile elements
  elements: {
    groundSurface: boolean;
    tileInvert: boolean;
    waterSurface?: boolean;    // If hydraulic analysis run
    
    // Grade info
    gradeLabels: boolean;
    gradeBreaks: boolean;
    
    // Depth info
    depthAnnotations: boolean;
    minCoverLine: boolean;
    maxCoverLine: boolean;
    
    // Stations
    stationLabels: boolean;
    stationInterval: number;
    
    // Structures
    structureDetails: boolean;
  };
  
  // Interactivity
  editInProfile: boolean;      // Allow grade edits in profile view
  snapToSurface: boolean;      // Snap edits to maintain min cover
}
```

---

### 8. Output & Export

#### Report Generation

```typescript
interface ReportGenerator {
  generateDesignReport(design: Design): PDFReport;
  generateCostEstimate(design: Design): ExcelReport;
  generateMaterialList(design: Design): MaterialList;
  generateStakingReport(design: Design): StakingReport;
  generateAsBuiltReport(design: Design, asBuilt: AsBuiltData): AsBuiltReport;
}

interface PDFReport {
  sections: {
    coverPage: boolean;
    projectSummary: boolean;
    fieldMap: boolean;
    designStatistics: boolean;
    hydraulicAnalysis: boolean;
    materialQuantities: boolean;
    costEstimate: boolean;
    tileSchedule: boolean;      // Table of all tile runs
    profileSheets: boolean;     // Profile for each main
    notes: boolean;
  };
  
  // Customization
  logo: Buffer;
  companyInfo: CompanyInfo;
  footer: string;
}
```

#### Machine Control Export

```typescript
interface MachineControlExport {
  // Trimble machine control
  exportTrimble(design: Design): {
    svd: Buffer;              // Surface data
    vce: Buffer;              // Design data
    alignments: Buffer;       // Tile alignments
  };
  
  // Topcon machine control
  exportTopcon(design: Design): {
    tn3: Buffer;
    xml: Buffer;
  };
  
  // Generic formats
  exportLandXML(design: Design): Buffer;
  exportIFC(design: Design): Buffer;        // BIM format
  
  // GPS staking
  exportStakingPoints(design: Design): {
    csv: Buffer;
    shapefile: Buffer;
  };
}
```

#### CAD Export

```typescript
interface CADExport {
  exportDXF(design: Design, options: DXFOptions): Buffer;
  exportDWG(design: Design, options: DWGOptions): Buffer;
  
  options: {
    layers: LayerMapping;        // Map elements to CAD layers
    scale: number;
    includeAnnotations: boolean;
    include3D: boolean;
    coordinateSystem: string;
  };
}
```

---

### 9. As-Built & Maintenance

#### As-Built Recording

```typescript
interface AsBuiltSystem {
  // Record actual installation
  recordAsBuilt(
    designLine: TileLine,
    actualPoints: GPSPoint[],
    actualDepths: number[],
    pipeUsed: string,
    installDate: Date,
    installer: string,
    notes: string
  ): AsBuiltRecord;
  
  // Compare to design
  compareToDesign(asBuilt: AsBuiltRecord, design: Design): ComparisonReport;
  
  // Generate as-built drawings
  generateAsBuiltDrawings(asBuilt: AsBuiltRecord[]): CADExport;
}
```

#### Maintenance Tracking

```typescript
interface MaintenanceSystem {
  // Log maintenance activities
  logMaintenance(
    field: Field,
    date: Date,
    type: 'inspection' | 'cleaning' | 'repair' | 'camera',
    location: GPSPoint,
    description: string,
    findings: string,
    attachments: File[]
  ): MaintenanceRecord;
  
  // Schedule reminders
  scheduleReminder(field: Field, interval: Duration): void;
  
  // Performance tracking
  trackPerformance(
    field: Field,
    observation: 'good_drainage' | 'ponding' | 'outlet_flow' | 'no_flow'
  ): void;
  
  // Generate maintenance report
  generateMaintenanceHistory(field: Field): MaintenanceReport;
}
```

---

### 10. Technical Specifications

#### Performance Requirements
- Handle 10,000+ survey points per field
- Generate designs in under 30 seconds
- Smooth map interaction at 60fps
- Support offline operation
- Sync data in background

#### Technology Stack Recommendations
```
Frontend:
- React + TypeScript
- MapLibre GL JS or Mapbox GL JS for mapping
- Deck.gl for advanced visualization
- TurfJS for geometric operations
- Three.js for 3D visualization
- D3.js for charts/profiles

Backend:
- Node.js + TypeScript or Python + FastAPI
- PostgreSQL + PostGIS for spatial data
- Redis for caching
- GDAL for coordinate transforms

Mobile:
- React Native or Flutter
- Offline-first architecture
- Background GPS logging

AI/ML:
- TensorFlow or PyTorch for design optimization
- Scikit-learn for predictions
- Custom algorithms for hydraulics

Infrastructure:
- Docker containers
- Kubernetes for scaling
- AWS/GCP/Azure deployment
- CDN for map tiles
```

---

## Engineering Formulas Reference

### Complete Hydraulic Calculations

#### Full Pipe Flow (Manning's)
```
Q = (1.486/n) × A × R^(2/3) × S^(1/2)  [US units]
Q = (1/n) × A × R^(2/3) × S^(1/2)       [SI units]

For circular pipe flowing full:
A = π × D² / 4
R = D / 4
```

#### Partial Pipe Flow
```
Use Moody diagram or:
Q_partial / Q_full = f(y/D)

Where y = flow depth
Use hydraulic elements curves for circular pipes
```

#### Drainage Area Calculation
```
Area (acres) that can be drained by pipe:
A = (Q × 23.8) / DC

Where:
- Q = Pipe capacity (cfs)
- DC = Drainage coefficient (in/day)
- 23.8 = Conversion factor
```

#### Velocity Checks
```
V = Q / A

Minimum velocity: 0.5 ft/s (avoid sedimentation)
Maximum velocity: 5.0 ft/s (avoid erosion)

For corrugated pipe, max often 3.0-4.0 ft/s
```

### Spacing Calculations

#### Simplified Spacing (USDA)
```
S = K × √(D × (2H - D) / q)

Where:
- S = Spacing (ft)
- K = Soil factor (dimensionless)
- D = Drain depth below water table (ft)
- H = Maximum water table height (ft)
- q = Drainage requirement (ft/day)
```

#### Soil Hydraulic Conductivity
```
K values (in/hr):
- Sand: 2.0 - 6.0
- Sandy loam: 0.6 - 2.0
- Loam: 0.2 - 0.6
- Clay loam: 0.1 - 0.2
- Clay: < 0.1
```

### Grade Calculations

#### Grade Between Points
```
Grade (%) = (E1 - E2) / L × 100

Where:
- E1 = Upstream invert elevation
- E2 = Downstream invert elevation
- L = Horizontal distance
```

#### Invert Elevation
```
Invert = Ground_Elevation - Cover - Pipe_OD

Where cover is typically 2.5 - 4.0 ft (30" - 48")
```

### Pipe Sizing Table (Reference)

| Drainage Area (ac) | DC 3/8" | DC 1/2" | DC 3/4" |
|-------------------|---------|---------|---------|
| 4" pipe           | 6       | 4.5     | 3       |
| 5" pipe           | 11      | 8       | 5.5     |
| 6" pipe           | 18      | 13      | 9       |
| 8" pipe           | 40      | 30      | 20      |
| 10" pipe          | 75      | 56      | 37      |
| 12" pipe          | 120     | 90      | 60      |
| 15" pipe          | 210     | 157     | 105     |
| 18" pipe          | 335     | 250     | 168     |
| 24" pipe          | 700     | 525     | 350     |

*At 0.1% grade with corrugated PE pipe*

---

## Validation Checklist

Every design must pass these validations:

```typescript
const validationRules = [
  // Hydraulic checks
  'all_pipes_have_adequate_capacity',
  'velocities_within_limits',
  'no_hydraulic_grade_line_issues',
  
  // Grade checks
  'all_grades_above_minimum',
  'all_grades_below_maximum',
  'no_negative_grades',
  'grade_breaks_have_structures',
  
  // Cover checks
  'minimum_cover_maintained',
  'maximum_depth_not_exceeded',
  'cover_adequate_at_crossings',
  
  // Connectivity
  'all_laterals_connected_to_main',
  'outlet_accessible',
  'no_orphan_segments',
  
  // Spacing
  'spacing_meets_soil_requirements',
  'no_large_undrained_areas',
  
  // Structures
  'structures_at_grade_breaks',
  'structures_at_size_changes',
  'surface_inlets_at_low_points',
  
  // Constructability
  'no_utility_conflicts',
  'no_wetland_impacts',
  'access_available',
];
```

---

## User Interface Requirements

### Design Philosophy
- Clean, modern interface
- Minimize clicks for common operations
- Clear visual feedback
- Undo/redo for all operations
- Keyboard shortcuts for power users
- Touch-friendly for tablets
- Dark mode support

### Key Screens

1. **Dashboard**
   - Recent projects
   - Quick stats
   - Notifications
   - Quick actions

2. **Client/Farm/Field Browser**
   - Hierarchical navigation
   - Search and filter
   - Thumbnail maps
   - Quick actions

3. **Design Canvas**
   - Full-screen map
   - Floating tool panels
   - Collapsible sidebars
   - Context menus

4. **AI Design Wizard**
   - Step-by-step guidance
   - Real-time previews
   - Compare options side-by-side
   - Easy customization

5. **Report Generator**
   - Template selection
   - Preview before export
   - Batch generation
   - Custom branding

---

## Success Metrics

The application should achieve:

- **Usability**: 50% reduction in design time vs. manual methods
- **Accuracy**: All hydraulic calculations within 1% of NRCS standards
- **Reliability**: 99.9% uptime, offline capability
- **Performance**: Design generation < 30 seconds for typical fields
- **Cost Savings**: AI optimization saves 5-15% on material costs
- **User Satisfaction**: NPS > 50

---

This specification provides the complete requirements for building a professional-grade tile drainage design system. All engineering calculations must follow USDA-NRCS standards and state drainage guides.
