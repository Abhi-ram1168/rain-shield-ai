import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { api } from '../services/api';
import { DashboardData } from '../types';

interface AnalyticsPageProps {
  selectedLocationId: number;
  refreshTick?: number;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  selectedLocationId,
  refreshTick = 0,
}) => {
  const [data, setData] = useState<DashboardData | null>(null);

  const loadData = async () => {
    try {
      const res = await api.getDashboard(selectedLocationId);
      setData(res);
    } catch (err) {
      console.error('Error fetching analytics data:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedLocationId, refreshTick]);

  if (!data) return null;

  const histVsPredData =
    data.hourly_series && data.hourly_series.length > 0
      ? data.hourly_series
      : [
          {
            time: 'Now',
            historical: data.kpi.current_rainfall,
            predicted: data.kpi.current_rainfall,
            intensity: data.kpi.rainfall_intensity,
            type: 'Current',
          },
        ];

  const riskTrendData = data.flood_probability_curve.map((pt) => ({
    horizon: pt.time,
    riskScore: pt.inundation_score ?? pt.probability,
    threshold: 75,
  }));

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2C4F]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold font-mono text-white">
              Live Precipitation &amp; Hydrological Trend Analytics
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">
              {data.location.name}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real observed past-6h precipitation trajectory combined with NWP &amp; ML +6h forecast horizon.
          </p>
        </div>
      </div>

      {/* Historical vs Predicted Rainfall Chart */}
      <div className="p-5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F]">
        <div className="flex items-center justify-between border-b border-[#1E2C4F] pb-3 mb-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
              Observed vs Forecast Cumulative Rainfall (12-Hour Window)
            </h3>
            <p className="text-[11px] text-slate-400">
              Live hourly observations (Past 6h) vs NWP &amp; Random Forest horizon (Next 6h)
            </p>
          </div>
          <span className="text-xs font-mono text-cyan-400">Live Hourly Series</span>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={histVsPredData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1A2A52" />
              <XAxis dataKey="time" stroke="#64748B" fontSize={11} fontStyle="mono" />
              <YAxis stroke="#64748B" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#070D1E',
                  borderColor: '#1E2C4F',
                  borderRadius: '8px',
                  fontSize: '11px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              <Line
                type="monotone"
                dataKey="historical"
                name="Observed Precipitation (mm)"
                stroke="#38BDF8"
                strokeWidth={3}
                dot={{ r: 4, fill: '#38BDF8' }}
                activeDot={{ r: 6 }}
              />
              <Line
                type="monotone"
                dataKey="predicted"
                name="Forecast Precipitation (mm)"
                stroke="#F59E0B"
                strokeWidth={3}
                strokeDasharray="5 5"
                dot={{ r: 4, fill: '#F59E0B' }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Two Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F]">
          <div className="flex items-center justify-between border-b border-[#1E2C4F] pb-3 mb-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                Inundation Risk Score vs Critical Threshold (75)
              </h3>
              <p className="text-[11px] text-slate-400">Temporal inundation risk response curve</p>
            </div>
            <span className="text-xs font-mono text-red-400 font-bold">Critical: 75/100</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={riskTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="riskGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EF4444" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#EF4444" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1A2A52" />
                <XAxis dataKey="horizon" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070D1E',
                    borderColor: '#1E2C4F',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="riskScore"
                  name="Inundation Risk Score"
                  stroke="#EF4444"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#riskGrad)"
                />
                <Line
                  type="monotone"
                  dataKey="threshold"
                  name="Critical Threshold"
                  stroke="#F59E0B"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-[#0F1A34] border border-[#1E2C4F]">
          <div className="flex items-center justify-between border-b border-[#1E2C4F] pb-3 mb-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
                Hourly Precipitation Rate (mm/hr)
              </h3>
              <p className="text-[11px] text-slate-400">Live observed &amp; forecast hourly intensity</p>
            </div>
            <span className="text-xs font-mono text-cyan-400">mm/hr</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={histVsPredData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1A2A52" />
                <XAxis dataKey="time" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070D1E',
                    borderColor: '#1E2C4F',
                    borderRadius: '8px',
                    fontSize: '11px',
                  }}
                />
                <Bar
                  dataKey="intensity"
                  name="Precipitation Rate (mm/hr)"
                  fill="#38BDF8"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
