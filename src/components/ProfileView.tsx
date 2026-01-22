import { useMemo } from 'react';
import type { TileLine, TileVertex } from '../store/types';

interface ProfileViewProps {
  line: TileLine | null;
  width?: number;
  height?: number;
}

export default function ProfileView({ line, width = 800, height = 300 }: ProfileViewProps) {
  const padding = { top: 30, right: 40, bottom: 50, left: 60 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const { groundPath, invertPath, xTicks, yTicks, stats } = useMemo(() => {
    if (!line || line.vertices.length < 2) {
      return { groundPath: '', invertPath: '', xTicks: [], yTicks: [], stats: null };
    }

    const vertices = [...line.vertices].sort((a, b) => a.station - b.station);

    // Find ranges
    const maxStation = Math.max(...vertices.map((v) => v.station));
    const allElevs = vertices.flatMap((v) => [v.groundElevation, v.invertElevation]);
    const minElev = Math.min(...allElevs) - 2;
    const maxElev = Math.max(...allElevs) + 2;

    // Scale functions
    const xScale = (station: number) => (station / maxStation) * chartWidth;
    const yScale = (elev: number) => chartHeight - ((elev - minElev) / (maxElev - minElev)) * chartHeight;

    // Generate paths
    const groundPoints = vertices.map((v) => `${xScale(v.station)},${yScale(v.groundElevation)}`);
    const invertPoints = vertices.map((v) => `${xScale(v.station)},${yScale(v.invertElevation)}`);

    const groundPath = `M ${groundPoints.join(' L ')}`;
    const invertPath = `M ${invertPoints.join(' L ')}`;

    // Generate ticks
    const xTickCount = 5;
    const yTickCount = 5;

    const xTicks = Array.from({ length: xTickCount + 1 }, (_, i) => {
      const station = (maxStation / xTickCount) * i;
      return { x: xScale(station), label: station.toFixed(0) };
    });

    const yTicks = Array.from({ length: yTickCount + 1 }, (_, i) => {
      const elev = minElev + ((maxElev - minElev) / yTickCount) * i;
      return { y: yScale(elev), label: elev.toFixed(1) };
    });

    // Calculate stats
    const grades: number[] = [];
    const covers: number[] = [];
    for (let i = 1; i < vertices.length; i++) {
      const prev = vertices[i - 1]!;
      const curr = vertices[i]!;
      const run = curr.station - prev.station;
      const rise = prev.invertElevation - curr.invertElevation;
      if (run > 0) {
        grades.push((rise / run) * 100);
      }
      covers.push(curr.groundElevation - curr.invertElevation - line.pipeSize / 12);
    }

    const stats = {
      length: maxStation,
      avgGrade: grades.reduce((a, b) => a + b, 0) / grades.length,
      minGrade: Math.min(...grades),
      maxGrade: Math.max(...grades),
      avgCover: covers.reduce((a, b) => a + b, 0) / covers.length,
      minCover: Math.min(...covers),
      maxCover: Math.max(...covers),
    };

    return { groundPath, invertPath, xTicks, yTicks, stats };
  }, [line, chartWidth, chartHeight]);

  if (!line || line.vertices.length < 2) {
    return (
      <div className="flex items-center justify-center h-full text-gray-500">
        Select a tile line to view its profile
      </div>
    );
  }

  return (
    <div className="bg-white p-4">
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold">{line.name} Profile</h3>
        <div className="text-sm text-gray-500">
          {line.pipeSize}" {line.pipeType}
        </div>
      </div>

      <svg width={width} height={height} className="border border-gray-200 rounded">
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#f0f0f0" strokeWidth="1" />
          </pattern>
        </defs>

        {/* Background grid */}
        <rect
          x={padding.left}
          y={padding.top}
          width={chartWidth}
          height={chartHeight}
          fill="url(#grid)"
        />

        {/* Chart area */}
        <g transform={`translate(${padding.left}, ${padding.top})`}>
          {/* Ground surface - filled area */}
          <path
            d={`${groundPath} L ${chartWidth},${chartHeight} L 0,${chartHeight} Z`}
            fill="#f5f0e6"
            opacity="0.5"
          />

          {/* Ground surface line */}
          <path d={groundPath} fill="none" stroke="#8B4513" strokeWidth="2" />

          {/* Pipe invert line */}
          <path
            d={invertPath}
            fill="none"
            stroke="#2563eb"
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Vertices */}
          {line.vertices.map((v, i) => {
            const x = (v.station / Math.max(...line.vertices.map((vv) => vv.station))) * chartWidth;
            const allElevs = line.vertices.flatMap((vv) => [vv.groundElevation, vv.invertElevation]);
            const minElev = Math.min(...allElevs) - 2;
            const maxElev = Math.max(...allElevs) + 2;
            const yGround = chartHeight - ((v.groundElevation - minElev) / (maxElev - minElev)) * chartHeight;
            const yInvert = chartHeight - ((v.invertElevation - minElev) / (maxElev - minElev)) * chartHeight;

            return (
              <g key={v.id}>
                {/* Vertical line showing cover */}
                <line x1={x} y1={yGround} x2={x} y2={yInvert} stroke="#93c5fd" strokeWidth="1" strokeDasharray="2,2" />
                {/* Ground point */}
                <circle cx={x} cy={yGround} r="3" fill="#8B4513" />
                {/* Invert point */}
                <circle cx={x} cy={yInvert} r="4" fill="#2563eb" />
              </g>
            );
          })}

          {/* X axis ticks */}
          {xTicks.map((tick, i) => (
            <g key={i} transform={`translate(${tick.x}, ${chartHeight})`}>
              <line y2="5" stroke="#666" />
              <text y="20" textAnchor="middle" className="text-xs fill-gray-600">
                {tick.label}'
              </text>
            </g>
          ))}

          {/* Y axis ticks */}
          {yTicks.map((tick, i) => (
            <g key={i} transform={`translate(0, ${tick.y})`}>
              <line x2="-5" stroke="#666" />
              <text x="-10" textAnchor="end" alignmentBaseline="middle" className="text-xs fill-gray-600">
                {tick.label}
              </text>
            </g>
          ))}
        </g>

        {/* Axis labels */}
        <text
          x={padding.left + chartWidth / 2}
          y={height - 10}
          textAnchor="middle"
          className="text-sm fill-gray-700"
        >
          Station (ft)
        </text>
        <text
          x={15}
          y={padding.top + chartHeight / 2}
          textAnchor="middle"
          transform={`rotate(-90, 15, ${padding.top + chartHeight / 2})`}
          className="text-sm fill-gray-700"
        >
          Elevation (ft)
        </text>

        {/* Legend */}
        <g transform={`translate(${padding.left + 10}, ${padding.top + 10})`}>
          <rect x="0" y="0" width="100" height="50" fill="white" fillOpacity="0.9" rx="4" />
          <line x1="10" y1="15" x2="30" y2="15" stroke="#8B4513" strokeWidth="2" />
          <text x="35" y="18" className="text-xs fill-gray-700">Ground</text>
          <line x1="10" y1="35" x2="30" y2="35" stroke="#2563eb" strokeWidth="3" />
          <text x="35" y="38" className="text-xs fill-gray-700">Pipe Invert</text>
        </g>
      </svg>

      {/* Stats */}
      {stats && (
        <div className="mt-4 grid grid-cols-4 gap-4 text-sm">
          <div className="bg-gray-50 rounded p-2">
            <div className="text-gray-500">Length</div>
            <div className="font-medium">{stats.length.toFixed(0)} ft</div>
          </div>
          <div className="bg-gray-50 rounded p-2">
            <div className="text-gray-500">Avg Grade</div>
            <div className="font-medium">{stats.avgGrade.toFixed(2)}%</div>
          </div>
          <div className="bg-gray-50 rounded p-2">
            <div className="text-gray-500">Avg Cover</div>
            <div className="font-medium">{stats.avgCover.toFixed(1)} ft</div>
          </div>
          <div className={`rounded p-2 ${stats.minCover < 2.5 ? 'bg-red-50' : 'bg-gray-50'}`}>
            <div className="text-gray-500">Min Cover</div>
            <div className={`font-medium ${stats.minCover < 2.5 ? 'text-red-600' : ''}`}>
              {stats.minCover.toFixed(1)} ft
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
