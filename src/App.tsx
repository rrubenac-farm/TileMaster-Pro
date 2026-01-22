import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Clients from './pages/Clients';
import ClientDetail from './pages/ClientDetail';
import FarmDetail from './pages/FarmDetail';
import FieldDetail from './pages/FieldDetail';
import ProjectDetail from './pages/ProjectDetail';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="clients" element={<Clients />} />
        <Route path="clients/:clientId" element={<ClientDetail />} />
        <Route path="farms/:farmId" element={<FarmDetail />} />
        <Route path="fields/:fieldId" element={<FieldDetail />} />
        <Route path="projects/:projectId" element={<ProjectDetail />} />
      </Route>
    </Routes>
  );
}

export default App;
