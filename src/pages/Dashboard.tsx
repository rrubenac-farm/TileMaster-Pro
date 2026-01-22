import { Link } from 'react-router-dom';
import { useData } from '../store/DataContext';

export default function Dashboard() {
  const { data } = useData();

  const stats = [
    { name: 'Clients', value: data.clients.length, href: '/clients', color: 'bg-blue-500' },
    { name: 'Farms', value: data.farms.length, color: 'bg-green-500' },
    { name: 'Fields', value: data.fields.length, color: 'bg-yellow-500' },
    { name: 'Projects', value: data.projects.length, color: 'bg-purple-500' },
  ];

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">
          TileMaster Pro Prototype - AI-powered tile drainage design
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => (
          <div key={stat.name} className="bg-white rounded-lg shadow-sm border border-gray-200 p-5">
            <div className="flex items-center">
              <div className={`${stat.color} w-12 h-12 rounded-lg flex items-center justify-center`}>
                <span className="text-xl font-bold text-white">{stat.value}</span>
              </div>
              <div className="ml-4">
                <p className="text-sm text-gray-500">{stat.name}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Quick actions */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/clients"
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm"
          >
            Manage Clients
          </Link>
        </div>
      </div>

      {/* Prototype info */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Prototype Features</h2>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <h3 className="font-medium text-gray-900 mb-2">Available Now</h3>
            <ul className="space-y-1 text-sm text-gray-600">
              <li className="flex items-center gap-2">
                <span className="text-green-500">&#10003;</span>
                Client / Farm / Field hierarchy
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">&#10003;</span>
                Project creation with design parameters
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">&#10003;</span>
                Survey point import (CSV)
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">&#10003;</span>
                Interactive map with survey points
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">&#10003;</span>
                Hydraulic calculations (Manning's equation)
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">&#10003;</span>
                Pipe sizing calculator
              </li>
              <li className="flex items-center gap-2">
                <span className="text-green-500">&#10003;</span>
                Data persistence (localStorage)
              </li>
            </ul>
          </div>
          <div>
            <h3 className="font-medium text-gray-900 mb-2">Coming in Production</h3>
            <ul className="space-y-1 text-sm text-gray-600">
              <li className="flex items-center gap-2">
                <span className="text-gray-400">&#9675;</span>
                PostgreSQL + PostGIS database
              </li>
              <li className="flex items-center gap-2">
                <span className="text-gray-400">&#9675;</span>
                User authentication
              </li>
              <li className="flex items-center gap-2">
                <span className="text-gray-400">&#9675;</span>
                TIN terrain generation
              </li>
              <li className="flex items-center gap-2">
                <span className="text-gray-400">&#9675;</span>
                Contour visualization
              </li>
              <li className="flex items-center gap-2">
                <span className="text-gray-400">&#9675;</span>
                AI design generation
              </li>
              <li className="flex items-center gap-2">
                <span className="text-gray-400">&#9675;</span>
                PDF/DXF export
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
