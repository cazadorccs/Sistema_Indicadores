import React, { useState, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Flame,
  Globe,
  Hash,
  Key,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  Map as MapIcon,
  RefreshCw,
  Server,
  Tv,
  X,
  GitBranch,
  Shield,
  Archive
} from 'lucide-react';
import {
  CriticalTowerStatus,
  ExecutiveCLevelDashboardData,
  IndicatorModule,
  MacroIndicadorCLevel,
  MunicipalityData,
  OpinionMatrixAlert,
  RACIRole,
  FullWeeklyReport
} from '../../types';
import { SystemConfiguration } from '../../config/systemConfig';
import { VenezuelaLeafletMap } from '../VenezuelaLeafletMap';
import {
  MINISTER_VIEWS,
  MinisterView,
  describeSemaforo,
  selectPriorityMacroIndicators
} from '../../utils/dashboardView';
import { CorteLifecycleManager } from '../CorteLifecycleManager';

interface ExecutiveSinglePaneDashboardProps {
  currentRole: RACIRole;
  onNavigate: (module: IndicatorModule) => void;
  onOpenBoletinEjecutivo?: () => void;
  municipalities?: MunicipalityData[];
  criticalTowers?: CriticalTowerStatus[];
  opinionAlerts?: OpinionMatrixAlert[];
  systemConfig?: SystemConfiguration;
}

const VIEW_ICONS: Record<MinisterView, React.ComponentType<{ className?: string }>> = {
  RESUMEN: LayoutDashboard,
  MAPA: MapIcon,
  AREAS: LayoutGrid,
  CICLO: GitBranch
};

function formatMacroValue(macro: MacroIndicadorCLevel): string {
  if (typeof macro.valor !== 'number') return String(macro.valor);
  return macro.unidad === 'indice' ? macro.valor.toFixed(3) : String(macro.valor);
}

function semaforoCardClass(semaforo: MacroIndicadorCLevel['semaforo']): string {
  if (semaforo === 'ROJO') return 'border-rose-300 bg-rose-50/60';
  if (semaforo === 'AMARILLO') return 'border-amber-300 bg-amber-50/60';
  return 'border-slate-200 bg-white';
}

function semaforoBadgeClass(semaforo: MacroIndicadorCLevel['semaforo']): string {
  if (semaforo === 'ROJO') return 'bg-rose-600 text-white';
  if (semaforo === 'AMARILLO') return 'bg-amber-500 text-slate-950';
  return 'bg-emerald-600 text-white';
}

