import { Link, Outlet, useLocation } from 'react-router-dom';

const navigation = [
  { name: 'Dashboard', href: '/' },
  { name: 'Clients', href: '/clients' },
];

export default function Layout() {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <nav className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex">
              {/* Logo */}
              <Link to="/" className="flex items-center gap-2">
                <svg className="h-8 w-8 text-primary-600" viewBox="0 0 64 64" fill="currentColor">
                  <rect width="64" height="64" rx="8" />
                  <path d="M16 48 L32 16 L48 48 Z" fill="none" stroke="white" strokeWidth="3" strokeLinejoin="round"/>
                  <line x1="20" y1="40" x2="44" y2="40" stroke="white" strokeWidth="3"/>
                  <circle cx="32" cy="24" r="3" fill="white"/>
                </svg>
                <span className="text-xl font-bold text-gray-900">TileMaster Pro</span>
                <span className="ml-2 px-2 py-0.5 text-xs bg-yellow-100 text-yellow-800 rounded-full">
                  Prototype
                </span>
              </Link>

              {/* Navigation */}
              <div className="hidden sm:ml-8 sm:flex sm:space-x-4">
                {navigation.map((item) => (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={`inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium ${
                      location.pathname === item.href ||
                      (item.href !== '/' && location.pathname.startsWith(item.href))
                        ? 'border-primary-500 text-gray-900'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            </div>

            {/* Right side */}
            <div className="flex items-center text-sm text-gray-500">
              Data stored in browser
            </div>
          </div>
        </div>
      </nav>

      {/* Main content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Outlet />
      </main>
    </div>
  );
}
