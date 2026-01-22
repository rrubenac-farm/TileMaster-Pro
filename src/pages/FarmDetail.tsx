import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useData } from '../store/DataContext';

export default function FarmDetail() {
  const { farmId } = useParams<{ farmId: string }>();
  const { getFarm, getClient, getFieldsByFarm, getProjectsByField, addField } = useData();

  const farm = getFarm(farmId!);
  const client = farm ? getClient(farm.clientId) : null;
  const fields = getFieldsByFarm(farmId!);

  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    acreage: '',
    soilType: '',
    legalDescription: '',
  });

  if (!farm || !client) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Farm not found</p>
        <Link to="/clients" className="text-primary-600 hover:underline mt-2 inline-block">
          Back to Clients
        </Link>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addField({
      farmId: farmId!,
      name: formData.name,
      acreage: formData.acreage ? parseFloat(formData.acreage) : undefined,
      soilType: formData.soilType || undefined,
      legalDescription: formData.legalDescription || undefined,
    });
    setFormData({ name: '', acreage: '', soilType: '', legalDescription: '' });
    setShowForm(false);
  };

  const totalAcreage = fields.reduce((sum, f) => sum + (f.acreage || 0), 0);

  return (
    <div>
      <div className="mb-6">
        <Link to={`/clients/${client.id}`} className="text-sm text-gray-500 hover:text-gray-700">
          &larr; Back to {client.name}
        </Link>
      </div>

      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{farm.name}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {farm.county && farm.state
              ? `${farm.county} County, ${farm.state}`
              : farm.county || farm.state || 'Location not specified'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold text-primary-600">{totalAcreage.toFixed(1)} ac</p>
          <p className="text-sm text-gray-500">Total acreage</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Farm info */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold mb-4">Farm Information</h2>
          <dl className="space-y-3">
            <div>
              <dt className="text-sm text-gray-500">Client</dt>
              <dd className="text-sm font-medium">
                <Link to={`/clients/${client.id}`} className="text-primary-600 hover:underline">
                  {client.name}
                </Link>
              </dd>
            </div>
            {farm.county && (
              <div>
                <dt className="text-sm text-gray-500">County</dt>
                <dd className="text-sm font-medium">{farm.county}</dd>
              </div>
            )}
            {farm.state && (
              <div>
                <dt className="text-sm text-gray-500">State</dt>
                <dd className="text-sm font-medium">{farm.state}</dd>
              </div>
            )}
            <div>
              <dt className="text-sm text-gray-500">Fields</dt>
              <dd className="text-sm font-medium">{fields.length}</dd>
            </div>
          </dl>
        </div>

        {/* Fields */}
        <div className="lg:col-span-2">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold">Fields</h2>
            <button
              onClick={() => setShowForm(!showForm)}
              className="px-3 py-1.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm"
            >
              {showForm ? 'Cancel' : 'Add Field'}
            </button>
          </div>

          {showForm && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-4">
              <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                    placeholder="e.g., Field A, North 40"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Acreage</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.acreage}
                    onChange={(e) => setFormData({ ...formData, acreage: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                    placeholder="e.g., 40.5"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Soil Type</label>
                  <input
                    type="text"
                    value={formData.soilType}
                    onChange={(e) => setFormData({ ...formData, soilType: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                    placeholder="e.g., Clarion-Nicollet-Webster"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Legal Description</label>
                  <input
                    type="text"
                    value={formData.legalDescription}
                    onChange={(e) => setFormData({ ...formData, legalDescription: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                    placeholder="e.g., NE 1/4 of Section 12"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm"
                  >
                    Create Field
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
                    Acreage
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Soil Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Projects
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {fields.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-gray-500">
                      No fields yet. Add a field to get started.
                    </td>
                  </tr>
                ) : (
                  fields.map((field) => (
                    <tr key={field.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Link
                          to={`/fields/${field.id}`}
                          className="text-primary-600 hover:text-primary-700 font-medium"
                        >
                          {field.name}
                        </Link>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {field.acreage ? `${field.acreage.toFixed(1)} ac` : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {field.soilType || '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {getProjectsByField(field.id).length}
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
