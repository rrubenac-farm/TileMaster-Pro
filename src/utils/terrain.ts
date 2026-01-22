/**
 * Terrain analysis utilities
 * - Delaunay triangulation for TIN generation
 * - Contour line extraction
 * - Elevation interpolation
 */

interface Point {
  x: number;
  y: number;
  z: number;
}

interface Triangle {
  p1: Point;
  p2: Point;
  p3: Point;
  circumcenter: { x: number; y: number };
  circumradiusSq: number;
}

/**
 * Delaunay triangulation using Bowyer-Watson algorithm
 */
export function delaunayTriangulation(points: Point[]): Triangle[] {
  if (points.length < 3) return [];

  // Find bounding box
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }

  const dx = maxX - minX;
  const dy = maxY - minY;
  const dmax = Math.max(dx, dy) * 10;

  // Super triangle vertices
  const superTriangle: Triangle = createTriangle(
    { x: minX - dmax, y: minY - dmax, z: 0 },
    { x: minX + dx / 2, y: maxY + dmax, z: 0 },
    { x: maxX + dmax, y: minY - dmax, z: 0 }
  );

  let triangles: Triangle[] = [superTriangle];

  // Add points one at a time
  for (const point of points) {
    const badTriangles: Triangle[] = [];

    // Find triangles whose circumcircle contains the point
    for (const tri of triangles) {
      if (pointInCircumcircle(point, tri)) {
        badTriangles.push(tri);
      }
    }

    // Find boundary polygon
    const polygon: Array<{ p1: Point; p2: Point }> = [];
    for (const tri of badTriangles) {
      const edges = [
        { p1: tri.p1, p2: tri.p2 },
        { p1: tri.p2, p2: tri.p3 },
        { p1: tri.p3, p2: tri.p1 },
      ];

      for (const edge of edges) {
        let shared = false;
        for (const other of badTriangles) {
          if (other === tri) continue;
          if (edgeInTriangle(edge, other)) {
            shared = true;
            break;
          }
        }
        if (!shared) {
          polygon.push(edge);
        }
      }
    }

    // Remove bad triangles
    triangles = triangles.filter((t) => !badTriangles.includes(t));

    // Create new triangles
    for (const edge of polygon) {
      triangles.push(createTriangle(edge.p1, edge.p2, point));
    }
  }

  // Remove triangles connected to super triangle
  const superPoints = [superTriangle.p1, superTriangle.p2, superTriangle.p3];
  return triangles.filter((tri) => {
    return !superPoints.some(
      (sp) =>
        (tri.p1.x === sp.x && tri.p1.y === sp.y) ||
        (tri.p2.x === sp.x && tri.p2.y === sp.y) ||
        (tri.p3.x === sp.x && tri.p3.y === sp.y)
    );
  });
}

function createTriangle(p1: Point, p2: Point, p3: Point): Triangle {
  // Calculate circumcenter
  const ax = p2.x - p1.x;
  const ay = p2.y - p1.y;
  const bx = p3.x - p1.x;
  const by = p3.y - p1.y;

  const d = 2 * (ax * by - ay * bx);
  if (Math.abs(d) < 1e-10) {
    return { p1, p2, p3, circumcenter: { x: p1.x, y: p1.y }, circumradiusSq: Infinity };
  }

  const aSq = ax * ax + ay * ay;
  const bSq = bx * bx + by * by;

  const cx = p1.x + (by * aSq - ay * bSq) / d;
  const cy = p1.y + (ax * bSq - bx * aSq) / d;

  const circumradiusSq = (p1.x - cx) ** 2 + (p1.y - cy) ** 2;

  return { p1, p2, p3, circumcenter: { x: cx, y: cy }, circumradiusSq };
}

function pointInCircumcircle(p: Point, tri: Triangle): boolean {
  const dx = p.x - tri.circumcenter.x;
  const dy = p.y - tri.circumcenter.y;
  return dx * dx + dy * dy < tri.circumradiusSq;
}

function edgeInTriangle(edge: { p1: Point; p2: Point }, tri: Triangle): boolean {
  const edges = [
    { p1: tri.p1, p2: tri.p2 },
    { p1: tri.p2, p2: tri.p3 },
    { p1: tri.p3, p2: tri.p1 },
  ];

  for (const e of edges) {
    if (
      (samePoint(edge.p1, e.p1) && samePoint(edge.p2, e.p2)) ||
      (samePoint(edge.p1, e.p2) && samePoint(edge.p2, e.p1))
    ) {
      return true;
    }
  }
  return false;
}

function samePoint(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 1e-10 && Math.abs(a.y - b.y) < 1e-10;
}

/**
 * Interpolate elevation at a point using TIN
 */
export function interpolateElevation(x: number, y: number, triangles: Triangle[]): number | null {
  for (const tri of triangles) {
    if (pointInTriangle(x, y, tri)) {
      // Barycentric interpolation
      const { p1, p2, p3 } = tri;
      const denom = (p2.y - p3.y) * (p1.x - p3.x) + (p3.x - p2.x) * (p1.y - p3.y);
      const w1 = ((p2.y - p3.y) * (x - p3.x) + (p3.x - p2.x) * (y - p3.y)) / denom;
      const w2 = ((p3.y - p1.y) * (x - p3.x) + (p1.x - p3.x) * (y - p3.y)) / denom;
      const w3 = 1 - w1 - w2;

      return w1 * p1.z + w2 * p2.z + w3 * p3.z;
    }
  }
  return null;
}

