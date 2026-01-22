import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useData } from '../store/DataContext';

export default function FieldDetail() {
  const { fieldId } = useParams<{ fieldId: string }>();
  const { getField, getFarm, getClient, getProjectsByField, addProject } = useData();

  const field = getField(fieldId!);
  const farm = field ? getFarm(field.farmId) : null;
  const client = farm ? getClient(farm.clientId) : null;
  const projects = getProjectsByField(fieldId!);

  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    drainageCoef: '0.5',
    targetSpacing: '50',
    targetDepth: '3.5',
    minGrade: '0.1',
    maxGrade: '2.0',
    pipeType: 'corrugatedPE' as const,
  });

  if (!field || !farm || !client) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Field not found</p>
        <Link to="/clients" className="text-primary-600 hover:underline mt-2 inline-block">
          Back to Clients
        </Link>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addProject({
      fieldId: fieldId!,
      name: formData.name,
      status: 'DRAFT',
      drainageCoef: parseFloat(formData.drainageCoef),
      targetSpacing: parseFloat(formData.targetSpacing),
      targetDepth: parseFloat(formData.targetDepth),
      minGrade: parseFloat(formData.minGrade),
      maxGrade: parseFloat(formData.maxGrade),
      pipeType: formData.pipeType,
    });
    setFormData({
      name: '',
      drainageCoef: '0.5',
      targetSpacing: '50',
      targetDepth: '3.5',
      minGrade: '0.1',
      maxGrade: '2.0',
      pipeType: 'corrugatedPE',
    });
    setShowForm(false);
  };

  const statusColors: Record<string, string> = {
    DRAFT: 'bg-gray-100 text-gray-800',
    IN_PROGRESS: 'bg-blue-100 text-blue-800',
    COMPLETED: 'bg-green-100 text-green-800',
  };

  return (
    <div>
      <div className="mb-6 flex items-center gap-2 text-sm text-gray-500">
        <Link to={`/clients/${client.id}`} className="hover:text-gray-700">{client.name}</Link>
        <span>&rarr;</span>
        <Link to={`/farms/${farm.id}`} className="hover:text-gray-700">{farm.name}</Link>
        <span>&rarr;</span>
        <span className="text-gray-900">{field.name}</span>
      </div>

      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{field.name}</h1>
          {field.legalDescription && (
            <p className="text-sm text-gray-500 mt-1">{field.legalDescription}</p>
          )}
        </div>
        {field.acreage && (
          <div className="text-right">
            <p className="text-2xl font-bold text-primary-600">{field.acreage.toFixed(1)} ac</p>
            <p className="text-sm text-gray-500">Field size</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Field info */}
        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold mb-4">Field Information</h2>
            <dl className="space-y-3">
              <div>
                <dt className="text-sm text-gray-500">Farm</dt>
                <dd className="text-sm font-medium">
                  <Link to={`/farms/${farm.id}`} className="text-primary-600 hover:underline">
                    {farm.name}
                  </Link>
                </dd>
              </div>
              {field.acreage && (
                <div>
                  <dt className="text-sm text-gray-500">Acreage</dt>
                  <dd className="text-sm font-medium">{field.acreage.toFixed(2)} acres</dd>
                </div>
              )}
              {field.soilType && (
                <div>
                  <dt className="text-sm text-gray-500">Soil Type</dt>
                  <dd className="text-sm font-medium">{field.soilType}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        {/* Projects */}
        <div className="lg:col-span-2">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold">Projects</h2>
            <button
              onClick={() => setShowForm(!showForm)}
              className="px-3 py-1.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm"
            >
              {showForm ? 'Cancel' : 'New Project'}
            </button>
          </div>

          {showForm && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-4">
              <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Project Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                    placeholder="e.g., 2024 Drainage Design"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Drainage Coefficient (in/day)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.drainageCoef}
                    onChange={(e) => setFormData({ ...formData, drainageCoef: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Target Spacing (ft)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={formData.targetSpacing}
                    onChange={(e) => setFormData({ ...formData, targetSpacing: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Target Depth (ft)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.targetDepth}
                    onChange={(e) => setFormData({ ...formData, targetDepth: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Pipe Type</label>
                  <select
                    value={formData.pipeType}
                    onChange={(e) => setFormData({ ...formData, pipeType: e.target.value as any })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                  >
                    <option value="corrugatedPE">Corrugated PE</option>
                    <option value="smoothHDPE">Smooth HDPE</option>
                    <option value="smoothPVC">Smooth PVC</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm"
                  >
                    Create Project
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Parameters
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Survey Pts
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {projects.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-gray-500">
                      No projects yet. Create a project to start designing.
                    </td>
                  </tr>
                ) : (
                  projects.map((project) => (
                    <tr key={project.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Link
                          to={`/projects/${project.id}`}
                          className="text-primary-600 hover:text-primary-700 font-medium"
                        >
                          {project.name}
                        </Link>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${statusColors[project.status]}`}>
                          {project.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        DC: {project.drainageCoef}" | {project.targetSpacing}' spacing
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {project.surveyPoints.length}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
