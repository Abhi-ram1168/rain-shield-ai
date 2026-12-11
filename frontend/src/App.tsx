import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { MapPage } from './pages/MapPage';
import { PredictionPage } from './pages/PredictionPage';
import { RiskPage } from './pages/RiskPage';
import { AlertsPage } from './pages/AlertsPage';
import { AuthorityPage } from './pages/AuthorityPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DataSourcesPage } from './pages/DataSourcesPage';
import { api } from './services/api';
import { LocationData } from './types';

const MainLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [locations, setLocations] = useState<LocationData[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<number>(1);
  const [activeAlertsCount, setActiveAlertsCount] = useState<number>(0);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const location = useLocation();

  const fetchInit = async () => {
    try {
      const [locsRes, alertsRes] = await Promise.all([
        api.getLocations(),
        api.getAlerts(),
      ]);
      setLocations(locsRes);
      if (locsRes.length > 0 && !locsRes.some((l) => l.id === selectedLocationId)) {
        setSelectedLocationId(locsRes[0].id);
      }
      setActiveAlertsCount(
        alertsRes.filter((a) => !a.acknowledged && (a.level === 'RED' || a.level === 'ORANGE')).length
      );
    } catch (err) {
      console.error('Initial load error:', err);
    }
  };

  useEffect(() => {
    fetchInit();
  }, [refreshTick]);

  const handleDataSynced = () => {
    setRefreshTick((t) => t + 1);
  };

  const handleLocationAdded = (newLoc: LocationData) => {
    setLocations((prev) => [...prev, newLoc]);
    setSelectedLocationId(newLoc.id);
    setRefreshTick((t) => t + 1);
  };

  const isLandingPage = location.pathname === '/';

  return (
    <div className="min-h-screen bg-[#070D1E] text-slate-100 flex flex-col">
      {isLandingPage ? (
        <LandingPage />
      ) : (
        <div className="flex flex-1 overflow-hidden">
          <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

          <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
            <Header
              onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
              locations={locations}
              selectedLocationId={selectedLocationId}
              onSelectLocation={(id) => setSelectedLocationId(id)}
              activeAlertsCount={activeAlertsCount}
              onDataSynced={handleDataSynced}
              onLocationAdded={handleLocationAdded}
            />

            <main className="flex-1 overflow-y-auto bg-[#070D1E]">
              <Routes>
                <Route
                  path="/dashboard"
                  element={
                    <DashboardPage
                      selectedLocationId={selectedLocationId}
                      onSelectLocationId={(id) => setSelectedLocationId(id)}
                      refreshTick={refreshTick}
                    />
                  }
                />
                <Route
                  path="/map"
                  element={
                    <MapPage
                      selectedLocationId={selectedLocationId}
                      onSelectLocationId={(id) => setSelectedLocationId(id)}
                      refreshTick={refreshTick}
                    />
                  }
                />
                <Route
                  path="/prediction"
                  element={
                    <PredictionPage
                      selectedLocationId={selectedLocationId}
                      refreshTick={refreshTick}
                    />
                  }
                />
                <Route
                  path="/risk"
                  element={
                    <RiskPage
                      selectedLocationId={selectedLocationId}
                      refreshTick={refreshTick}
                    />
                  }
                />
                <Route path="/alerts" element={<AlertsPage refreshTick={refreshTick} />} />
                <Route path="/authority" element={<AuthorityPage refreshTick={refreshTick} />} />
                <Route
                  path="/analytics"
                  element={
                    <AnalyticsPage
                      selectedLocationId={selectedLocationId}
                      refreshTick={refreshTick}
                    />
                  }
                />
                <Route path="/data-sources" element={<DataSourcesPage refreshTick={refreshTick} />} />
              </Routes>
            </main>
          </div>
        </div>
      )}
    </div>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <MainLayout />
    </BrowserRouter>
  );
}

export default App;