function pointInTriangle(x: number, y: number, tri: Triangle): boolean {
  const { p1, p2, p3 } = tri;

  const sign = (px: number, py: number, ax: Point, bx: Point) =>
    (px - bx.x) * (ax.y - bx.y) - (ax.x - bx.x) * (py - bx.y);

  const d1 = sign(x, y, p1, p2);
  const d2 = sign(x, y, p2, p3);
  const d3 = sign(x, y, p3, p1);

  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;

  return !(hasNeg && hasPos);
}

/**
 * Generate contour lines using marching squares on a rasterized TIN
 */
export function generateContours(
  triangles: Triangle[],
  interval: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
): Array<{ elevation: number; coordinates: Array<[number, number]> }> {
  if (triangles.length === 0) return [];

  // Find elevation range
  let minZ = Infinity, maxZ = -Infinity;
  for (const tri of triangles) {
    minZ = Math.min(minZ, tri.p1.z, tri.p2.z, tri.p3.z);
    maxZ = Math.max(maxZ, tri.p1.z, tri.p2.z, tri.p3.z);
  }

  // Generate grid
  const resolution = 50; // grid cells
  const dx = (bounds.maxX - bounds.minX) / resolution;
  const dy = (bounds.maxY - bounds.minY) / resolution;

  const grid: number[][] = [];
  for (let j = 0; j <= resolution; j++) {
    const row: number[] = [];
    for (let i = 0; i <= resolution; i++) {
      const x = bounds.minX + i * dx;
      const y = bounds.minY + j * dy;
      const z = interpolateElevation(x, y, triangles);
      row.push(z ?? minZ);
    }
    grid.push(row);
  }

  // Generate contours at each interval
  const contours: Array<{ elevation: number; coordinates: Array<[number, number]> }> = [];
  const startElev = Math.ceil(minZ / interval) * interval;

  for (let elev = startElev; elev <= maxZ; elev += interval) {
    const segments: Array<[[number, number], [number, number]]> = [];

    // Marching squares
    for (let j = 0; j < resolution; j++) {
      for (let i = 0; i < resolution; i++) {
        const z00 = grid[j]![i]!;
        const z10 = grid[j]![i + 1]!;
        const z01 = grid[j + 1]![i]!;
        const z11 = grid[j + 1]![i + 1]!;

        const x0 = bounds.minX + i * dx;
        const x1 = bounds.minX + (i + 1) * dx;
        const y0 = bounds.minY + j * dy;
        const y1 = bounds.minY + (j + 1) * dy;

        // Calculate case
        let caseIndex = 0;
        if (z00 >= elev) caseIndex |= 1;
        if (z10 >= elev) caseIndex |= 2;
        if (z11 >= elev) caseIndex |= 4;
        if (z01 >= elev) caseIndex |= 8;

        // Interpolate edge crossings
        const interp = (za: number, zb: number, a: number, b: number) =>
          a + ((elev - za) / (zb - za)) * (b - a);

        const edges: Record<string, [number, number]> = {
          bottom: [interp(z00, z10, x0, x1), y0],
          right: [x1, interp(z10, z11, y0, y1)],
          top: [interp(z01, z11, x0, x1), y1],
          left: [x0, interp(z00, z01, y0, y1)],
        };

        // Add segments based on case
        const cases: Record<number, string[][]> = {
          1: [['left', 'bottom']],
          2: [['bottom', 'right']],
          3: [['left', 'right']],
          4: [['right', 'top']],
          5: [['left', 'top'], ['bottom', 'right']],
          6: [['bottom', 'top']],
          7: [['left', 'top']],
          8: [['top', 'left']],
          9: [['top', 'bottom']],
          10: [['left', 'bottom'], ['right', 'top']],
          11: [['right', 'top']],
          12: [['right', 'left']],
          13: [['right', 'bottom']],
          14: [['bottom', 'left']],
        };

        if (cases[caseIndex]) {
          for (const [e1, e2] of cases[caseIndex]!) {
            segments.push([edges[e1!]!, edges[e2!]!]);
          }
        }
      }
    }

    // Connect segments into polylines (simplified - just returns all segments as one line)
    if (segments.length > 0) {
      const coords: Array<[number, number]> = [];
      for (const seg of segments) {
        coords.push(seg[0], seg[1]);
      }
      contours.push({ elevation: elev, coordinates: coords });
    }
  }

  return contours;
}

/**
 * Calculate distance between two points in feet (assuming coordinates are in degrees)
 */
export function distanceFeet(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const R = 20902231; // Earth radius in feet
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Calculate bearing between two points
 */
export function bearing(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const lat1Rad = (lat1 * Math.PI) / 180;
  const lat2Rad = (lat2 * Math.PI) / 180;

  const y = Math.sin(dLon) * Math.cos(lat2Rad);
  const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);

  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * Calculate point at distance and bearing from origin
 */
export function destinationPoint(
  lon: number,
  lat: number,
  distanceFt: number,
  bearingDeg: number
): [number, number] {
  const R = 20902231; // Earth radius in feet
  const d = distanceFt / R;
  const bearingRad = (bearingDeg * Math.PI) / 180;
  const lat1 = (lat * Math.PI) / 180;
  const lon1 = (lon * Math.PI) / 180;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(bearingRad)
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(bearingRad) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );

  return [(lon2 * 180) / Math.PI, (lat2 * 180) / Math.PI];
}
