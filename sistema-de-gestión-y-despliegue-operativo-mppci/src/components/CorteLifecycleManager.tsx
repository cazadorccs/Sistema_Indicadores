import React, { useState, useEffect, useCallback } from 'react';
import { CorteCierreModal } from './CorteCierreModal';
import { RefrendoModal } from './RefrendoModal';
import { AuditoriaVisor } from './AuditoriaVisor';
import { ArchivadoVisor } from './ArchivadoVisor';
import { FullWeeklyReport, RACIRole } from '../types';

type CorteState = 'ABIERTO' | 'CAPTURA_ACTIVA' | 'CIERRE_CORTE' | 'CERRADO' | 'REFRENDO' | 'REFRENDADO' | 'AUDITORIA' | 'ARCHIVADO';

interface CorteLifecycleManagerProps {
  currentReport: FullWeeklyReport | null;
  currentRole: string;
  currentUser?: any;
  onStateChange?: (newState: CorteState) => void;
  auditEvents?: any[];
  archivedCortes?: any[];
}

export const CorteLifecycleManager: React.FC<CorteLifecycleManagerProps> = ({
  currentReport,
  currentRole,
  currentUser,
  onStateChange,
  auditEvents = [],
  archivedCortes = []
}) => {
  const [corteState, setCorteState] = useState<CorteState>(currentReport?.control?.estado as CorteState || 'ABIERTO');
  const [showCierre, setShowCierre] = useState(false);
  const [showRefrendo, setShowRefrendo] = useState(false);
  const [showAuditoria, setShowAuditoria] = useState(false);
  const [showArchivado, setShowArchivado] = useState(false);

  // Sincronizar con el reporte actual
  useEffect(() => {
    if (currentReport?.control?.estado) {
      setCorteState(currentReport.control.estado as CorteState);
    }
  }, [currentReport]);

  const handleCerrarCorte = useCallback(async () => {
    // Simular cierre en backend
    await new Promise(resolve => setTimeout(resolve, 1000));
    setCorteState('CERRADO');
    onStateChange?.('CERRADO');
    setShowCierre(false);
    // Auto-abrir refrendo si es máxima autoridad
    if (['MINISTRO', 'MAXIMA_AUTORIDAD'].includes(currentRole)) {
      setShowRefrendo(true);
    }
  }, [currentRole, onStateChange]);

  const handleRefrendoComplete = useCallback(() => {
    setCorteState('REFRENDADO');
    onStateChange?.('REFRENDADO');
    setShowRefrendo(false);
    setShowAuditoria(true);
  }, [onStateChange]);

  const handleAuditoriaComplete = useCallback(() => {
    setCorteState('ARCHIVADO');
    onStateChange?.('ARCHIVADO');
    setShowAuditoria(false);
    setShowArchivado(true);
  }, [onStateChange]);

  const getStateConfig = (state: CorteState) => {
    const configs: Record<CorteState, { label: string; color: string; icon: string; description: string; actions: string[] }> = {
      'ABIERTO': { 
        label: 'ABIERTO', 
        color: 'bg-blue-100 text-blue-800', 
        icon: '📅', 
        description: 'Corte creado, acepta capturas de entes',
        actions: ['Iniciar Captura']
      },
      'CAPTURA_ACTIVA': { 
        label: 'CAPTURA ACTIVA', 
        color: 'bg-indigo-100 text-indigo-800', 
        icon: '✏️', 
        description: 'Entes diligencian formularios según checklist SCIC',
        actions: ['Continuar Captura', 'Guardar Borrador']
      },
      'CIERRE_CORTE': { 
        label: 'EN CIERRE', 
        color: 'bg-amber-100 text-amber-800', 
        icon: '⏳', 
        description: 'Director valida, Viceministro aprueba cierre',
        actions: ['Validar y Cerrar']
      },
      'CERRADO': { 
        label: 'CERRADO', 
        color: 'bg-blue-100 text-blue-800', 
        icon: '🔒', 
        description: 'Corte cerrado, snapshot KPIs tomado, inmutable para capturas',
        actions: ['Refrendar', 'Ver Auditoría']
      },
      'REFRENDO': { 
        label: 'EN REFRUNDO', 
        color: 'bg-purple-100 text-purple-800', 
        icon: '✍️', 
        description: 'Máxima Autoridad firma digital SHA-256',
        actions: ['Firmar Digitalmente']
      },
      'REFRENDADO': { 
        label: 'REFRENDADO', 
        color: 'bg-purple-100 text-purple-800', 
        icon: '✅', 
        description: 'Corte refrendado, sello SHA-256 encadenado, inmutable',
        actions: ['Auditar', 'Ver Sello']
      },
      'AUDITORIA': { 
        label: 'EN AUDITORÍA', 
        color: 'bg-green-100 text-green-800', 
        icon: '🔍', 
        description: 'Control verifica cadena Merkle y trazabilidad RACI',
        actions: ['Verificar Cadena', 'Aprobar Auditoría']
      },
      'ARCHIVADO': { 
        label: 'ARCHIVADO', 
        color: 'bg-amber-100 text-amber-800', 
        icon: '📦', 
        description: 'Inmutable, hash chain verificado, disponible para consulta histórica',
        actions: ['Consultar Archivo', 'Exportar']
      }
    };
    return configs[state] || configs['ABIERTO'];
  };

  const config = getStateConfig(corteState);

  const canCerrar = ['DIRECTOR_OPERACIONES', 'VICEMINISTRO', 'SUPER_ADMIN'].includes(currentRole);
  const canRefrendar = ['MINISTRO', 'MAXIMA_AUTORIDAD'].includes(currentRole);
  const canAuditar = ['CONTROL', 'SUPER_ADMIN', 'DIRECTOR_OPERACIONES'].includes(currentRole);
  const canArchivar = ['SUPER_ADMIN', 'CONTROL'].includes(currentRole);

  return (
    <div className="space-y-6">
      {/* State Header Card */}
      <div className={`bg-white border border-slate-200 rounded-2xl p-6 shadow-sm`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`p-4 rounded-2xl ${config.color.replace('text-', 'bg-').replace('bg-', 'bg-').replace('800', '100')} text-3xl`}>
              {config.icon}
            </div>
            <div>
              <div className="flex items-center gap-3">
                <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-bold ${config.color}`}>
                  {config.label}
                </span>
                <span className="text-sm text-slate-500">Semana {currentReport?.control?.semanaEpidemiologica || 'N/A'} / {currentReport?.control?.ano || 'N/A'}</span>
              </div>
              <p className="text-slate-600 mt-1">{config.description}</p>
            </div>
          </div>
          
          {/* Lifecycle Visual Progress */}
          <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto pb-2">
            {(['ABIERTO', 'CAPTURA_ACTIVA', 'CIERRE_CORTE', 'CERRADO', 'REFRENDO', 'REFRENDADO', 'AUDITORIA', 'ARCHIVADO'] as CorteState[]).map((state, idx) => {
              const stateConfig = getStateConfig(state);
              const isCurrent = state === corteState;
              const isPast = (['ABIERTO', 'CAPTURA_ACTIVA', 'CIERRE_CORTE', 'CERRADO', 'REFRENDO', 'REFRENDADO', 'AUDITORIA', 'ARCHIVADO'] as CorteState[]).indexOf(state) < 
                              (['ABIERTO', 'CAPTURA_ACTIVA', 'CIERRE_CORTE', 'CERRADO', 'REFRENDO', 'REFRENDADO', 'AUDITORIA', 'ARCHIVADO'] as CorteState[]).indexOf(corteState);
              
              return (
                <div key={state} className="flex items-center flex-shrink-0">
                  <div className={`flex flex-col items-center ${isCurrent ? 'relative' : ''}`}>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                      isPast ? 'bg-green-500 text-white' : 
                      isCurrent ? 'bg-purple-500 text-white ring-4 ring-purple-200' : 
                      'bg-slate-200 text-slate-400'
                    }`}>
                      {isPast ? '✓' : stateConfig.icon}
                    </div>
                    <span className={`text-[10px] font-medium mt-1 truncate w-24 text-center ${isCurrent ? 'text-purple-600' : 'text-slate-500'}`}>
                      {stateConfig.label}
                    </span>
                  </div>
                  {idx < 7 && (
                    <div className={`w-10 h-0.5 mx-1 ${isPast ? 'bg-green-500' : 'bg-slate-200'}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Action Buttons based on State & Role */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
          <span className="p-1.5 bg-slate-100 rounded">⚡</span>
          Acciones Disponibles para {currentRole}
        </h3>
        <div className="flex flex-wrap gap-3">
          {corteState === 'ABIERTO' && (
            <>
              <button className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2">
                <span>✏️</span> Iniciar Captura
              </button>
            </>
          )}
          
          {corteState === 'CAPTURA_ACTIVA' && (
            <>
              <button className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2">
                <span>💾</span> Guardar Borrador
              </button>
              {canCerrar && (
                <button 
                  onClick={() => setShowCierre(true)}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
                >
                  <span>⏳</span> Cerrar Corte
                </button>
              )}
            </>
          )}

          {corteState === 'CIERRE_CORTE' && canCerrar && (
            <button 
              onClick={() => setShowCierre(true)}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
            >
              <span>✅</span> Validar y Cerrar
            </button>
          )}

          {corteState === 'CERRADO' && (
            <>
              {canRefrendar && (
                <button 
                  onClick={() => setShowRefrendo(true)}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
                >
                  <span>✍️</span> Refrendar Corte
                </button>
              )}
              {canAuditar && (
                <button 
                  onClick={() => setShowAuditoria(true)}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
                >
                  <span>🔍</span> Iniciar Auditoría
                </button>
              )}
              <button 
                onClick={() => setShowArchivado(true)}
                className="px-4 py-2 bg-slate-600 hover:bg-slate-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
              >
                <span>📦</span> Ver Archivo
              </button>
            </>
          )}

          {corteState === 'REFRENDO' && canRefrendar && (
            <button 
              onClick={() => setShowRefrendo(true)}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
            >
              <span>✍️</span> Firmar Digitalmente
            </button>
          )}

          {corteState === 'REFRENDADO' && (
            <>
              {canAuditar && (
                <button 
                  onClick={() => setShowAuditoria(true)}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
                >
                  <span>🔍</span> Auditar Corte
                </button>
              )}
              <button 
                onClick={() => setShowArchivado(true)}
                className="px-4 py-2 bg-slate-600 hover:bg-slate-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
              >
                <span>📦</span> Ver en Archivo
              </button>
            </>
          )}

          {corteState === 'AUDITORIA' && canAuditar && (
            <>
              <button 
                onClick={() => setShowAuditoria(true)}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
              >
                <span>🔍</span> Verificar Cadena
              </button>
              <button 
                onClick={handleAuditoriaComplete}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
              >
                <span>📦</span> Archivar Corte
              </button>
            </>
          )}

          {corteState === 'ARCHIVADO' && (
            <button 
              onClick={() => setShowArchivado(true)}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
            >
              <span>📦</span> Consultar Archivo Histórico
            </button>
          )}

          {/* Always available */}
          <button 
            onClick={() => setShowAuditoria(true)}
            className="px-4 py-2 bg-slate-500 hover:bg-slate-600 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
          >
            <span>📋</span> Ver Auditoría
          </button>
          <button 
            onClick={() => setShowArchivado(true)}
            className="px-4 py-2 bg-slate-500 hover:bg-slate-600 text-white rounded-xl font-medium transition-colors flex items-center gap-2"
          >
            <span>📦</span> Archivo Histórico
          </button>
        </div>
      </div>

      {/* Modals */}
      <CorteCierreModal
        isOpen={showCierre}
        onClose={() => setShowCierre(false)}
        onCerrarCorte={handleCerrarCorte}
        onRefrendo={() => setShowRefrendo(true)}
        currentReport={currentReport}
        currentRole={currentRole}
        currentUser={currentUser}
      />

      <RefrendoModal
        isOpen={showRefrendo}
        onClose={() => setShowRefrendo(false)}
        onRefrendar={async (firma, cargo, cedula, comentarios) => {
          // Simular API call
          await new Promise(resolve => setTimeout(resolve, 1500));
          handleRefrendoComplete();
        }}
        currentReport={currentReport}
        currentRole={currentRole}
        currentUser={currentUser}
      />

      <AuditoriaVisor
        isOpen={showAuditoria}
        onClose={() => setShowAuditoria(false)}
        auditEvents={auditEvents}
        currentReport={currentReport}
      />

      <ArchivadoVisor
        isOpen={showArchivado}
        onClose={() => setShowArchivado(false)}
        archivedCortes={archivedCortes}
        currentRole={currentRole}
      />
    </div>
  );
};

export default CorteLifecycleManager;