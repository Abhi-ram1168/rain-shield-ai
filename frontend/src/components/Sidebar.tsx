import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  MapPin,
  CloudRain,
  AlertTriangle,
  BellRing,
  ShieldAlert,
  BarChart3,
  Database,
  Info,
  Shield,
} from 'lucide-react';

interface SidebarProps {
  isOpen: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const navItems = [
    { to: '/dashboard', label: 'Command Center', icon: LayoutDashboard },
    { to: '/map', label: 'GIS Risk Map', icon: MapPin },
    { to: '/prediction', label: 'Rainfall Prediction', icon: CloudRain },
    { to: '/risk', label: 'Flood Risk Engine', icon: AlertTriangle },
    { to: '/alerts', label: 'Early Warnings', icon: BellRing },
    { to: '/authority', label: 'Authority Support', icon: ShieldAlert },
    { to: '/analytics', label: 'Analytics & Trends', icon: BarChart3 },
    { to: '/data-sources', label: 'Live Data Feeds', icon: Database },
    { to: '/', label: 'Platform Overview', icon: Info },
  ];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-screen w-64 bg-[#070D1E] border-r border-[#162347] flex flex-col transition-transform duration-300 lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-[#162347] flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-cyan-600/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-sm tracking-wide text-white font-mono">
              RAIN-SHIELD AI
            </h1>
            <p className="text-[10px] uppercase font-mono tracking-wider text-cyan-400/90 font-medium">
              Hydrological Command
            </p>
          </div>
        </div>

        <div className="px-4 py-2 bg-[#0A1226] border-b border-[#162347]/50">
          <p className="text-[11px] text-slate-400 italic">
            "Predict the rain. Map the risk. Warn before the flood."
          </p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#111D38] border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-[#162347] bg-[#0A1226]/80 text-[11px]">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-mono font-bold text-emerald-400 text-[10px] uppercase tracking-wider">
              LIVE TELEMETRY ACTIVE
            </span>
          </div>
          <p className="text-slate-400 text-[10px] leading-tight">
            Open-Meteo NWP, GloFAS river discharge, RainViewer radar & ML inference.
          </p>
        </div>
      </aside>
    </>
  );
};
