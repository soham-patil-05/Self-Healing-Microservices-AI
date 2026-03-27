import { useState, useCallback } from 'react';
import { useWebSocket }    from './hooks/useWebSocket';
import ServiceHealthGrid   from './components/ServiceHealthGrid';
import AlertFeed           from './components/AlertFeed';
import AIAnalysisPanel     from './components/AIAnalysisPanel';
import RecoveryLog         from './components/RecoveryLog';

export default function App() {
  const [services,         setServices]        = useState({});
  const [alerts,           setAlerts]          = useState([]);
  const [recoveries,       setRecoveries]      = useState([]);
  const [activeIncident,   setActiveIncident]  = useState(null);

  useWebSocket(useCallback((type, payload) => {
    switch (type) {
      case 'metrics':
        setServices(p => ({ ...p, [payload.serviceName]: payload }));
        break;
      case 'alert':
        setAlerts(p => [payload, ...p]);
        setActiveIncident(payload);
        break;
      case 'ai_analysis':
        setAlerts(p => p.map(a => a.id === payload.incidentId
          ? { ...a, aiAnalysis: payload.analysis } : a));
        setActiveIncident(p => p?.id === payload.incidentId
          ? { ...p, aiAnalysis: payload.analysis } : p);
        break;
      case 'recovery':
        setRecoveries(p => [payload, ...p]);
        break;
      case 'resolved':
        setAlerts(p => p.map(a => a.id === payload.id ? { ...a, status: 'RESOLVED' } : a));
        break;
    }
  }, []));

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6 space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">🛡️ Self-Healing Microservices</h1>
        <span className="text-xs text-gray-500">
          Mode: {import.meta.env.VITE_HEALING_MODE || 'SUGGEST'}
        </span>
      </header>

      <ServiceHealthGrid services={services} />

      <div className="grid grid-cols-2 gap-6">
        <AlertFeed alerts={alerts} onSelect={setActiveIncident} />
        <AIAnalysisPanel incident={activeIncident} />
      </div>

      <RecoveryLog recoveries={recoveries} />
    </div>
  );
}