export const ExecutiveSinglePaneDashboard: React.FC<ExecutiveSinglePaneDashboardProps> = ({
  currentRole,
  onNavigate,
  onOpenBoletinEjecutivo,
  municipalities = [],
  criticalTowers = [],
  opinionAlerts = [],
  systemConfig
}) => {
  const [data, setData] = useState<ExecutiveCLevelDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeView, setActiveView] = useState<MinisterView>('RESUMEN');
  const [showAllMacro, setShowAllMacro] = useState(false);
  const [isRefrendoModalOpen, setIsRefrendoModalOpen] = useState(false);
  const [isHistorialModalOpen, setIsHistorialModalOpen] = useState(false);
  const [sellosHistoricos, setSellosHistoricos] = useState<any[]>([]);
  const [ultimoSello, setUltimoSello] = useState<any | null>(null);
  const [submittingRefrendo, setSubmittingRefrendo] = useState(false);
  const [closingCorte, setClosingCorte] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [refrendoForm, setRefrendoForm] = useState({
    firmante: currentRole === 'MAXIMA_AUTORIDAD' ? 'Máxima Autoridad' : 'Viceministro de Gestión Comunicacional',
    cargo: currentRole === 'MAXIMA_AUTORIDAD'
      ? 'Ministro del Poder Popular para la Comunicación e Información'
      : 'Viceministro de Planificación y Estrategia Comunicacional',
    cedula: 'V-90000024',
    comentarios: 'Corte semanal revisado y refrendado conforme a los estándares de efectividad comunicacional y resiliencia de la plataforma del Estado.'
  });

  // Mock data para el lifecycle manager (en producción vendría de API)
  const [auditEvents] = useState<any[]>([
    { id: 1, timestamp: new Date().toISOString(), event_type: 'CORTE_CREADO', actor_id: 'sistema', actor_role: 'SYSTEM', entity_type: 'CORTE', entity_id: '1', result: 'SUCCESS', severity: 'BAJA', event_hash: 'sha256_abc123...', previous_hash: 'GENESIS', payload_json: {} },
    { id: 2, timestamp: new Date().toISOString(), event_type: 'CAPTURA_GUARDADA', actor_id: 'dir_operaciones', actor_role: 'DIRECTOR_OPERACIONES', entity_type: 'CAPTURA', entity_id: 'cap_001', result: 'SUCCESS', severity: 'BAJA', event_hash: 'sha256_def456...', previous_hash: 'sha256_abc123...', payload_json: {} },
    { id: 3, timestamp: new Date().toISOString(), event_type: 'CIERRE_CORTE', actor_id: 'dir_operaciones', actor_role: 'DIRECTOR_OPERACIONES', entity_type: 'CORTE', entity_id: '1', result: 'SUCCESS', severity: 'MEDIA', event_hash: 'sha256_ghi789...', previous_hash: 'sha256_def456...', payload_json: {} },
    { id: 4, timestamp: new Date().toISOString(), event_type: 'REFRENDO_MINISTERIAL', actor_id: 'ministro', actor_role: 'MAXIMA_AUTORIDAD', entity_type: 'CORTE', entity_id: '1', result: 'SUCCESS', severity: 'ALTA', event_hash: 'sha256_jkl012...', previous_hash: 'sha256_ghi789...', payload_json: {} },
    { id: 5, timestamp: new Date().toISOString(), event_type: 'AUDITORIA_VERIFICACION', actor_id: 'control', actor_role: 'CONTROL', entity_type: 'CORTE', entity_id: '1', result: 'SUCCESS', severity: 'MEDIA', event_hash: 'sha256_mno345...', previous_hash: 'sha256_jkl012...', payload_json: {} },
    { id: 6, timestamp: new Date().toISOString(), event_type: 'ARCHIVADO', actor_id: 'sistema', actor_role: 'SYSTEM', entity_type: 'CORTE', entity_id: '1', result: 'SUCCESS', severity: 'BAJA', event_hash: 'sha256_pqr678...', previous_hash: 'sha256_mno345...', payload_json: {} },
  ]);

  const [archivedCortes] = useState<any[]>([
    { id: 1, ano: 2025, semana: 34, enteAdscrito: 'VTV', estado: 'ARCHIVADO', fecha_cierre: '2025-08-20T10:00:00Z', sello_oficial_sha256: 'sha256_a1b2c3d4e5f6...', refrendado_por: 'Ministro', kpi_snapshot_json: { IEC: 0.847 } },
    { id: 2, ano: 2025, semana: 33, enteAdscrito: 'RNV', estado: 'REFRENDADO', fecha_cierre: '2025-08-13T10:00:00Z', sello_oficial_sha256: 'sha256_b2c3d4e5f6a7...', refrendado_por: 'Ministro', kpi_snapshot_json: { IEC: 0.832 } },
    { id: 3, ano: 2025, semana: 32, enteAdscrito: 'YVKE', estado: 'AUDITADO', fecha_cierre: '2025-08-06T10:00:00Z', sello_oficial_sha256: 'sha256_c3d4e5f6a7b8...', refrendado_por: 'Ministro', kpi_snapshot_json: { IEC: 0.815 } },
    { id: 4, ano: 2025, semana: 31, enteAdscrito: 'CONATEL', estado: 'ARCHIVADO', fecha_cierre: '2025-07-30T10:00:00Z', sello_oficial_sha256: 'sha256_d4e5f6a7b8c9...', refrendado_por: 'Ministro', kpi_snapshot_json: { IEC: 0.798 } },
  ]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/dashboards/c-level');
      const json = await res.json();
      if (json.success) {
        setData(json);
      }
    } catch (err) {
      console.error('Error fetching C-level dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSellos = async () => {
    try {
      const res = await fetch('/api/dashboards/c-level/sellos-historicos');
      const json = await res.json();
      if (json.success && json.sellos) {
        setSellosHistoricos(json.sellos);
        if (json.sellos.length > 0) {
          setUltimoSello(json.sellos[0]);
        }
      }
    } catch (e) {
      console.warn('Error fetching sellos:', e);
    }
  };

  useEffect(() => {
    fetchData();
    fetchSellos();
  }, []);

  const handleRefrendar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmittingRefrendo(true);
      const res = await fetch('/api/dashboards/c-level/refrendo-ministerial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // El backend deriva firmante, cédula y cargo desde la sesión verificada.
          observaciones: refrendoForm.comentarios
        })
      });

      const result = await res.json();
      if (result.success && result.sello) {
        setUltimoSello(result.sello);
        setToastMsg(`¡Sello Criptográfico ${result.sello.selloId} generado con éxito!`);
        setIsRefrendoModalOpen(false);
        fetchSellos();
        setTimeout(() => setToastMsg(null), 5000);
      } else {
        alert(result.error || 'No se pudo generar el refrendo ministerial.');
      }
    } catch (err) {
      console.error(err);
      alert('Error en conexión al refrendar.');
    } finally {
      setSubmittingRefrendo(false);
    }
  };

  const handleCerrarCorte = async () => {
    if (!data) return;
    setClosingCorte(true);
    try {
      const semana = data.resumenEjecutivo.semanaEpidemiologica;
      const ano = new Date().getFullYear();
      const response = await fetch('/api/v1/cortes/cerrar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ semana, ano })
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        alert(result.error || 'No fue posible cerrar el corte actual.');
        return;
      }

      setToastMsg(result.mensaje || 'Corte cerrado formalmente. Ya puede refrendarlo.');
      setTimeout(() => setToastMsg(null), 5000);
    } catch {
      alert('Error de conexión al cerrar el corte.');
    } finally {
      setClosingCorte(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 3000);
  };

  const canSign = currentRole === 'MAXIMA_AUTORIDAD';
  const estadoGeneral = data?.resumenEjecutivo.estadoGeneralSemaforo || 'VERDE';
  const semana = data?.resumenEjecutivo.semanaEpidemiologica || 35;
  const priorityMacros = selectPriorityMacroIndicators(data?.macroIndicadores, 4);
  const alertas = data?.alertasDirectasPresidencia || [];
  const alertasVisibles = alertas.slice(0, 3);

  const estadoBadgeClass =
    estadoGeneral === 'ROJO'
      ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
      : estadoGeneral === 'AMARILLO'
        ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
        : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40';

  return (
    <div className="space-y-5 pb-12">
      {/* Encabezado: identidad del tablero y acciones principales */}
      <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-amber-950 rounded-2xl p-5 sm:p-6 border border-amber-500/30 shadow-2xl text-white">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start space-x-4">
            <div className="p-3 bg-gradient-to-br from-amber-500 to-amber-600 rounded-xl text-slate-950 shadow-lg font-black text-xl">
              C-1
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40">
                  Centro de Mando Ministerial
                </span>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${estadoBadgeClass}`}>
                  Estado general: {estadoGeneral}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-white mt-1">
                Tablero Ejecutivo de Alto Nivel
              </h1>
              <p className="text-xs text-slate-300 mt-0.5 max-w-2xl">
                Vista breve para la Máxima Autoridad: estado del corte, señales que requieren atención y acceso ordenado al detalle.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {onOpenBoletinEjecutivo && (
              <button
                onClick={onOpenBoletinEjecutivo}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 rounded-lg font-bold transition-all cursor-pointer shadow-md"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Boletín PDF</span>
              </button>
            )}

            {canSign && (
              <button
                onClick={() => setIsRefrendoModalOpen(true)}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-lg font-bold transition-all cursor-pointer shadow-md border border-emerald-400/40"
              >
                <Key className="w-3.5 h-3.5" />
                <span>Refrendo Ministerial</span>
              </button>
            )}

            <button
              onClick={() => setIsHistorialModalOpen(true)}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg transition-all cursor-pointer border border-amber-500/30"
            >
              <Award className="w-3.5 h-3.5" />
              <span>Sellos ({sellosHistoricos.length})</span>
            </button>

            <button
              onClick={fetchData}
              disabled={loading}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        {/* Franja de estado del corte */}
        <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-400">Semana Epidemiológica:</span>
            <span className="px-2 py-0.5 rounded bg-slate-800 font-bold text-white">N° {semana}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Corte:</span>
            <span className="text-slate-200 font-medium">{data?.resumenEjecutivo.fechaCorte || 'Sin fecha'}</span>
          </div>
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-400">Refrendo:</span>
            <span className={`font-semibold ${ultimoSello ? 'text-emerald-300' : 'text-amber-300'}`}>
              {ultimoSello ? 'Sellado' : 'Pendiente'}
            </span>
          </div>
        </div>
      </div>

      {/* Selector de vistas: Resumen | Mapa | Áreas */}
      <div
        role="tablist"
        aria-label="Vistas del tablero ministerial"
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-1.5 grid grid-cols-1 sm:grid-cols-3 gap-1.5"
      >
        {MINISTER_VIEWS.map(view => {
          const Icon = VIEW_ICONS[view.id];
          const isActive = activeView === view.id;
          return (
            <button
              key={view.id}
              type="button"
              role="tab"
              id={`minister-tab-${view.id.toLowerCase()}`}
              aria-selected={isActive}
              aria-controls={`minister-panel-${view.id.toLowerCase()}`}
              onClick={() => setActiveView(view.id)}
              className={`text-left rounded-xl px-3.5 py-2.5 transition-all cursor-pointer border ${
                isActive
                  ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                  : 'bg-white border-transparent text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-400' : 'text-slate-500'}`} />
                <span className="text-xs font-bold">{view.label}</span>
              </div>
              <p className={`text-[10px] mt-0.5 leading-snug ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                {view.description}
              </p>
            </button>
          );
        })}
      </div>

      {toastMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{toastMsg}</span>
          </div>
        </div>
      )}

      {/* VISTA 1: RESUMEN */}
      {activeView === 'RESUMEN' && (
        <div
          role="tabpanel"
          id="minister-panel-resumen"
          aria-labelledby="minister-tab-resumen"
          className="space-y-5"
        >
          <section>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-amber-600" />
                <span>Señales prioritarias</span>
              </h2>
              <span className="text-[11px] text-slate-500">
                Primero lo que no está en meta; el resto queda en «Ver los 8 macroindicadores».
              </span>
            </div>

            {priorityMacros.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                No hay macroindicadores disponibles para este corte.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {priorityMacros.map(macro => (
                  <article
                    key={macro.id}
                    className={`p-4 rounded-xl border shadow-sm space-y-2 flex flex-col justify-between ${semaforoCardClass(macro.semaforo)}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${macro.codigo === 'IEC' ? 'bg-amber-600 text-white' : 'bg-slate-900 text-white'}`}>
                          {macro.codigo}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${semaforoBadgeClass(macro.semaforo)}`}>
                          {describeSemaforo(macro.semaforo)}
                        </span>
                      </div>
                      <h3 className="text-xs font-bold text-slate-900 mt-2 line-clamp-2">{macro.nombre}</h3>
                      <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{macro.descripcionCorta}</p>
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-black text-slate-900">{formatMacroValue(macro)}</span>
                          <span className="text-xs font-semibold text-slate-500">{macro.unidad}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 text-right">
                          Meta: <strong className="text-slate-600">{macro.meta}{macro.unidad}</strong>
                        </span>
                      </div>
                      <div className="mt-1 text-[10px] text-slate-500 flex items-center gap-1">
                        {macro.deltaSemanaAnterior > 0 ? (
                          <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <ArrowDownRight className="w-3 h-3 text-rose-600" />
                        )}
                        <span>{macro.deltaSemanaAnterior > 0 ? '+' : ''}{macro.deltaSemanaAnterior}{macro.unidad} vs. semana anterior</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-500" />
                  <span>Contingencias que requieren conocimiento</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Solo los eventos de mayor relevancia para el Despacho.
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 self-start sm:self-auto">
                {alertas.length} en total
              </span>
            </div>

            {alertasVisibles.length === 0 ? (
              <p className="text-sm text-slate-500">No hay contingencias registradas para este corte.</p>
            ) : (
              <div className="space-y-3">
                {alertasVisibles.map(alr => (
                  <div key={alr.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          alr.severidad === 'CRITICO' ? 'bg-rose-600 text-white' : alr.severidad === 'ALTO' ? 'bg-amber-600 text-white' : 'bg-blue-600 text-white'
                        }`}>
                          {alr.severidad}
                        </span>
                        <span className="font-bold text-slate-900">{alr.titulo}</span>
                        <span className="text-slate-400 text-[11px]">({alr.ente} - {alr.fecha})</span>
                      </div>
                      <p className="text-slate-600 text-[11px]">{alr.descripcion}</p>
                    </div>
                    <div className="text-left sm:text-right shrink-0">
                      <span className="text-[11px] font-semibold text-slate-800 bg-white px-2.5 py-1 rounded-md border border-slate-200">
                        {alr.accionRequerida}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-gradient-to-r from-slate-900 via-amber-950/40 to-slate-900 rounded-2xl p-5 border border-amber-500/30 shadow-lg text-white">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start space-x-3.5">
                <div className="p-2.5 bg-amber-500/20 border border-amber-500/40 rounded-xl text-amber-400">
                  <Lock className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Certificación del corte — Semana N° {semana}
                  </h3>
                  {ultimoSello ? (
                    <div className="mt-1.5 space-y-1">
                      <p className="text-xs text-slate-300">
                        Sellado por <strong>{ultimoSello.firmante}</strong> ({ultimoSello.cargo}).
                      </p>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <Hash className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="font-mono text-[10px] text-slate-300 truncate max-w-xl">{ultimoSello.sha256}</span>
                        <button
                          onClick={() => copyToClipboard(ultimoSello.sha256)}
                          className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[10px] flex items-center gap-1 transition-all cursor-pointer border border-slate-700 shrink-0"
                        >
                          {copiedHash ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedHash ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-300 mt-1">
                      El corte aún no tiene refrendo ministerial. La firma congela e indexa la medición; no sustituye una firma no repudiable sin PKI institucional.
                    </p>
                  )}
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2">
                {ultimoSello ? (
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold text-xs flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Refrendado</span>
                  </span>
                ) : canSign ? (
                  <button
                    onClick={() => setIsRefrendoModalOpen(true)}
                    className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl text-xs transition-all cursor-pointer shadow-md flex items-center gap-1.5"
                  >
                    <Key className="w-4 h-4" />
                    <span>Firmar ahora</span>
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          <section>
            <button
              type="button"
              onClick={() => setShowAllMacro(prev => !prev)}
              aria-expanded={showAllMacro}
              aria-controls="macro-completo"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {showAllMacro ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>{showAllMacro ? 'Ocultar los 8 macroindicadores' : 'Ver los 8 macroindicadores del corte'}</span>
            </button>

            {showAllMacro && (
              <div id="macro-completo" className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(data?.macroIndicadores || []).map(macro => (
                  <article key={macro.id} className={`p-3.5 rounded-xl border shadow-sm ${semaforoCardClass(macro.semaforo)}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900 text-white">{macro.codigo}</span>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${semaforoBadgeClass(macro.semaforo)}`}>
                        {describeSemaforo(macro.semaforo)}
                      </span>
                    </div>
                    <h4 className="text-[11px] font-bold text-slate-900 mt-1.5 line-clamp-2">{macro.nombre}</h4>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <span className="text-lg font-black text-slate-900">{formatMacroValue(macro)}<span className="text-[10px] font-semibold text-slate-500 ml-0.5">{macro.unidad}</span></span>
                      <span className="text-[9px] text-slate-400">Meta {macro.meta}{macro.unidad}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* SECCIÓN: Ciclo de Vida del Corte (Acceso Rápido en Resumen) */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
              <GitBranch className="w-4 h-4 text-purple-600" />
              <span>Ciclo de Vida del Corte Semanal</span>
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Gestión completa del ciclo: Captura → Cierre → Refrendo → Auditoría → Archivo
            </p>
            <CorteLifecycleManager
              currentReport={data as any}
              currentRole={currentRole}
              currentUser={{ nombre: 'Usuario', cedula: 'V-12345678' }}
              auditEvents={auditEvents}
              archivedCortes={archivedCortes}
            />
          </section>
        </div>
      )}

      {/* VISTA 2: MAPA */}
      {activeView === 'MAPA' && (
        <div
          role="tabpanel"
          id="minister-panel-mapa"
          aria-labelledby="minister-tab-mapa"
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3"
        >
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <MapIcon className="w-4 h-4 text-blue-600" />
              <span>Mapa de cobertura y despliegue operativo</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Es la misma capa cartográfica del Tablero Principal. Se conserva aquí para alternar sin duplicar el mapa.
            </p>
          </div>
          <VenezuelaLeafletMap
            municipalities={municipalities}
            criticalTowers={criticalTowers}
            opinionAlerts={opinionAlerts}
            systemConfig={systemConfig}
          />
        </div>
      )}

      {/* VISTA 3: ÁREAS */}
      {activeView === 'AREAS' && (
        <div
          role="tabpanel"
          id="minister-panel-areas"
          aria-labelledby="minister-tab-areas"
          className="space-y-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-600" />
              <span>Tableros especializados por área</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Entra al detalle solo cuando lo necesites. Cada área conserva su propio tablero y sus permisos.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => onNavigate('DASHBOARD_CIBERDEFENSA')}
              className="p-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-left transition-all cursor-pointer group shadow-sm"
            >
              <div className="flex items-center justify-between">
                <Flame className="w-6 h-6 text-rose-500 group-hover:scale-110 transition-transform" />
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900" />
              </div>
              <div className="font-bold text-sm text-slate-900 mt-2">Ciberdefensa</div>
              <p className="text-xs text-slate-500 mt-0.5">Amenazas [DA-01], neutralización y contranarrativas.</p>
            </button>

            <button
              onClick={() => onNavigate('DASHBOARD_NOC')}
              className="p-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-left transition-all cursor-pointer group shadow-sm"
            >
              <div className="flex items-center justify-between">
                <Server className="w-6 h-6 text-blue-500 group-hover:scale-110 transition-transform" />
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900" />
              </div>
              <div className="font-bold text-sm text-slate-900 mt-2">NOC e infraestructura</div>
              <p className="text-xs text-slate-500 mt-0.5">TDA [RTV-001], enlace Ku, energía y MTTR.</p>
            </button>

            <button
              onClick={() => onNavigate('DASHBOARD_DIGITAL')}
              className="p-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-left transition-all cursor-pointer group shadow-sm"
            >
              <div className="flex items-center justify-between">
                <Globe className="w-6 h-6 text-indigo-500 group-hover:scale-110 transition-transform" />
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900" />
              </div>
              <div className="font-bold text-sm text-slate-900 mt-2">Digital y audiencias</div>
              <p className="text-xs text-slate-500 mt-0.5">Reach [V1.4], streaming y rendimiento por ente.</p>
            </button>

            <button
              onClick={() => onNavigate('DASHBOARD_OPERATIVIDAD')}
              className="p-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-left transition-all cursor-pointer group shadow-sm"
            >
              <div className="flex items-center justify-between">
                <Tv className="w-6 h-6 text-teal-500 group-hover:scale-110 transition-transform" />
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900" />
              </div>
              <div className="font-bold text-sm text-slate-900 mt-2">Medios y pauta</div>
              <p className="text-xs text-slate-500 mt-0.5">Pases [TV-008], alineación IAAE y muro de producción.</p>
            </button>
          </div>

          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 text-xs text-slate-600">
            <strong className="text-slate-800">Nota de jerarquía:</strong> el Resumen es la vista de decisión; el Mapa y las Áreas son vistas de apoyo. Este tablero no concede permisos nuevos: cada área sigue validando el acceso con el RBAC vigente.
          </div>
        </div>
      )}

      {/* VISTA 4: CICLO DE VIDA */}
      {activeView === 'CICLO' && (
        <div
          role="tabpanel"
          id="minister-panel-ciclo"
          aria-labelledby="minister-tab-ciclo"
          className="space-y-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-purple-600" />
              <span>Ciclo de Vida Completo del Corte Semanal</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Visualización y gestión completa del ciclo: ABIERTO → CAPTURA → CIERRE → CERRADO → REFRUNDO → REFRENDADO → AUDITORÍA → ARCHIVADO
            </p>
          </div>
          <CorteLifecycleManager
            currentReport={data as any}
            currentRole={currentRole}
            currentUser={{ nombre: 'Usuario', cedula: 'V-12345678' }}
            auditEvents={auditEvents}
            archivedCortes={archivedCortes}
          />
        </div>
      )}

      {/* MODAL DE REFRENDO MINISTERIAL Y FIRMA CRIPTOGRÁFICA SHA-256 */}
      {isRefrendoModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-xl w-full p-6 text-white shadow-2xl space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg border border-amber-500/30">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Refrendo Ministerial y Sellado Criptográfico
                  </h3>
                  <p className="text-xs text-slate-400">
                    Semana Epidemiológica N° {semana} | Protocolo SHA-256
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsRefrendoModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
                aria-label="Cerrar modal de refrendo"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRefrendar} className="space-y-4 text-xs">
              <div className="p-3 bg-amber-950/30 border border-amber-500/20 rounded-xl text-amber-200 text-xs">
                <strong>Aviso Legal y de Gobernanza:</strong> El refrendo ministerial genera un sello SHA-256 encadenado con el anterior, a partir de los 8 macroindicadores, las capturas del corte y una raíz Merkle con separación de dominios. Esta acción certifica la integridad del corte; no constituye por sí sola una firma digital no repudiable sin PKI institucional.
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Nombre de la Autoridad Firmante (Rol RACI A):
                </label>
                <input
                  type="text"
                  required
                  value={refrendoForm.firmante}
                  onChange={e => setRefrendoForm({ ...refrendoForm, firmante: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Cargo Institucional:</label>
                  <input
                    type="text"
                    required
                    value={refrendoForm.cargo}
                    onChange={e => setRefrendoForm({ ...refrendoForm, cargo: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Cédula / Credencial:</label>
                  <input
                    type="text"
                    required
                    value={refrendoForm.cedula}
                    onChange={e => setRefrendoForm({ ...refrendoForm, cedula: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Dictamen / Observaciones Ministeriales:</label>
                <textarea
                  rows={3}
                  required
                  value={refrendoForm.comentarios}
                  onChange={e => setRefrendoForm({ ...refrendoForm, comentarios: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={handleCerrarCorte}
                  disabled={closingCorte}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white rounded-lg font-semibold transition-all cursor-pointer"
                  title="Cierra formalmente el corte semanal antes del refrendo"
                >
                  {closingCorte ? 'Cerrando corte...' : 'Cerrar corte actual'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsRefrendoModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-semibold transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingRefrendo}
                  className="px-5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-lg transition-all cursor-pointer shadow-lg flex items-center gap-2 disabled:opacity-60"
                >
                  {submittingRefrendo ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Sellando Criptográficamente...</span>
                    </>
                  ) : (
                    <>
                      <Key className="w-4 h-4" />
                      <span>Estampar Firma y Generar Sello</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE HISTORIAL DE SELLOS CRIPTOGRÁFICOS */}
      {isHistorialModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-3xl w-full p-6 text-white shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <Award className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-bold text-white">
                  Libro de Sellos Criptográficos Ministeriales (SHA-256)
                </h3>
              </div>
              <button
                onClick={() => setIsHistorialModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
                aria-label="Cerrar historial de sellos"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-3 pr-1 grow text-xs">
              {sellosHistoricos.length === 0 ? (
                <div className="text-center py-8 text-slate-400">
                  No hay sellos históricos emitidos aún.
                </div>
              ) : (
                sellosHistoricos.map((s, idx) => (
                  <div key={idx} className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-amber-300 bg-amber-950/60 border border-amber-500/30 px-2 py-0.5 rounded text-[11px]">
                          {s.selloId}
                        </span>
                        <span className="font-bold text-white">Semana {s.semanaEpidemiologica}</span>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {new Date(s.timestamp).toLocaleString('es-VE')}
                      </span>
                    </div>

                    <div className="text-slate-300">
                      Firmado por <strong>{s.firmante}</strong> ({s.cargo}) - C.I. {s.cedula}
                    </div>

                    <div className="p-2 bg-slate-900 rounded font-mono text-[10px] text-slate-300 break-all border border-slate-800 flex items-center justify-between gap-2">
                      <span>{s.sha256}</span>
                      <button
                        onClick={() => copyToClipboard(s.sha256)}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded shrink-0 transition-colors cursor-pointer"
                      >
                        Copiar
                      </button>
                    </div>

                    <div className="text-slate-400 italic text-[11px]">
                      "{s.comentarios}"
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end shrink-0">
              <button
                onClick={() => setIsHistorialModalOpen(false)}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Cerrar Historial
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
