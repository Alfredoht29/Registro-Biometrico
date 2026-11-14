import React from 'react';
import { Camera, Users, History, Settings, ShieldCheck } from 'lucide-react';

export default function Navbar({ activeTab, setActiveTab, tenantConfig }) {
  const companyName = tenantConfig?.company_name || 'Control Biométrico';
  const logoUrl = tenantConfig?.logo_url;
  const primaryColor = tenantConfig?.primary_color || '#2563eb';

  const navItems = [
    { id: 'attendance', label: 'Kiosko / Marcaje', icon: Camera },
    { id: 'employees', label: 'Empleados', icon: Users },
    { id: 'logs', label: 'Historial', icon: History },
    { id: 'settings', label: 'Ajustes', icon: Settings },
  ];

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo y Nombre de Empresa (Whitelabel Dinámico) */}
          <div className="flex items-center space-x-3">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={companyName}
                className="h-10 w-10 object-contain rounded-md border border-slate-200 p-0.5"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <div
                className="h-10 w-10 rounded-lg flex items-center justify-center text-white font-bold text-lg shadow"
                style={{ backgroundColor: primaryColor }}
              >
                {companyName.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <span className="text-lg font-bold text-slate-900 tracking-tight block leading-tight">
                {companyName}
              </span>
              <div className="flex items-center space-x-1.5 text-xs text-emerald-600 font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>On-Premise Local</span>
              </div>
            </div>
          </div>

          {/* Menú de Navegación */}
          <nav className="flex space-x-1 sm:space-x-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? 'text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                  style={isActive ? { backgroundColor: primaryColor } : {}}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
