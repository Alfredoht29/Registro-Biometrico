import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Settings, Save, CheckCircle, RefreshCw, Sparkles, Building, Image, Palette } from 'lucide-react';

export default function SettingsView({ tenantConfig, onConfigUpdated }) {
  const [form, setForm] = useState({
    company_name: '',
    logo_url: '',
    primary_color: '#2563eb',
  });
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (tenantConfig) {
      setForm({
        company_name: tenantConfig.company_name || 'Acme Corp On-Premise',
        logo_url: tenantConfig.logo_url || '',
        primary_color: tenantConfig.primary_color || '#2563eb',
      });
    }
  }, [tenantConfig]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess(false);

    try {
      const updated = await api.updateConfig(form);
      setSuccess(true);
      if (onConfigUpdated) {
        onConfigUpdated(updated);
      }
      setTimeout(() => setSuccess(false), 4000);
    } catch (err) {
      setError(err.message || 'Error al guardar la configuración');
    } finally {
      setSaving(false);
    }
  };

  const presetColors = [
    '#2563eb', // Azul
    '#059669', // Esmeralda
    '#7c3aed', // Violeta
    '#ea580c', // Naranja
    '#0f172a', // Slate Oscuro
    '#dc2626', // Rojo
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
          Ajustes Corporativos y Whitelabel
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Personaliza la identidad visual del sistema On-Premise (marca, logotipo y paleta de colores).
        </p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
        {success && (
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-xl flex items-center space-x-2 animate-fade-in">
            <CheckCircle className="w-5 h-5 flex-shrink-0 text-emerald-600" />
            <span>Configuración Whitelabel actualizada correctamente en el servidor local.</span>
          </div>
        )}

        {error && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Nombre de la Empresa */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Nombre de la Empresa / Organización *
            </label>
            <div className="relative">
              <Building className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                required
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium"
                placeholder="Ej. Acme Logistics de México"
              />
            </div>
            <p className="text-xs text-slate-400 mt-1.5">
              Aparecerá en el encabezado, kiosko de marcaje y reportes.
            </p>
          </div>

          {/* URL del Logo Corporativo */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              URL del Logotipo Corporativo
            </label>
            <div className="relative">
              <Image className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="url"
                value={form.logo_url}
                onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                placeholder="https://miempresa.com/logo.png"
              />
            </div>
            <p className="text-xs text-slate-400 mt-1.5">
              URL directa a imagen PNG o SVG con fondo transparente.
            </p>
          </div>

          {/* Color Primario / Tema */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Color Primario de la Interfaz
            </label>
            <div className="flex items-center space-x-3 mb-3">
              <input
                type="color"
                value={form.primary_color}
                onChange={(e) => setForm({ ...form, primary_color: e.target.value })}
                className="w-10 h-10 rounded-lg cursor-pointer border border-slate-200 p-0.5"
              />
              <span className="font-mono text-sm font-semibold text-slate-700">{form.primary_color}</span>
            </div>

            <div className="flex space-x-2">
              {presetColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setForm({ ...form, primary_color: color })}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    form.primary_color === color ? 'scale-110 border-slate-900 shadow' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          {/* Vista Previa del Header Whitelabel */}
          <div className="pt-4 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-3">
              Vista Previa en Vivo
            </span>
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                {form.logo_url ? (
                  <img
                    src={form.logo_url}
                    alt="Logo Preview"
                    className="h-10 w-10 object-contain rounded border border-slate-200"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div
                    className="h-10 w-10 rounded-lg text-white font-bold flex items-center justify-center text-lg"
                    style={{ backgroundColor: form.primary_color }}
                  >
                    {(form.company_name || 'A').charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {form.company_name || 'Nombre de Empresa'}
                  </h4>
                  <p className="text-[11px] text-emerald-600 font-semibold">● Servidor On-Premise Activo</p>
                </div>
              </div>
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-white text-xs font-bold shadow"
                style={{ backgroundColor: form.primary_color }}
              >
                Botón Demo
              </button>
            </div>
          </div>

          {/* Botón Guardar */}
          <div className="pt-4 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center space-x-2 px-6 py-2.5 rounded-xl font-bold text-white text-sm shadow hover:opacity-95 transition"
              style={{ backgroundColor: form.primary_color }}
            >
              {saving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Guardando Cambios...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Guardar Configuración</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
