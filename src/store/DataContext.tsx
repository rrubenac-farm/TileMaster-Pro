import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { v4 as uuid } from 'uuid';
import type { AppData, Client, Farm, Field, Project, SurveyPoint, TileLine, Structure, TileVertex } from './types';

const STORAGE_KEY = 'tilemaster-data';

// Load initial data from localStorage or use defaults with demo data
function loadData(): AppData {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.error('Failed to load data:', e);
  }

  // Return demo data for first run
  return {
    clients: [
      {
        id: 'demo-client-1',
        name: 'Smith Farms',
        contactName: 'John Smith',
        email: 'john@smithfarms.com',
        phone: '515-555-0100',
        city: 'Ames',
        state: 'IA',
        createdAt: new Date().toISOString(),
      },
    ],
    farms: [
      {
        id: 'demo-farm-1',
        clientId: 'demo-client-1',
        name: 'North 40',
        county: 'Story',
        state: 'IA',
        createdAt: new Date().toISOString(),
      },
    ],
    fields: [
      {
        id: 'demo-field-1',
        farmId: 'demo-farm-1',
        name: 'Field A',
        acreage: 40.5,
        soilType: 'Clarion-Nicollet-Webster',
        legalDescription: 'NE 1/4 of Section 12, T84N, R24W',
        createdAt: new Date().toISOString(),
      },
    ],
    projects: [],
  };
}

interface DataContextType {
  data: AppData;

  // Client operations
  addClient: (client: Omit<Client, 'id' | 'createdAt'>) => Client;
  updateClient: (id: string, updates: Partial<Client>) => void;
  deleteClient: (id: string) => void;
  getClient: (id: string) => Client | undefined;

  // Farm operations
  addFarm: (farm: Omit<Farm, 'id' | 'createdAt'>) => Farm;
  updateFarm: (id: string, updates: Partial<Farm>) => void;
  deleteFarm: (id: string) => void;
  getFarm: (id: string) => Farm | undefined;
  getFarmsByClient: (clientId: string) => Farm[];

  // Field operations
  addField: (field: Omit<Field, 'id' | 'createdAt'>) => Field;
  updateField: (id: string, updates: Partial<Field>) => void;
  deleteField: (id: string) => void;
  getField: (id: string) => Field | undefined;
  getFieldsByFarm: (farmId: string) => Field[];

