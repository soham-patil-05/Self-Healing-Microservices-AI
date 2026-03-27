import { Routes, Route } from 'react-router';
import { AnimatePresence } from 'motion/react';
import { useLocation } from 'react-router';
import LandingPage from './pages/LandingPage.jsx';
import DashboardLayout from './layouts/DashboardLayout.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import ServicesPage from './pages/ServicesPage.jsx';
import IncidentsPage from './pages/IncidentsPage.jsx';
import AIAnalysisPage from './pages/AIAnalysisPage.jsx';

export default function App() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="services" element={<ServicesPage />} />
          <Route path="incidents" element={<IncidentsPage />} />
          <Route path="ai-analysis" element={<AIAnalysisPage />} />
        </Route>
      </Routes>
    </AnimatePresence>
  );
}
