import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useData } from '../store/DataContext';

export default function ClientDetail() {
  const { clientId } = useParams<{ clientId: string }>();
  const { getClient, getFarmsByClient, getFieldsByFarm, addFarm } = useData();

  const client = getClient(clientId!);
  const farms = getFarmsByClient(clientId!);

  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ name: '', county: '', state: '' });

  if (!client) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Client not found</p>
        <Link to="/clients" className="text-primary-600 hover:underline mt-2 inline-block">
          Back to Clients
        </Link>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addFarm({ ...formData, clientId: clientId! });
    setFormData({ name: '', county: '', state: '' });
    setShowForm(false);
  };

  return (
    <div>
      <div className="mb-6">
        <Link to="/clients" className="text-sm text-gray-500 hover:text-gray-700">
          &larr; Back to Clients
        </Link>
      </div>

      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{client.name}</h1>
          {client.city && client.state && (
            <p className="text-sm text-gray-500 mt-1">{client.city}, {client.state}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Client info */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold mb-4">Client Information</h2>
          <dl className="space-y-3">
            {client.contactName && (
              <div>
                <dt className="text-sm text-gray-500">Contact</dt>
                <dd className="text-sm font-medium">{client.contactName}</dd>
              </div>
            )}
            {client.email && (
              <div>
                <dt className="text-sm text-gray-500">Email</dt>
                <dd className="text-sm font-medium">{client.email}</dd>
              </div>
            )}
            {client.phone && (
              <div>
                <dt className="text-sm text-gray-500">Phone</dt>
                <dd className="text-sm font-medium">{client.phone}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* Farms */}
        <div className="lg:col-span-2">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold">Farms</h2>
            <button
              onClick={() => setShowForm(!showForm)}
              className="px-3 py-1.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm"
            >
              {showForm ? 'Cancel' : 'Add Farm'}
            </button>
          </div>

          {showForm && (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-4">
              <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">County</label>
                  <input
                    type="text"
                    value={formData.county}
                    onChange={(e) => setFormData({ ...formData, county: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                  <input
                    type="text"
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm"
                  >
                    Create Farm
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
                    Location
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Fields
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {farms.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-6 py-8 text-center text-gray-500">
                      No farms yet. Add a farm to get started.
                    </td>
                  </tr>
                ) : (
                  farms.map((farm) => (
                    <tr key={farm.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Link
                          to={`/farms/${farm.id}`}
                          className="text-primary-600 hover:text-primary-700 font-medium"
                        >
                          {farm.name}
                        </Link>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {farm.county && farm.state
                          ? `${farm.county} County, ${farm.state}`
                          : farm.county || farm.state || '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {getFieldsByFarm(farm.id).length}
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