  // Project operations
  addProject: (project: Omit<Project, 'id' | 'createdAt' | 'surveyPoints' | 'tileLines' | 'structures'>) => Project;
  updateProject: (id: string, updates: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  getProject: (id: string) => Project | undefined;
  getProjectsByField: (fieldId: string) => Project[];

  // Survey point operations
  addSurveyPoint: (projectId: string, point: Omit<SurveyPoint, 'id' | 'projectId'>) => void;
  updateSurveyPoints: (projectId: string, points: SurveyPoint[]) => void;
  clearSurveyPoints: (projectId: string) => void;

  // Tile line operations
  addTileLine: (projectId: string, line: Omit<TileLine, 'id' | 'projectId' | 'createdAt'>) => TileLine;
  updateTileLine: (projectId: string, lineId: string, updates: Partial<TileLine>) => void;
  deleteTileLine: (projectId: string, lineId: string) => void;
  updateTileLines: (projectId: string, lines: TileLine[]) => void;

  // Structure operations
  addStructure: (projectId: string, structure: Omit<Structure, 'id' | 'projectId'>) => Structure;
  updateStructure: (projectId: string, structureId: string, updates: Partial<Structure>) => void;
  deleteStructure: (projectId: string, structureId: string) => void;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(loadData);

  // Persist to localStorage on changes
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  // Client operations
  const addClient = (client: Omit<Client, 'id' | 'createdAt'>): Client => {
    const newClient: Client = {
      ...client,
      id: uuid(),
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, clients: [...prev.clients, newClient] }));
    return newClient;
  };

  const updateClient = (id: string, updates: Partial<Client>) => {
    setData((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
  };

  const deleteClient = (id: string) => {
    setData((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== id),
      farms: prev.farms.filter((f) => f.clientId !== id),
      fields: prev.fields.filter((f) => {
        const farm = prev.farms.find((fm) => fm.id === f.farmId);
        return farm?.clientId !== id;
      }),
    }));
  };

  const getClient = (id: string) => data.clients.find((c) => c.id === id);

  // Farm operations
  const addFarm = (farm: Omit<Farm, 'id' | 'createdAt'>): Farm => {
    const newFarm: Farm = {
      ...farm,
      id: uuid(),
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, farms: [...prev.farms, newFarm] }));
    return newFarm;
  };

  const updateFarm = (id: string, updates: Partial<Farm>) => {
    setData((prev) => ({
      ...prev,
      farms: prev.farms.map((f) => (f.id === id ? { ...f, ...updates } : f)),
    }));
  };

  const deleteFarm = (id: string) => {
    setData((prev) => ({
      ...prev,
      farms: prev.farms.filter((f) => f.id !== id),
      fields: prev.fields.filter((f) => f.farmId !== id),
    }));
  };

  const getFarm = (id: string) => data.farms.find((f) => f.id === id);
  const getFarmsByClient = (clientId: string) => data.farms.filter((f) => f.clientId === clientId);

  // Field operations
  const addField = (field: Omit<Field, 'id' | 'createdAt'>): Field => {
    const newField: Field = {
      ...field,
      id: uuid(),
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, fields: [...prev.fields, newField] }));
    return newField;
  };

  const updateField = (id: string, updates: Partial<Field>) => {
    setData((prev) => ({
      ...prev,
      fields: prev.fields.map((f) => (f.id === id ? { ...f, ...updates } : f)),
    }));
  };

  const deleteField = (id: string) => {
    setData((prev) => ({
      ...prev,
      fields: prev.fields.filter((f) => f.id !== id),
      projects: prev.projects.filter((p) => p.fieldId !== id),
    }));
  };

  const getField = (id: string) => data.fields.find((f) => f.id === id);
  const getFieldsByFarm = (farmId: string) => data.fields.filter((f) => f.farmId === farmId);

  // Project operations
  const addProject = (project: Omit<Project, 'id' | 'createdAt' | 'surveyPoints' | 'tileLines' | 'structures'>): Project => {
    const newProject: Project = {
      ...project,
      id: uuid(),
      surveyPoints: [],
      tileLines: [],
      structures: [],
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, projects: [...prev.projects, newProject] }));
    return newProject;
  };

  const updateProject = (id: string, updates: Partial<Project>) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    }));
  };

  const deleteProject = (id: string) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== id),
    }));
  };

  const getProject = (id: string) => data.projects.find((p) => p.id === id);
  const getProjectsByField = (fieldId: string) => data.projects.filter((p) => p.fieldId === fieldId);

  // Survey point operations
  const addSurveyPoint = (projectId: string, point: Omit<SurveyPoint, 'id' | 'projectId'>) => {
    const newPoint: SurveyPoint = { ...point, id: uuid(), projectId };
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, surveyPoints: [...p.surveyPoints, newPoint] } : p
      ),
    }));
  };

  const updateSurveyPoints = (projectId: string, points: SurveyPoint[]) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, surveyPoints: points } : p)),
    }));
  };

  const clearSurveyPoints = (projectId: string) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, surveyPoints: [] } : p)),
    }));
  };

  // Tile line operations
  const addTileLine = (projectId: string, line: Omit<TileLine, 'id' | 'projectId' | 'createdAt'>): TileLine => {
    const newLine: TileLine = { ...line, id: uuid(), projectId, createdAt: new Date().toISOString() };
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, tileLines: [...p.tileLines, newLine] } : p
      ),
    }));
    return newLine;
  };

  const updateTileLine = (projectId: string, lineId: string, updates: Partial<TileLine>) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, tileLines: p.tileLines.map((l) => (l.id === lineId ? { ...l, ...updates } : l)) }
          : p
      ),
    }));
  };

  const deleteTileLine = (projectId: string, lineId: string) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              tileLines: p.tileLines.filter((l) => l.id !== lineId && l.parentId !== lineId),
            }
          : p
      ),
    }));
  };

  const updateTileLines = (projectId: string, lines: TileLine[]) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, tileLines: lines } : p)),
    }));
  };

  // Structure operations
  const addStructure = (projectId: string, structure: Omit<Structure, 'id' | 'projectId'>): Structure => {
    const newStructure: Structure = { ...structure, id: uuid(), projectId };
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, structures: [...p.structures, newStructure] } : p
      ),
    }));
    return newStructure;
  };

  const updateStructure = (projectId: string, structureId: string, updates: Partial<Structure>) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, structures: p.structures.map((s) => (s.id === structureId ? { ...s, ...updates } : s)) }
          : p
      ),
    }));
  };

  const deleteStructure = (projectId: string, structureId: string) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, structures: p.structures.filter((s) => s.id !== structureId) }
          : p
      ),
    }));
  };

  return (
    <DataContext.Provider
      value={{
        data,
        addClient, updateClient, deleteClient, getClient,
        addFarm, updateFarm, deleteFarm, getFarm, getFarmsByClient,
        addField, updateField, deleteField, getField, getFieldsByFarm,
        addProject, updateProject, deleteProject, getProject, getProjectsByField,
        addSurveyPoint, updateSurveyPoints, clearSurveyPoints,
        addTileLine, updateTileLine, deleteTileLine, updateTileLines,
        addStructure, updateStructure, deleteStructure,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within DataProvider');
  }
  return context;
}
