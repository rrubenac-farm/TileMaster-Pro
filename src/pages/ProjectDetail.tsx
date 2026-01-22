import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useData } from '../store/DataContext';
import { pipeCapacity, drainageFlow, recommendPipeSize, PIPE_SIZES, calculateGrade, calculateCover, getManningN } from '../utils/hydraulics';
import { delaunayTriangulation, generateContours, distanceFeet, interpolateElevation, destinationPoint, bearing } from '../utils/terrain';
import ProfileView from '../components/ProfileView';
import type { SurveyPoint, TileLine, TileVertex } from '../store/types';

type DrawMode = 'none' | 'mainline' | 'lateral' | 'outlet';
type ViewTab = 'design' | 'profile' | 'analysis' | 'import';

export default function ProjectDetail() {
  const { projectId } = useParams<{ projectId: string }>();
  const {
    getProject, getField, getFarm, getClient,
    updateSurveyPoints, addTileLine, updateTileLine, deleteTileLine,
    addStructure, updateProject
  } = useData();

  const project = getProject(projectId!);
  const field = project ? getField(project.fieldId) : null;
  const farm = field ? getFarm(field.farmId) : null;
  const client = farm ? getClient(farm.clientId) : null;

  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);

  const [activeTab, setActiveTab] = useState<ViewTab>('design');
  const [drawMode, setDrawMode] = useState<DrawMode>('none');
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [drawingVertices, setDrawingVertices] = useState<Array<{ lon: number; lat: number }>>([]);
  const [showContours, setShowContours] = useState(true);
  const [showTIN, setShowTIN] = useState(false);
  const [contourInterval, setContourInterval] = useState(1);

  // Import state
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');

  // Generate TIN and contours from survey points
  const { tin, contours, bounds } = useMemo(() => {
    if (!project || project.surveyPoints.length < 3) {
      return { tin: [], contours: [], bounds: null };
    }

    const points = project.surveyPoints.map((p) => ({
      x: p.longitude,
      y: p.latitude,
      z: p.elevation,
    }));

    const tin = delaunayTriangulation(points);

    const bounds = {
      minX: Math.min(...points.map((p) => p.x)),
      maxX: Math.max(...points.map((p) => p.x)),
      minY: Math.min(...points.map((p) => p.y)),
      maxY: Math.max(...points.map((p) => p.y)),
    };

    const contours = generateContours(tin, contourInterval, bounds);

    return { tin, contours, bounds };
  }, [project?.surveyPoints, contourInterval]);

  // Selected line
  const selectedLine = useMemo(() => {
    if (!selectedLineId || !project) return null;
    return project.tileLines.find((l) => l.id === selectedLineId) || null;
  }, [selectedLineId, project?.tileLines]);

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current || map.current) return;

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '&copy; OpenStreetMap',
          },
        },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
      center: [-93.6, 42.0],
      zoom: 15,
    });

    map.current.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.current.addControl(new maplibregl.ScaleControl({ unit: 'imperial' }), 'bottom-left');

    // Click handler for drawing
    map.current.on('click', (e) => {
      if (drawMode !== 'none') {
        setDrawingVertices((prev) => [...prev, { lon: e.lngLat.lng, lat: e.lngLat.lat }]);
      }
    });

    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Update map when data changes
  useEffect(() => {
    if (!map.current || !project) return;

    // Remove existing layers
    ['survey-points', 'contours', 'tin-edges', 'tile-lines', 'drawing-line', 'tile-vertices'].forEach((id) => {
      if (map.current!.getLayer(id)) map.current!.removeLayer(id);
      if (map.current!.getSource(id)) map.current!.removeSource(id);
    });

    // Survey points
    if (project.surveyPoints.length > 0) {
      map.current.addSource('survey-points', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: project.surveyPoints.map((p) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [p.longitude, p.latitude] },
            properties: { elevation: p.elevation, type: p.pointType, num: p.pointNumber },
          })),
        },
      });

      map.current.addLayer({
        id: 'survey-points',
        type: 'circle',
        source: 'survey-points',
        paint: {
          'circle-radius': 5,
          'circle-color': [
            'match', ['get', 'type'],
            'OUTLET', '#ef4444',
            'STRUCTURE', '#3b82f6',
            'OBSTACLE', '#f59e0b',
            '#22c55e'
          ],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#fff',
        },
      });

      // Fit to points
      const lngs = project.surveyPoints.map((p) => p.longitude);
      const lats = project.surveyPoints.map((p) => p.latitude);
      map.current.fitBounds(
        [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
        { padding: 50, maxZoom: 17 }
      );
    }

    // Contours
    if (showContours && contours.length > 0) {
      const contourFeatures = contours.map((c) => ({
        type: 'Feature' as const,
        geometry: {
          type: 'LineString' as const,
          coordinates: c.coordinates,
        },
        properties: { elevation: c.elevation },
      }));

      map.current.addSource('contours', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: contourFeatures },
      });

      map.current.addLayer({
        id: 'contours',
        type: 'line',
        source: 'contours',
        paint: {
          'line-color': '#8B4513',
          'line-width': 1,
          'line-opacity': 0.6,
        },
      });
    }

    // TIN edges
    if (showTIN && tin.length > 0) {
      const tinEdges: Array<[[number, number], [number, number]]> = [];
      for (const tri of tin) {
        tinEdges.push([[tri.p1.x, tri.p1.y], [tri.p2.x, tri.p2.y]]);
        tinEdges.push([[tri.p2.x, tri.p2.y], [tri.p3.x, tri.p3.y]]);
        tinEdges.push([[tri.p3.x, tri.p3.y], [tri.p1.x, tri.p1.y]]);
      }

      map.current.addSource('tin-edges', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: tinEdges.map((e) => ({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: e },
            properties: {},
          })),
        },
      });

      map.current.addLayer({
        id: 'tin-edges',
        type: 'line',
        source: 'tin-edges',
        paint: { 'line-color': '#999', 'line-width': 0.5, 'line-opacity': 0.4 },
      });
    }

    // Tile lines
    if (project.tileLines.length > 0) {
      const lineFeatures = project.tileLines.map((line) => ({
        type: 'Feature' as const,
        geometry: {
          type: 'LineString' as const,
          coordinates: line.vertices.map((v) => [v.longitude, v.latitude]),
        },
        properties: {
          id: line.id,
          name: line.name,
          type: line.lineType,
          size: line.pipeSize,
          selected: line.id === selectedLineId,
        },
      }));

      map.current.addSource('tile-lines', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: lineFeatures },
      });

      map.current.addLayer({
        id: 'tile-lines',
        type: 'line',
        source: 'tile-lines',
        paint: {
          'line-color': [
            'case',
            ['get', 'selected'], '#ef4444',
            ['==', ['get', 'type'], 'mainline'], '#2563eb',
            '#60a5fa'
          ],
          'line-width': [
            'case',
            ['get', 'selected'], 4,
            ['==', ['get', 'type'], 'mainline'], 3,
            2
          ],
        },
      });

      // Vertices
      const vertexFeatures = project.tileLines.flatMap((line) =>
        line.vertices.map((v) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [v.longitude, v.latitude] },
          properties: { lineId: line.id },
        }))
      );

      map.current.addSource('tile-vertices', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: vertexFeatures },
      });

      map.current.addLayer({
        id: 'tile-vertices',
        type: 'circle',
        source: 'tile-vertices',
        paint: {
          'circle-radius': 4,
          'circle-color': '#2563eb',
          'circle-stroke-width': 1,
          'circle-stroke-color': '#fff',
        },
      });

      // Click handler for line selection
      map.current.on('click', 'tile-lines', (e) => {
        if (e.features && e.features[0]) {
          setSelectedLineId(e.features[0].properties?.id || null);
          setDrawMode('none');
        }
      });
    }

    // Drawing preview
    if (drawingVertices.length > 0) {
      map.current.addSource('drawing-line', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: drawingVertices.map((v) => [v.lon, v.lat]),
          },
          properties: {},
        },
      });

      map.current.addLayer({
        id: 'drawing-line',
        type: 'line',
        source: 'drawing-line',
        paint: {
          'line-color': '#ef4444',
          'line-width': 3,
          'line-dasharray': [2, 2],
        },
      });
    }
  }, [project, showContours, showTIN, contours, tin, selectedLineId, drawingVertices]);

  // Finish drawing
  const finishDrawing = useCallback(() => {
    if (!project || drawingVertices.length < 2) {
      setDrawingVertices([]);
      setDrawMode('none');
      return;
    }

    const vertices: TileVertex[] = drawingVertices.map((v, i) => {
      const groundElev = interpolateElevation(v.lon, v.lat, tin) || 1000;
      const invertElev = groundElev - project.targetDepth;
      let station = 0;
      if (i > 0) {
        const prev = drawingVertices[i - 1]!;
        station = distanceFeet(prev.lon, prev.lat, v.lon, v.lat);
      }
      return {
        id: crypto.randomUUID(),
        longitude: v.lon,
        latitude: v.lat,
        groundElevation: groundElev,
        invertElevation: invertElev,
        station: i === 0 ? 0 : station,
      };
    });

    // Accumulate stations
    for (let i = 1; i < vertices.length; i++) {
      vertices[i]!.station += vertices[i - 1]!.station;
    }

    const lineCount = project.tileLines.filter((l) => l.lineType === drawMode).length + 1;
    const name = drawMode === 'mainline' ? `Main ${lineCount}` : `Lat ${lineCount}`;

    addTileLine(project.id, {
      name,
      lineType: drawMode === 'lateral' ? 'lateral' : 'mainline',
      pipeSize: drawMode === 'mainline' ? 8 : 4,
      pipeType: project.pipeType,
      vertices,
      parentId: drawMode === 'lateral' ? selectedLineId || undefined : undefined,
    });

    setDrawingVertices([]);
    setDrawMode('none');
  }, [project, drawingVertices, drawMode, tin, addTileLine, selectedLineId]);

  // Auto-generate laterals
  const generateLaterals = useCallback(() => {
    if (!project || !selectedLine || selectedLine.lineType !== 'mainline') return;

    const spacing = project.targetSpacing;
    const mainVerts = selectedLine.vertices;
    if (mainVerts.length < 2) return;

    // Generate laterals perpendicular to mainline
    for (let i = 0; i < mainVerts.length - 1; i++) {
      const v1 = mainVerts[i]!;
      const v2 = mainVerts[i + 1]!;

      const segBearing = bearing(v1.longitude, v1.latitude, v2.longitude, v2.latitude);
      const perpBearing = (segBearing + 90) % 360;
      const lateralLength = 200; // feet

      // Create lateral on each side
      for (const side of [1, -1]) {
        const latBearing = (perpBearing + (side === -1 ? 180 : 0)) % 360;
        const midLon = (v1.longitude + v2.longitude) / 2;
        const midLat = (v1.latitude + v2.latitude) / 2;

        const endPoint = destinationPoint(midLon, midLat, lateralLength, latBearing);

        const startElev = interpolateElevation(midLon, midLat, tin) || 1000;
        const endElev = interpolateElevation(endPoint[0], endPoint[1], tin) || 1000;

        const vertices: TileVertex[] = [
          {
            id: crypto.randomUUID(),
            longitude: midLon,
            latitude: midLat,
            groundElevation: startElev,
            invertElevation: startElev - project.targetDepth,
            station: 0,
          },
          {
            id: crypto.randomUUID(),
            longitude: endPoint[0],
            latitude: endPoint[1],
            groundElevation: endElev,
            invertElevation: endElev - project.targetDepth,
            station: lateralLength,
          },
        ];

        const latNum = project.tileLines.filter((l) => l.lineType === 'lateral').length + 1;
        addTileLine(project.id, {
          name: `Lat ${latNum}`,
          lineType: 'lateral',
          pipeSize: 4,
          pipeType: project.pipeType,
          vertices,
          parentId: selectedLine.id,
        });
      }
    }
  }, [project, selectedLine, tin, addTileLine]);

  // Handle CSV import
  const handleImport = () => {
    setImportError('');
    const lines = importText.trim().split('\n');
    if (lines.length < 2) {
      setImportError('Need at least a header row and one data row');
      return;
    }

    const header = lines[0]!.toLowerCase().split(',').map((h) => h.trim());
    const lonIdx = header.findIndex((h) => h.includes('lon') || h === 'x' || h === 'lng' || h === 'easting');
    const latIdx = header.findIndex((h) => h.includes('lat') || h === 'y' || h === 'northing');
    const elevIdx = header.findIndex((h) => h.includes('elev') || h === 'z' || h.includes('height'));
    const numIdx = header.findIndex((h) => h.includes('num') || h.includes('point') || h === 'id' || h === 'name');
    const typeIdx = header.findIndex((h) => h.includes('type') || h.includes('code') || h.includes('desc'));

    if (lonIdx === -1 || latIdx === -1 || elevIdx === -1) {
      setImportError('Could not find longitude, latitude, and elevation columns');
      return;
    }

    const points: SurveyPoint[] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]!.trim();
      if (!line) continue;

      const cols = line.split(',').map((c) => c.trim());
      const lon = parseFloat(cols[lonIdx] || '');
      const lat = parseFloat(cols[latIdx] || '');
      const elev = parseFloat(cols[elevIdx] || '');
      const num = numIdx !== -1 ? parseInt(cols[numIdx] || '') : i;
      const typeStr = typeIdx !== -1 ? cols[typeIdx]?.toUpperCase() || '' : '';

      if (isNaN(lon) || isNaN(lat) || isNaN(elev)) {
        setImportError(`Invalid data on line ${i + 1}`);
        return;
      }

      let pointType: SurveyPoint['pointType'] = 'GROUND';
      if (typeStr.includes('OUT')) pointType = 'OUTLET';
      else if (typeStr.includes('STRUCT') || typeStr.includes('JCT')) pointType = 'STRUCTURE';
      else if (typeStr.includes('OBS')) pointType = 'OBSTACLE';

      points.push({
        id: crypto.randomUUID(),
        projectId: project!.id,
        pointNumber: isNaN(num) ? i : num,
        longitude: lon,
        latitude: lat,
        elevation: elev,
        pointType,
      });
    }

    updateSurveyPoints(project!.id, [...project!.surveyPoints, ...points]);
    setImportText('');
    setActiveTab('design');
  };

  // Design summary
  const designSummary = useMemo(() => {
    if (!project || project.tileLines.length === 0) return null;

    const mainlines = project.tileLines.filter((l) => l.lineType === 'mainline');
    const laterals = project.tileLines.filter((l) => l.lineType === 'lateral');

    const mainlineLength = mainlines.reduce((sum, l) => {
      const lastVert = l.vertices[l.vertices.length - 1];
      return sum + (lastVert?.station || 0);
    }, 0);

    const lateralLength = laterals.reduce((sum, l) => {
      const lastVert = l.vertices[l.vertices.length - 1];
      return sum + (lastVert?.station || 0);
    }, 0);

    // Pipe materials
    const materials: Record<string, number> = {};
    for (const line of project.tileLines) {
      const key = `${line.pipeSize}" ${line.pipeType}`;
      const length = line.vertices[line.vertices.length - 1]?.station || 0;
      materials[key] = (materials[key] || 0) + length;
    }

    // Cost estimate (rough)
    const pipePrices: Record<number, number> = { 4: 0.50, 5: 0.60, 6: 0.75, 8: 1.10, 10: 1.60, 12: 2.40 };
    let materialCost = 0;
    for (const line of project.tileLines) {
      const length = line.vertices[line.vertices.length - 1]?.station || 0;
      const price = pipePrices[line.pipeSize] || 1.0;
      materialCost += length * price;
    }
    const installCost = (mainlineLength + lateralLength) * 1.50; // $1.50/ft install
    const totalCost = materialCost + installCost;

    return {
      mainlineCount: mainlines.length,
      lateralCount: laterals.length,
      mainlineLength,
      lateralLength,
      totalLength: mainlineLength + lateralLength,
      materials: Object.entries(materials).map(([key, length]) => ({ key, length })),
      materialCost,
      installCost,
      totalCost,
    };
  }, [project?.tileLines]);

  if (!project || !field || !farm || !client) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Project not found</p>
        <Link to="/clients" className="text-primary-600 hover:underline mt-2 inline-block">
          Back to Clients
        </Link>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-8rem)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
            <Link to={`/clients/${client.id}`} className="hover:text-gray-700">{client.name}</Link>
            <span>/</span>
            <Link to={`/farms/${farm.id}`} className="hover:text-gray-700">{farm.name}</Link>
            <span>/</span>
            <Link to={`/fields/${field.id}`} className="hover:text-gray-700">{field.name}</Link>
          </div>
          <h1 className="text-xl font-bold text-gray-900">{project.name}</h1>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          {(['design', 'profile', 'analysis', 'import'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 text-sm font-medium rounded-md capitalize ${
                activeTab === tab ? 'bg-white shadow-sm' : 'hover:bg-gray-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4 h-[calc(100%-4rem)]">
        {/* Sidebar */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 overflow-auto">
          {activeTab === 'design' && (
            <>
              {/* Drawing tools */}
              <div className="mb-6">
                <h3 className="font-semibold text-sm text-gray-700 mb-2">Drawing Tools</h3>
                <div className="space-y-2">
                  <button
                    onClick={() => { setDrawMode(drawMode === 'mainline' ? 'none' : 'mainline'); setDrawingVertices([]); }}
                    className={`w-full px-3 py-2 text-sm rounded-lg text-left ${
                      drawMode === 'mainline' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 hover:bg-gray-200'
                    }`}
                  >
                    Draw Mainline
                  </button>
                  <button
                    onClick={() => { setDrawMode(drawMode === 'lateral' ? 'none' : 'lateral'); setDrawingVertices([]); }}
                    className={`w-full px-3 py-2 text-sm rounded-lg text-left ${
                      drawMode === 'lateral' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 hover:bg-gray-200'
                    }`}
                  >
                    Draw Lateral
                  </button>
                  {drawMode !== 'none' && drawingVertices.length >= 2 && (
                    <button
                      onClick={finishDrawing}
                      className="w-full px-3 py-2 text-sm rounded-lg bg-green-600 text-white hover:bg-green-700"
                    >
                      Finish Line ({drawingVertices.length} pts)
                    </button>
                  )}
                  {selectedLine && selectedLine.lineType === 'mainline' && (
                    <button
                      onClick={generateLaterals}
                      className="w-full px-3 py-2 text-sm rounded-lg bg-purple-600 text-white hover:bg-purple-700"
                    >
                      Auto-Generate Laterals
                    </button>
                  )}
                </div>
              </div>

              {/* Layer controls */}
              <div className="mb-6">
                <h3 className="font-semibold text-sm text-gray-700 mb-2">Layers</h3>
                <label className="flex items-center gap-2 text-sm mb-2">
                  <input type="checkbox" checked={showContours} onChange={(e) => setShowContours(e.target.checked)} />
                  Contours
                </label>
                <label className="flex items-center gap-2 text-sm mb-2">
                  <input type="checkbox" checked={showTIN} onChange={(e) => setShowTIN(e.target.checked)} />
                  TIN Mesh
                </label>
                <div className="flex items-center gap-2 text-sm">
                  <span>Interval:</span>
                  <select
                    value={contourInterval}
                    onChange={(e) => setContourInterval(parseFloat(e.target.value))}
                    className="px-2 py-1 border rounded text-sm"
                  >
                    <option value="0.5">0.5 ft</option>
                    <option value="1">1 ft</option>
                    <option value="2">2 ft</option>
                    <option value="5">5 ft</option>
                  </select>
                </div>
              </div>

              {/* Tile lines list */}
              <div>
                <h3 className="font-semibold text-sm text-gray-700 mb-2">
                  Tile Lines ({project.tileLines.length})
                </h3>
                <div className="space-y-1">
                  {project.tileLines.map((line) => (
                    <div
                      key={line.id}
                      onClick={() => setSelectedLineId(line.id)}
                      className={`px-2 py-1.5 text-sm rounded cursor-pointer flex justify-between ${
                        selectedLineId === line.id ? 'bg-blue-100' : 'hover:bg-gray-100'
                      }`}
                    >
                      <span>{line.name}</span>
                      <span className="text-gray-500">{line.pipeSize}"</span>
                    </div>
                  ))}
                  {project.tileLines.length === 0 && (
                    <p className="text-sm text-gray-500">No tile lines yet</p>
                  )}
                </div>
              </div>

              {/* Selected line details */}
              {selectedLine && (
                <div className="mt-4 pt-4 border-t">
                  <h3 className="font-semibold text-sm text-gray-700 mb-2">{selectedLine.name}</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Type:</span>
                      <span className="capitalize">{selectedLine.lineType}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Size:</span>
                      <span>{selectedLine.pipeSize}"</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Length:</span>
                      <span>{(selectedLine.vertices[selectedLine.vertices.length - 1]?.station || 0).toFixed(0)} ft</span>
                    </div>
                    <button
                      onClick={() => { deleteTileLine(project.id, selectedLine.id); setSelectedLineId(null); }}
                      className="w-full mt-2 px-2 py-1 text-sm text-red-600 hover:bg-red-50 rounded"
                    >
                      Delete Line
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'analysis' && designSummary && (
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold text-sm text-gray-700 mb-2">Design Summary</h3>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Mainlines:</span>
                    <span>{designSummary.mainlineCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Laterals:</span>
                    <span>{designSummary.lateralCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Main Length:</span>
                    <span>{designSummary.mainlineLength.toFixed(0)} ft</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Lateral Length:</span>
                    <span>{designSummary.lateralLength.toFixed(0)} ft</span>
                  </div>
                  <div className="flex justify-between font-medium">
                    <span>Total Length:</span>
                    <span>{designSummary.totalLength.toFixed(0)} ft</span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-sm text-gray-700 mb-2">Materials</h3>
                <div className="space-y-1 text-sm">
                  {designSummary.materials.map((m) => (
                    <div key={m.key} className="flex justify-between">
                      <span className="text-gray-500">{m.key}:</span>
                      <span>{m.length.toFixed(0)} ft</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-sm text-gray-700 mb-2">Cost Estimate</h3>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Materials:</span>
                    <span>${designSummary.materialCost.toFixed(0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Installation:</span>
                    <span>${designSummary.installCost.toFixed(0)}</span>
                  </div>
                  <div className="flex justify-between font-medium text-green-700">
                    <span>Total:</span>
                    <span>${designSummary.totalCost.toFixed(0)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'import' && (
            <div>
              <h3 className="font-semibold text-sm text-gray-700 mb-2">Import Survey Points</h3>
              <p className="text-xs text-gray-500 mb-3">
                Paste CSV with longitude, latitude, elevation columns
              </p>
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                className="w-full h-48 text-xs font-mono border rounded p-2"
                placeholder="point,lon,lat,elev,type&#10;1,-93.623,42.034,1045.2,GROUND&#10;..."
              />
              {importError && <p className="text-red-600 text-xs mt-1">{importError}</p>}
              <div className="mt-2 space-y-2">
                <button
                  onClick={handleImport}
                  disabled={!importText.trim()}
                  className="w-full px-3 py-2 text-sm bg-primary-600 text-white rounded-lg disabled:opacity-50"
                >
                  Import
                </button>
                <button
                  onClick={() => setImportText(`point,longitude,latitude,elevation,type
1,-93.62345,42.03456,1048.5,GROUND
2,-93.62355,42.03466,1047.8,GROUND
3,-93.62365,42.03476,1047.2,GROUND
4,-93.62375,42.03486,1046.5,GROUND
5,-93.62385,42.03496,1045.8,GROUND
6,-93.62395,42.03506,1045.2,GROUND
7,-93.62405,42.03516,1044.6,GROUND
8,-93.62415,42.03526,1044.0,GROUND
9,-93.62425,42.03536,1043.4,OUTLET
10,-93.62335,42.03446,1048.2,GROUND
11,-93.62325,42.03436,1048.8,GROUND
12,-93.62315,42.03426,1049.2,GROUND`)}
                  className="w-full px-3 py-2 text-sm bg-gray-100 rounded-lg hover:bg-gray-200"
                >
                  Load Sample Data
                </button>
              </div>
              <div className="mt-4 pt-4 border-t">
                <p className="text-sm text-gray-500">
                  Survey Points: {project.surveyPoints.length}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'profile' && (
            <div>
              <h3 className="font-semibold text-sm text-gray-700 mb-2">Profile View</h3>
              <p className="text-xs text-gray-500">
                Select a tile line to view its profile
              </p>
              <div className="mt-4 space-y-1">
                {project.tileLines.map((line) => (
                  <button
                    key={line.id}
                    onClick={() => setSelectedLineId(line.id)}
                    className={`w-full px-2 py-1.5 text-sm text-left rounded ${
                      selectedLineId === line.id ? 'bg-blue-100' : 'hover:bg-gray-100'
                    }`}
                  >
                    {line.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Main content area */}
        <div className="col-span-3 bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          {(activeTab === 'design' || activeTab === 'analysis') && (
            <div ref={mapContainer} className="w-full h-full" />
          )}

          {activeTab === 'profile' && (
            <div className="p-4 h-full overflow-auto">
              <ProfileView line={selectedLine} width={800} height={350} />
            </div>
          )}

          {activeTab === 'import' && (
            <div className="p-6">
              <h2 className="text-lg font-semibold mb-4">Survey Data</h2>
              {project.surveyPoints.length === 0 ? (
                <p className="text-gray-500">No survey points imported yet. Use the sidebar to import.</p>
              ) : (
                <div className="overflow-auto max-h-[500px]">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Pt</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Longitude</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Latitude</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Elevation</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {project.surveyPoints.map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2">{p.pointNumber}</td>
                          <td className="px-3 py-2">{p.longitude.toFixed(6)}</td>
                          <td className="px-3 py-2">{p.latitude.toFixed(6)}</td>
                          <td className="px-3 py-2">{p.elevation.toFixed(2)}</td>
                          <td className="px-3 py-2">{p.pointType}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
