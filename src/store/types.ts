// Core data types for TileMaster Pro prototype

export interface Client {
  id: string;
  name: string;
  contactName?: string;
  email?: string;
  phone?: string;
  city?: string;
  state?: string;
  createdAt: string;
}

export interface Farm {
  id: string;
  clientId: string;
  name: string;
  county?: string;
  state?: string;
  createdAt: string;
}

export interface Field {
  id: string;
  farmId: string;
  name: string;
  acreage?: number;
  soilType?: string;
  legalDescription?: string;
  createdAt: string;
}

export interface SurveyPoint {
  id: string;
  projectId: string;
  pointNumber: number;
  longitude: number;
  latitude: number;
  elevation: number; // feet
  pointType: 'GROUND' | 'STRUCTURE' | 'OUTLET' | 'OBSTACLE';
  description?: string;
}

export interface TileVertex {
  id: string;
  longitude: number;
  latitude: number;
  groundElevation: number;
  invertElevation: number;
  station: number; // distance from start in feet
}

export interface TileLine {
  id: string;
  projectId: string;
  name: string;
  lineType: 'mainline' | 'lateral';
  parentId?: string; // for laterals, references mainline
  pipeSize: number; // inches
  pipeType: 'corrugatedPE' | 'smoothHDPE' | 'smoothPVC';
  vertices: TileVertex[];
  drainageArea?: number; // acres
  flowCapacity?: number; // cfs
  createdAt: string;
}

export interface Structure {
  id: string;
  projectId: string;
  name: string;
  structureType: 'outlet' | 'junction' | 'inlet' | 'cleanout';
  longitude: number;
  latitude: number;
  rimElevation: number;
  invertElevation: number;
  connectedLineIds: string[];
}

export interface Project {
  id: string;
  fieldId: string;
  name: string;
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED';
  drainageCoef: number; // inches/day
  targetSpacing: number; // feet
  targetDepth: number; // feet
  minGrade: number; // percent
  maxGrade: number; // percent
  pipeType: 'corrugatedPE' | 'smoothHDPE' | 'smoothPVC';
  surveyPoints: SurveyPoint[];
  tileLines: TileLine[];
  structures: Structure[];
  createdAt: string;
}

export interface AppData {
  clients: Client[];
  farms: Farm[];
  fields: Field[];
  projects: Project[];
}

// Design analysis types
export interface DesignSummary {
  totalMainlineLength: number;
  totalLateralLength: number;
  totalLength: number;
  mainlineCount: number;
  lateralCount: number;
  avgSpacing: number;
  avgDepth: number;
  maxVelocity: number;
  minVelocity: number;
  totalExcavation: number; // cubic yards
  pipeMaterials: Array<{ size: number; length: number; type: string }>;
  estimatedCost: number;
}

export interface ProfilePoint {
  station: number;
  groundElevation: number;
  invertElevation: number;
  coverDepth: number;
  pipeSize: number;
}
