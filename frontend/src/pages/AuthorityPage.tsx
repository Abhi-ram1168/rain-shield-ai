import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Building2,
  Cross,
  Truck,
} from 'lucide-react';
import { api } from '../services/api';
import { AuthorityData } from '../types';
import { RiskBadge } from '../components/RiskBadge';

interface AuthorityPageProps {
  refreshTick?: number;
}

export const AuthorityPage: React.FC<AuthorityPageProps> = ({ refreshTick = 0 }) => {
  const [authority, setAuthority] = useState<AuthorityData | null>(null);

  const loadAuthorityData = async () => {
    try {
      const res = await api.getAuthority();
      setAuthority(res);
    } catch (err) {
      console.error('Error fetching authority data:', err);
    }
  };

  useEffect(() => {
    loadAuthorityData();
  }, [refreshTick]);

  return (
    <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2C4F]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold font-mono text-white">
              Disaster Management Authority &amp; Dispatch Matrix
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">
              Decision-Support System
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time evacuation prioritization, hospital emergency triage, and municipal infrastructure staging.
          </p>
        </div>
      </div>

      {/* Top Resource KPIs (using nullish coalescing ?? so 0 displays accurately) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 rounded-xl bg-[#0F1A34] border border-red-500/30">
          <div className="text-slate-400 text-xs font-mono uppercase">Critical Zones</div>
          <div className="text-2xl font-bold font-mono text-red-400 mt-1">
            {authority?.critical_zones_count ?? 0}
          </div>
          <p className="text-[10px] text-red-300 mt-0.5 font-mono">P1 — IMMEDIATE</p>
        </div>

        <div className="p-4 rounded-xl bg-[#0F1A34] border border-orange-500/30">
          <div className="text-slate-400 text-xs font-mono uppercase">High Risk Zones</div>
          <div className="text-2xl font-bold font-mono text-orange-400 mt-1">
            {authority?.high_risk_zones_count ?? 0}
          </div>
          <p className="text-[10px] text-orange-300 mt-0.5 font-mono">P2 — HIGH</p>
        </div>

        <div className="p-4 rounded-xl bg-[#0F1A34] border border-[#1E2C4F]">
          <div className="text-slate-400 text-xs font-mono uppercase">Population Exposed</div>
          <div className="text-2xl font-bold font-mono text-white mt-1">
            {(authority?.total_population_exposed ?? 0).toLocaleString()}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">Across monitored wards</p>
        </div>

        <div className="p-4 rounded-xl bg-[#0F1A34] border border-[#1E2C4F]">
          <div className="text-slate-400 text-xs font-mono uppercase">Relief Shelters</div>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">
            {authority?.shelters_available_count ?? 0}
          </div>
          <p className="text-[10px] text-emerald-300 mt-0.5">Ready for Occupancy</p>
        </div>

        <div className="p-4 rounded-xl bg-[#0F1A34] border border-[#1E2C4F]">
          <div className="text-slate-400 text-xs font-mono uppercase">Hospitals on Alert</div>
          <div className="text-2xl font-bold font-mono text-red-400 mt-1">
            {authority?.hospitals_alert_count ?? 0}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">Trauma ICU Monitored</p>
        </div>

        <div className="p-4 rounded-xl bg-[#0F1A34] border border-[#1E2C4F]">
          <div className="text-slate-400 text-xs font-mono uppercase">Road Arterials Cut</div>
          <div className="text-2xl font-bold font-mono text-amber-400 mt-1">
            {authority?.affected_roads_count ?? 0}
          </div>
          <p className="text-[10px] text-amber-300 mt-0.5">Submerged or restricted</p>
        </div>
      </div>

      {/* PRIORITY TABLE */}
      <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1E2C4F] pb-3 mb-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-400" />
              Evacuation Priority Ranking Matrix (P1 &bull; P2 &bull; P3 &bull; P4)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Live hydrological priority ordering across all monitored catchments
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#132042] text-slate-400 font-mono uppercase text-[10px] border-b border-[#1E2C4F]">
              <tr>
                <th className="p-3">Priority Rank</th>
                <th className="p-3">Zone / Sector Name</th>
                <th className="p-3">City</th>
                <th className="p-3">Risk Level</th>
                <th className="p-3">Inundation Risk</th>
                <th className="p-3">Estimated Depth</th>
                <th className="p-3">Population</th>
                <th className="p-3">Recommended Action</th>
                <th className="p-3">Infrastructure Status</th>
                <th className="p-3">Response Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A2A52] text-slate-300">
              {authority?.evacuation_priorities.map((item, idx) => (
                <tr
                  key={idx}
                  className={`hover:bg-[#15244C] transition-colors ${
                    item.priority_rank.includes('P1')
                      ? 'bg-red-950/25 font-semibold'
                      : item.priority_rank.includes('P2')
                      ? 'bg-orange-950/15'
                      : ''
                  }`}
                >
                  <td className="p-3 font-mono font-bold">
                    <span
                      className={`px-2.5 py-1 rounded text-[11px] whitespace-nowrap inline-block ${
                        item.priority_rank.includes('P1')
                          ? 'bg-red-900 text-white font-extrabold border border-red-500 animate-pulse'
                          : item.priority_rank.includes('P2')
                          ? 'bg-orange-900 text-orange-200 border border-orange-600'
                          : item.priority_rank.includes('P3')
                          ? 'bg-amber-950 text-amber-200 border border-amber-600'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {item.priority_rank}
                    </span>
                  </td>
                  <td className="p-3 font-medium text-white">{item.zone_name}</td>
                  <td className="p-3 text-slate-400">{item.city}</td>
                  <td className="p-3">
                    <RiskBadge level={item.risk_level} size="sm" />
                  </td>
                  <td className="p-3 font-mono font-bold text-white">
                    {item.inundation_risk_score ?? item.flood_probability}/100
                  </td>
                  <td className="p-3 font-mono text-cyan-300 font-bold">
                    {item.estimated_depth_range || '0–2 cm'}
                  </td>
                  <td className="p-3 font-mono">{item.population_exposed.toLocaleString()}</td>
                  <td className="p-3">
                    <span
                      className={`font-mono text-xs font-semibold ${
                        item.priority_rank.includes('P1')
                          ? 'text-red-400'
                          : item.priority_rank.includes('P2')
                          ? 'text-orange-300'
                          : 'text-slate-300'
                      }`}
                    >
                      {item.recommended_action || item.action_required}
                    </span>
                  </td>
                  <td className="p-3 text-slate-400 text-[11px]">{item.vulnerable_infrastructure}</td>
                  <td className="p-3 font-mono">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                        item.response_status === 'IN RESPONSE'
                          ? 'bg-red-950 text-red-300 border border-red-600/50'
                          : item.response_status === 'ACKNOWLEDGED'
                          ? 'bg-cyan-950 text-cyan-300 border border-cyan-600/50'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {item.response_status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Infrastructure Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F]">
          <div className="flex items-center gap-2 border-b border-[#1E2C4F] pb-3 mb-3 text-xs font-bold uppercase tracking-wider text-emerald-400 font-mono">
            <Building2 className="w-4 h-4" /> Relief Shelters &amp; Centers
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {authority?.shelters.map((s) => (
              <div key={s.id} className="p-2.5 rounded-lg bg-[#132042] border border-[#1E2C4F]/60 text-xs">
                <div className="flex justify-between font-medium text-white">
                  <span>{s.name}</span>
                  <span className="font-mono text-emerald-400 text-[11px] font-bold">{s.status}</span>
                </div>
                <div className="text-slate-400 text-[11px] mt-1 flex justify-between">
                  <span>Capacity: {s.capacity} persons</span>
                  <span>Occupancy: {s.current_occupancy}</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-1">Helpline: {s.contact}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F]">
          <div className="flex items-center gap-2 border-b border-[#1E2C4F] pb-3 mb-3 text-xs font-bold uppercase tracking-wider text-red-400 font-mono">
            <Cross className="w-4 h-4" /> Emergency Hospitals &amp; Trauma Centers
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {authority?.hospitals.map((h) => (
              <div key={h.id} className="p-2.5 rounded-lg bg-[#132042] border border-[#1E2C4F]/60 text-xs">
                <div className="flex justify-between font-medium text-white">
                  <span>{h.name}</span>
                  <span
                    className={`font-mono text-[11px] font-bold ${
                      h.status === 'ALERT' || h.status === 'CRITICAL'
                        ? 'text-red-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {h.status}
                  </span>
                </div>
                <div className="text-slate-400 text-[11px] mt-1 flex justify-between">
                  <span>Total Beds: {h.total_beds}</span>
                  <span>ICU Available: {h.emergency_icu_available}</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-1">Ambulance: {h.contact}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-[#0F1A34] p-5 border border-[#1E2C4F]">
          <div className="flex items-center gap-2 border-b border-[#1E2C4F] pb-3 mb-3 text-xs font-bold uppercase tracking-wider text-amber-400 font-mono">
            <Truck className="w-4 h-4" /> Causeway &amp; Arterial Roads
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {authority?.roads.map((r) => (
              <div key={r.id} className="p-2.5 rounded-lg bg-[#132042] border border-[#1E2C4F]/60 text-xs">
                <div className="flex justify-between font-medium text-white">
                  <span>{r.name}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                      r.status === 'CLOSED'
                        ? 'bg-red-950 text-red-300 border border-red-700'
                        : r.status === 'RESTRICTED'
                        ? 'bg-amber-950 text-amber-300 border border-amber-700'
                        : 'bg-emerald-950 text-emerald-300'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
                <div className="text-slate-400 text-[11px] mt-1 flex justify-between">
                  <span>Risk: {r.inundation_risk}</span>
                  <span className="font-mono text-cyan-300 font-bold">{r.water_depth_cm} cm water</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
