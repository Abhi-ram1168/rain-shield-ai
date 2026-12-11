import {
  DashboardData,
  LocationData,
  CreateLocationPayload,
  WeatherData,
  PredictionData,
  RiskData,
  AlertData,
  AuthorityData,
  DataSourceItem,
  SimulationResponse,
  MLMetricsData,
  SystemStatusInfo,
  ProviderConfigData,
} from '../types';

const API_BASE =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '');

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const errBody = await res.json();
      if (errBody?.detail) detail = errBody.detail;
    } catch {
      // ignore
    }
    throw new Error(`API error ${res.status}: ${detail}`);
  }
  return res.json();
}

export const api = {
  getHealth: () => fetchJson<SystemStatusInfo>('/api/health'),

  getDashboard: (locationId?: number) =>
    fetchJson<DashboardData>(
      locationId ? `/api/dashboard?location_id=${locationId}` : '/api/dashboard'
    ),

  getLocations: () => fetchJson<LocationData[]>('/api/locations'),

  createLocation: (payload: CreateLocationPayload) =>
    fetchJson<LocationData>('/api/locations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteLocation: (locationId: number) =>
    fetchJson<{ status: string; location_id: number }>(`/api/locations/${locationId}`, {
      method: 'DELETE',
    }),

  getWeather: (locationId?: number) =>
    fetchJson<WeatherData>(
      locationId ? `/api/weather?location_id=${locationId}` : '/api/weather'
    ),

  getRainfallSummary: (locationId?: number) =>
    fetchJson<any>(
      locationId ? `/api/rainfall?location_id=${locationId}` : '/api/rainfall'
    ),

  getPrediction: (locationId?: number) =>
    fetchJson<PredictionData>(
      locationId ? `/api/prediction?location_id=${locationId}` : '/api/prediction'
    ),

  getPredictionMetrics: () =>
    fetchJson<MLMetricsData>('/api/prediction/metrics'),

  getRisk: (locationId?: number) =>
    fetchJson<RiskData>(
      locationId ? `/api/risk?location_id=${locationId}` : '/api/risk'
    ),

  recalculateRisk: (locationId: number, weights: Record<string, number>) =>
    fetchJson<RiskData>('/api/risk/recalculate', {
      method: 'POST',
      body: JSON.stringify({ location_id: locationId, weights }),
    }),

  getAlerts: (level?: string) =>
    fetchJson<AlertData[]>(level ? `/api/alerts?level=${level}` : '/api/alerts'),

  acknowledgeAlert: (alertId: number, status: string = 'ACKNOWLEDGED') =>
    fetchJson<{ status: string; message: string; lifecycle_stage?: string }>(
      `/api/alerts/${alertId}/acknowledge`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      }
    ),

  transitionAlertStage: (alertId: number, stage: string, note?: string) =>
    fetchJson<{ status: string; lifecycle_stage: string; timestamps: Record<string, string | null>; message: string }>(
      `/api/alerts/${alertId}/transition`,
      {
        method: 'POST',
        body: JSON.stringify({ stage, note }),
      }
    ),

  getAuthority: () => fetchJson<AuthorityData>('/api/authority'),

  getDataSources: () => fetchJson<DataSourceItem[]>('/api/data-sources'),

  syncLiveWeather: (locationId?: number) =>
    fetchJson<{
      status: string;
      synced_locations: number;
      total_locations: number;
      providers_active: string[];
      synced_at: string;
    }>(locationId ? `/api/live-sync?location_id=${locationId}` : '/api/live-sync', {
      method: 'POST',
    }),

  getRadarTiles: () =>
    fetchJson<{ tile_url: string | null; timestamp: string | null; status: string }>(
      '/api/radar/tiles'
    ),

  getProviderConfig: () => fetchJson<ProviderConfigData>('/api/providers/config'),

  saveProviderConfig: (openweatherApiKey: string) =>
    fetchJson<{ config: ProviderConfigData; sync: any }>('/api/providers/config', {
      method: 'POST',
      body: JSON.stringify({ openweather_api_key: openweatherApiKey }),
    }),

  getSimulationState: () => fetchJson<any>('/api/simulation/state'),

  simulateHeavyRainfall: (locationId?: number, rainfallSpike: number = 142, intensitySpike: number = 46) =>
    fetchJson<SimulationResponse>('/api/simulate-event', {
      method: 'POST',
      body: JSON.stringify({
        location_id: locationId,
        rainfall_spike_mm: rainfallSpike,
        intensity_spike_mm_hr: intensitySpike,
      }),
    }),

  resetSimulation: () =>
    fetchJson<{ status: string; simulation_active: boolean; message: string }>(
      '/api/simulate-reset',
      {
        method: 'POST',
      }
    ),
};
