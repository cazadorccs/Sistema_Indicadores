import React, { useState, useMemo, useEffect } from 'react';
import {
  Building2,
  Calendar,
  CalendarClock,
  Clock,
  Filter,
  Search,
  Download,
  FileSpreadsheet,
  Save,
  Send,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  Check,
  ChevronDown,
  Layers,
  Sparkles,
  ShieldCheck,
  Hash,
  ArrowRight,
  TrendingUp,
  UserCheck,
  CheckSquare,
  Lock,
  RefreshCw,
  Eye,
  X
} from 'lucide-react';
import { EnteChecklistManager } from './EnteChecklistManager';
import { 
  FullWeeklyReport, 
  EnteInfo, 
  UserAccount, 
  RACIRole,
  CaptureCalendarSnapshot,
  WeeklyDailySummary,
  MonthlyConsolidationView,
  MonthlyConsolidationItem
} from '../types';
import { SCIC_INDICATORS_DATA, ScicIndicator } from '../data/scicIndicators';
import { ENTES_MIPCCI } from '../data/mockData';
import { 
  getIndicatorsForEnte, 
  getEnteIndicatorsStats, 
  parseIndicatorVariables,
  ENTE_ID_TO_SCIC_NAME
} from '../utils/enteIndicatorsMapping';
import { downloadExcelTemplate } from '../utils/excelImportExportEngine';
import { evaluateScicFormula } from '../utils/scicFormulaEngine';
import {
  canUserCaptureForEnte,
  canUserReviewEnte
} from '../utils/capturePermissions';
import { getMonthlyAggregationMethod } from '../utils/monthlyAggregation';

interface EnteCaptureModuleProps {
  currentReport: FullWeeklyReport;
  onSaveReport: (report: FullWeeklyReport) => void;
  currentUser?: UserAccount | null;
  currentRole: RACIRole;
  onOpenExcelImportModal?: () => void;
  onOpenFormulaAssistant?: (code?: string) => void;
}

interface IndicatorRecordState {
  variables: Record<string, number>;
  meta?: number;
  logrado?: number;
  observaciones?: string;
}

export const EnteCaptureModule: React.FC<EnteCaptureModuleProps> = ({
  currentReport,
  onSaveReport,
  currentUser,
  currentRole,
  onOpenExcelImportModal,
  onOpenFormulaAssistant
}) => {
  // Check if current user is Super Admin
  const isSuperAdmin = currentUser?.rolSistema === 'SUPER_ADMIN';

  // Check if current user is restricted to their own Ente
  const isEnteOperator = currentUser && 
    currentUser.enteAdscrito !== 'MPPCI_CENTRAL' && 
    !isSuperAdmin && 
    currentUser.rolSistema !== 'MINISTRO' && 
    currentUser.rolSistema !== 'VICEMINISTRO' && 
    currentUser.rolSistema !== 'AUDITOR_CONTRALOR';

  // Available Entes list that have mapped indicators
  const availableEntes = useMemo(() => {
    const validIds = Object.keys(ENTE_ID_TO_SCIC_NAME);
    return ENTES_MIPCCI.filter(e => validIds.includes(e.id));
  }, []);

  // Selected Ente state
  const [selectedEnteId, setSelectedEnteId] = useState<string>(() => {
    if (currentUser?.enteAdscrito) {
      const match = availableEntes.find(e => e.id === currentUser.enteAdscrito || e.siglas === currentUser.enteAdscrito);
      if (match) return match.id;
    }
    return availableEntes[0]?.id || 'VTV';
  });

  // Current Ente Object
  const currentEnte = useMemo(() => {
    return ENTES_MIPCCI.find(e => e.id === selectedEnteId) || availableEntes[0];
  }, [selectedEnteId, availableEntes]);

  // Sincronización dinámica de checklist de indicadores
  const [checklistVersion, setChecklistVersion] = useState(0);
  const [isChecklistModalOpen, setIsChecklistModalOpen] = useState(false);

  useEffect(() => {
    const handleChecklistUpdated = () => {
      setChecklistVersion(prev => prev + 1);
    };
    window.addEventListener('sgdo-checklist-updated', handleChecklistUpdated);
    return () => window.removeEventListener('sgdo-checklist-updated', handleChecklistUpdated);
  }, []);

  // Indicators allocated to this Ente (considerando personalizaciones del checklist)
  const enteIndicators = useMemo(() => {
    return getIndicatorsForEnte(selectedEnteId);
  }, [selectedEnteId, checklistVersion]);

  // Filter states
  const [activeFrequency, setActiveFrequency] = useState<'Semanal' | 'Diaria' | 'Mensual' | 'TODAS'>('Semanal');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEnteDropdownOpen, setIsEnteDropdownOpen] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Calendario institucional y periodos
  const [calendar, setCalendar] = useState<CaptureCalendarSnapshot | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [didInitFrequency, setDidInitFrequency] = useState(false);

  // Resumen semanal de capturas diarias aprobadas
  const [weeklySummary, setWeeklySummary] = useState<WeeklyDailySummary | null>(null);
  const [weeklySummaryLoading, setWeeklySummaryLoading] = useState(false);

  // Consolidado mensual de solo lectura
  const [monthlyView, setMonthlyView] = useState<MonthlyConsolidationView | null>(null);
  const [monthlyLoading, setMonthlyLoading] = useState(false);
  const [monthlyError, setMonthlyError] = useState<string | null>(null);
  const [monthlyBusy, setMonthlyBusy] = useState(false);

  const userCanCapture = useMemo(
    () => canUserCaptureForEnte(currentUser, selectedEnteId),
    [currentUser, selectedEnteId]
  );
  const userCanReview = useMemo(() => {
    if (canUserReviewEnte(currentUser, selectedEnteId)) return true;
    return currentUser?.rolSistema === 'SUPER_ADMIN' || currentUser?.rolSistema === 'VICEMINISTRO';
  }, [currentUser, selectedEnteId]);

  const semanalWindowOpen = Boolean(calendar?.ventanas.SEMANAL.habilitada);
  const monthlyDirectWindowOpen = Boolean(calendar?.ventanas.MENSUAL_DIRECTA.habilitada);
  const saveDisabled =
    isSaving ||
    !calendar ||
    !userCanCapture ||
    (activeFrequency === 'Semanal' && !semanalWindowOpen) ||
    (activeFrequency === 'Diaria' && !calendar?.ventanas.DIARIA.habilitada);
  const currentMonthRef = calendar
    ? `${calendar.mesActual.ano}-${String(calendar.mesActual.mes).padStart(2, '0')}`
    : '';
  const monthlyDirectIndicators = useMemo(
    () => enteIndicators.filter(ind => ind.frecuencia === 'Mensual'),
    [enteIndicators]
  );

  // Form values state per indicator: { [codigo]: { variables, meta, logrado, observaciones } }
  const [records, setRecords] = useState<Record<string, IndicatorRecordState>>(() => {
    const initial: Record<string, IndicatorRecordState> = {};
    enteIndicators.forEach(ind => {
      const parsed = parseIndicatorVariables(ind);
      const vars: Record<string, number> = {};
      parsed.forEach(p => {
        vars[p.key] = 0;
      });
      initial[ind.codigo] = {
        variables: vars,
        meta: 0,
        logrado: 0,
        observaciones: ''
      };
    });
    return initial;
  });

  // Garantizar que cualquier nuevo indicador activado dinámicamente tenga entrada en records
  useEffect(() => {
    setRecords(prev => {
      const updated = { ...prev };
      let changed = false;
      enteIndicators.forEach(ind => {
        if (!updated[ind.codigo]) {
          const parsed = parseIndicatorVariables(ind);
          const vars: Record<string, number> = {};
          parsed.forEach(p => {
            vars[p.key] = 0;
          });
          updated[ind.codigo] = {
            variables: vars,
            meta: 0,
            logrado: 0,
            observaciones: ''
          };
          changed = true;
        }
      });
      return changed ? updated : prev;
    });
  }, [enteIndicators]);

  // Cargar calendario institucional de ventanas de captura
  useEffect(() => {
    let cancelled = false;
    fetch('/api/v1/captura/calendario', { credentials: 'same-origin' })
      .then(res => res.json())
      .then(data => {
        if (cancelled) return;
        if (data.success && data.calendario) {
          setCalendar(data.calendario);
          setCalendarError(null);
        } else {
          setCalendarError(data.error || 'No fue posible cargar el calendario de captura.');
        }
      })
      .catch(() => {
        if (!cancelled) setCalendarError('Sin conexión con el servidor para consultar el calendario institucional.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // En días distintos al viernes la vista operativa por defecto es la captura diaria.
  useEffect(() => {
    if (!calendar || didInitFrequency) return;
    if (!calendar.esViernes) {
      setActiveFrequency('Diaria');
    }
    setDidInitFrequency(true);
  }, [calendar, didInitFrequency]);

  // Resumen semanal de valores diarios aprobados (para el formulario del viernes)
  useEffect(() => {
    if (activeFrequency !== 'Semanal' || !calendar || !selectedEnteId) {
      return;
    }
    let cancelled = false;
    setWeeklySummaryLoading(true);
    fetch(
      `/api/v1/captura/resumen-semanal?enteId=${encodeURIComponent(selectedEnteId)}&semana=${calendar.semanaActual.semana}&ano=${calendar.semanaActual.ano}`,
      { credentials: 'same-origin' }
    )
      .then(res => res.json())
      .then(data => {
        if (cancelled) return;
        if (data.success && data.resumen) {
          setWeeklySummary(data.resumen);
        } else {
          setWeeklySummary(null);
        }
      })
      .catch(() => {
        if (!cancelled) setWeeklySummary(null);
      })
      .finally(() => {
        if (!cancelled) setWeeklySummaryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeFrequency, calendar, selectedEnteId]);

  const loadMonthlyView = () => {
    if (!calendar || !selectedEnteId) return;
    setMonthlyLoading(true);
    setMonthlyError(null);
    fetch(
      `/api/v1/consolidados/mensuales?enteId=${encodeURIComponent(selectedEnteId)}&ano=${calendar.mesActual.ano}&mes=${calendar.mesActual.mes}`,
      { credentials: 'same-origin' }
    )
      .then(res => res.json())
      .then(data => {
        if (data.success && data.consolidado) {
          setMonthlyView(data.consolidado as MonthlyConsolidationView);
        } else {
          setMonthlyView(null);
          setMonthlyError(data.error || 'No fue posible cargar el consolidado mensual.');
        }
      })
      .catch(() => {
        setMonthlyError('Error de conexión al consultar el consolidado mensual.');
      })
      .finally(() => setMonthlyLoading(false));
  };

  useEffect(() => {
    if (activeFrequency === 'Mensual' && calendar && selectedEnteId) {
      loadMonthlyView();
    }
  }, [activeFrequency, calendar, selectedEnteId]);

  // Filtered indicators based on frequency tab and search query
  const filteredIndicators = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return enteIndicators.filter(ind => {
      const matchFreq = activeFrequency === 'TODAS' || ind.frecuencia === activeFrequency;
      const matchSearch =
        !q ||
        ind.codigo.toLowerCase().includes(q) ||
        ind.nombre.toLowerCase().includes(q) ||
        ind.descripcion.toLowerCase().includes(q) ||
        ind.dimension.toLowerCase().includes(q) ||
        ind.formula.toLowerCase().includes(q);
      return matchFreq && matchSearch;
    });
  }, [enteIndicators, activeFrequency, searchQuery]);

  // Overall Ente stats
  const stats = useMemo(() => {
    return getEnteIndicatorsStats(selectedEnteId);
  }, [selectedEnteId]);

  // Count filled indicators
  const completedCount = useMemo(() => {
    let count = 0;
    enteIndicators.forEach(ind => {
      const rec = records[ind.codigo];
      if (rec && ((rec.logrado ?? 0) > 0 || Object.values(rec.variables).some((v: any) => Number(v) > 0))) {
        count++;
      }
    });
    return count;
  }, [enteIndicators, records]);

  const completionPercentage = enteIndicators.length > 0 
    ? Math.round((completedCount / enteIndicators.length) * 100) 
    : 0;

  // Handlers for variable inputs
  const handleVariableChange = (codigo: string, varKey: string, value: string) => {
    const num = parseFloat(value) || 0;
    setRecords(prev => {
      const current = prev[codigo] || { variables: {} };
      const updatedVars = { ...current.variables, [varKey]: num };

      // Auto evaluate formula if possible
      const evalRes = evaluateScicFormula(codigo, updatedVars);
      const computedLogrado = evalRes ? evalRes.resultado : num;

      return {
        ...prev,
        [codigo]: {
          ...current,
          variables: updatedVars,
          logrado: computedLogrado
        }
      };
    });
  };

  const handleMetaChange = (codigo: string, value: string) => {
    const num = parseFloat(value) || 0;
    setRecords(prev => {
      const current = prev[codigo] || { variables: {} };
      return {
        ...prev,
        [codigo]: {
          ...current,
          meta: num
        }
      };
    });
  };

  const handleLogradoChange = (codigo: string, value: string) => {
    const num = parseFloat(value) || 0;
    setRecords(prev => {
      const current = prev[codigo] || { variables: {} };
      return {
        ...prev,
        [codigo]: {
          ...current,
          logrado: num
        }
      };
    });
  };

  const handleObservacionesChange = (codigo: string, text: string) => {
    setRecords(prev => {
      const current = prev[codigo] || { variables: {} };
      return {
        ...prev,
        [codigo]: {
          ...current,
          observaciones: text
        }
      };
    });
  };

  // Download custom Excel template for this Ente
  const handleDownloadTemplate = () => {
    if (!currentEnte) return;
    void downloadExcelTemplate('xlsx', currentReport, {
      enteId: currentEnte.id,
      indicators: enteIndicators
    });
  };

  const buildIndicatorPayload = (indicators: ScicIndicator[]) => {
    return indicators
      .map(ind => {
        const rec = records[ind.codigo] || { variables: {} };
        const valor = Number(rec.logrado ?? 0);
        return {
          codigo: ind.codigo,
          valor: Number.isFinite(valor) ? valor : 0,
          variables: rec.variables || {},
          estatus: 'OPTIMO'
        };
      })
      .filter(
        item =>
          item.valor !== 0 ||
          Object.values(item.variables).some(variable => Number(variable) !== 0)
      );
  };

  const persistCapture = async (options: {
    tipoPeriodo: 'DIARIA' | 'SEMANAL' | 'MENSUAL_DIRECTA';
    indicadores: ScicIndicator[];
    finalSubmit: boolean;
  }): Promise<{ success: boolean; message: string; capturaId?: string }> => {
    if (!calendar) {
      return {
        success: false,
        message: 'Calendario institucional no disponible. Recargue la página o verifique la conexión.'
      };
    }

    const body: Record<string, any> = {
      tipoPeriodo: options.tipoPeriodo,
      enteId: selectedEnteId,
      payload: {
        control: currentReport.control,
        kpisCalculados: currentReport.kpisCalculados,
        periodo: {
          tipo: options.tipoPeriodo,
          fechaReferencia:
            options.tipoPeriodo === 'DIARIA'
              ? calendar.fechaActual
              : options.tipoPeriodo === 'MENSUAL_DIRECTA'
                ? currentMonthRef
                : calendar.semanaActual.viernesReferencia
        }
      },
      indicadores: buildIndicatorPayload(options.indicadores)
    };

    if (options.tipoPeriodo === 'SEMANAL') {
      body.semana = calendar.semanaActual.semana;
      body.ano = calendar.semanaActual.ano;
    } else if (options.tipoPeriodo === 'DIARIA') {
      body.fechaReferencia = calendar.fechaActual;
    } else {
      body.fechaReferencia = currentMonthRef;
    }

    const saveRes = await fetch('/api/v1/captura/guardar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body)
    });
    const saveData = await saveRes.json().catch(() => ({}));
    if (!saveRes.ok || !saveData.success) {
      return {
        success: false,
        message: saveData.error || saveData.message || 'No fue posible guardar la captura.'
      };
    }

    if (options.finalSubmit) {
      const sendRes = await fetch('/api/v1/captura/enviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ capturaId: saveData.id })
      });
      const sendData = await sendRes.json().catch(() => ({}));
      if (!sendRes.ok || !sendData.success) {
        return {
          success: false,
          message:
            sendData.error ||
            sendData.message ||
            'Borrador guardado, pero no se pudo enviar a revisión del coordinador.'
        };
      }
      return {
        success: true,
        message: sendData.message || 'Captura enviada a revisión del coordinador.',
        capturaId: saveData.id
      };
    }

    return {
      success: true,
      message: saveData.message || 'Borrador guardado en el servidor.',
      capturaId: saveData.id
    };
  };

  // Save report with updated Ente data for the active period (Diaria/Semanal)
  const handleSaveEnteData = async (finalSubmit = false) => {
    if (activeFrequency === 'Mensual') {
      setSaveErrorMessage('El consolidado mensual es de solo lectura; no admite edición ni guardado.');
      return;
    }
    if (!userCanCapture) {
      setSaveErrorMessage('Su perfil RACI no posee el rol OPERADOR_ENTE de captura para este ente.');
      return;
    }
    if (activeFrequency === 'Semanal' && !semanalWindowOpen) {
      setSaveErrorMessage(
        calendar?.ventanas.SEMANAL.mensaje ||
          'La captura semanal solo está habilitada los viernes hasta las 23:59.'
      );
      return;
    }
    if (activeFrequency === 'Diaria' && calendar && !calendar.ventanas.DIARIA.habilitada) {
      setSaveErrorMessage(calendar.ventanas.DIARIA.mensaje);
      return;
    }

    const tipoPeriodo: 'DIARIA' | 'SEMANAL' =
      activeFrequency === 'Diaria' ? 'DIARIA' : 'SEMANAL';
    const targetFrequency = tipoPeriodo === 'DIARIA' ? 'Diaria' : 'Semanal';
    const periodIndicators = enteIndicators.filter(ind => ind.frecuencia === targetFrequency);

    const updatedReport: FullWeeklyReport = {
      ...currentReport,
      control: {
        ...currentReport.control,
        enteAdscrito: currentEnte.siglas,
        responsableEnte: currentEnte.director,
        cedulaIdentidad: currentEnte.cedula,
        correo: currentEnte.email,
        regionLocalidad: currentEnte.region,
        semanaEpidemiologica: calendar?.semanaActual.semana ?? currentReport.control.semanaEpidemiologica
      },
      status: finalSubmit ? 'EN_REVISION' : 'BORRADOR'
    };

    setIsSaving(true);
    setSaveSuccessMessage(null);
    setSaveErrorMessage(null);
    try {
      const result = await persistCapture({ tipoPeriodo, indicadores: periodIndicators, finalSubmit });
      if (!result.success) {
        setSaveErrorMessage(result.message);
        return;
      }
      onSaveReport(updatedReport);
      setSaveSuccessMessage(result.message);
    } catch {
      setSaveErrorMessage('Sin conexión con el servidor: el borrador quedó solo en memoria local.');
    } finally {
      setIsSaving(false);
      setTimeout(() => {
        setSaveSuccessMessage(null);
        setSaveErrorMessage(null);
      }, 7000);
    }
  };

  // Bloque mensual directo (solo último viernes del mes)
  const handleSaveMonthlyDirect = async (finalSubmit = false) => {
    if (!monthlyDirectWindowOpen) {
      setSaveErrorMessage(
        calendar?.ventanas.MENSUAL_DIRECTA.mensaje ||
          'La carga mensual directa solo se habilita el último viernes del mes.'
      );
      return;
    }
    if (!userCanCapture) {
      setSaveErrorMessage('Su perfil RACI no posee el rol OPERADOR_ENTE de captura para este ente.');
      return;
    }

    setIsSaving(true);
    setSaveSuccessMessage(null);
    setSaveErrorMessage(null);
    try {
      const result = await persistCapture({
        tipoPeriodo: 'MENSUAL_DIRECTA',
        indicadores: monthlyDirectIndicators,
        finalSubmit
      });
      if (!result.success) {
        setSaveErrorMessage(result.message);
        return;
      }
      setSaveSuccessMessage(result.message);
      if (activeFrequency === 'Mensual') {
        loadMonthlyView();
      }
    } catch {
      setSaveErrorMessage('Sin conexión con el servidor al guardar la captura mensual directa.');
    } finally {
      setIsSaving(false);
      setTimeout(() => {
        setSaveSuccessMessage(null);
        setSaveErrorMessage(null);
      }, 7000);
    }
  };

  const handleGenerateMonthly = async () => {
    if (!calendar) return;
    setMonthlyBusy(true);
    setMonthlyError(null);
    try {
      const response = await fetch('/api/v1/consolidados/mensuales/generar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          enteId: selectedEnteId,
          ano: calendar.mesActual.ano,
          mes: calendar.mesActual.mes
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        setMonthlyError(data.error || data.message || 'No fue posible generar el consolidado mensual.');
        return;
      }
      if (data.consolidado) setMonthlyView(data.consolidado);
      setSaveSuccessMessage(data.message || 'Consolidado mensual generado.');
      setTimeout(() => setSaveSuccessMessage(null), 6000);
    } catch {
      setMonthlyError('Error de conexión al generar el consolidado mensual.');
    } finally {
      setMonthlyBusy(false);
    }
  };

  const handleApproveMonthly = async () => {
    if (!calendar) return;
    setMonthlyBusy(true);
    setMonthlyError(null);
    try {
      const response = await fetch('/api/v1/consolidados/mensuales/aprobar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          enteId: selectedEnteId,
          ano: calendar.mesActual.ano,
          mes: calendar.mesActual.mes
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        setMonthlyError(data.error || data.message || 'No fue posible aprobar el consolidado mensual.');
        return;
      }
      if (data.consolidado) setMonthlyView(data.consolidado);
      setSaveSuccessMessage(data.message || 'Consolidado mensual aprobado.');
      setTimeout(() => setSaveSuccessMessage(null), 6000);
    } catch {
      setMonthlyError('Error de conexión al aprobar el consolidado mensual.');
    } finally {
      setMonthlyBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Institutional Ente Banner and Selector */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl border border-slate-800 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-0.5 bg-blue-500/20 text-blue-300 border border-blue-400/30 rounded-full text-xs font-semibold backdrop-blur-md">
              <Building2 className="w-3.5 h-3.5" />
              <span>Captura Parametrizada SCIC &bull; Rectoría VSCC 2026</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold font-['Space_Grotesk'] tracking-tight">
              Planilla Oficial por Ente Adscrito
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm">
              Formulario de recolección semanal filtrado exactamente para <b>{currentEnte?.nombre}</b> ({enteIndicators.length} indicadores normados en la Matriz Consolidada).
            </p>
          </div>

          {/* Ente Switcher (Locked if Ente Operator, Dropdown if Admin) */}
          <div className="flex flex-wrap items-center gap-2">
            {isEnteOperator ? (
              <div className="px-3.5 py-2 bg-blue-950/80 border border-blue-700 rounded-xl text-xs flex items-center gap-2 text-blue-200">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Ente Asignado: <b>{currentEnte?.siglas}</b></span>
              </div>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsEnteDropdownOpen(prev => !prev)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-2 text-white transition-all cursor-pointer shadow-sm"
                >
                  <Building2 className="w-4 h-4 text-blue-400" />
                  <span>Ente: <b className="text-blue-300">{currentEnte?.siglas}</b></span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {isEnteDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-2 z-50 text-xs space-y-1 max-h-96 overflow-y-auto animate-in fade-in">
                    <div className="px-2 py-1 text-[10px] uppercase font-bold text-slate-400 tracking-wider border-b border-slate-800">
                      Seleccionar Ente Adscrito (20 Entes SCIC)
                    </div>
                    {availableEntes.map(ente => {
                      const count = getIndicatorsForEnte(ente.id).length;
                      const isSelected = ente.id === selectedEnteId;
                      return (
                        <button
                          key={ente.id}
                          onClick={() => {
                            setSelectedEnteId(ente.id);
                            setIsEnteDropdownOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                            isSelected 
                              ? 'bg-blue-600 text-white font-bold' 
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <div>
                            <div className="font-semibold">{ente.siglas}</div>
                            <div className="text-[10px] text-slate-400 line-clamp-1">{ente.nombre}</div>
                          </div>
                          <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                            isSelected ? 'bg-blue-800 text-white' : 'bg-slate-800 text-slate-400'
                          }`}>
                            {count} ind.
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setIsChecklistModalOpen(true)}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                title="Personalizar el checklist de indicadores habilitados para este Ente"
              >
                <CheckSquare className="w-3.5 h-3.5 text-amber-300" />
                <span>Personalizar Checklist</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
              title="Descargar hoja Excel (.xlsx) con los indicadores oficiales de este Ente"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar Plantilla Excel</span>
            </button>

            {isSuperAdmin && onOpenExcelImportModal && (
              <button
                type="button"
                onClick={onOpenExcelImportModal}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                title="Cargar archivo Excel con datos ya diligenciados"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Cargar Excel</span>
              </button>
            )}

            {activeFrequency !== 'Mensual' && (
              <>
                <button
                  type="button"
                  onClick={() => handleSaveEnteData(false)}
                  disabled={saveDisabled}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                  title={!userCanCapture ? 'Requiere rol OPERADOR_ENTE del ente' : undefined}
                >
                  <Save className="w-3.5 h-3.5 text-blue-400" />
                  <span>{activeFrequency === 'Diaria' ? 'Borrador diario' : 'Borrador semanal'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveEnteData(true)}
                  disabled={saveDisabled}
                  className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-blue-600/30 transition-all cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{activeFrequency === 'Diaria' ? 'Enviar diaria a revisión' : 'Refrendar y Enviar'}</span>
                </button>
              </>
            )}

            {activeFrequency === 'Mensual' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 bg-purple-950/60 border border-purple-700/50 rounded-xl text-[11px] font-semibold text-purple-200">
                <Lock className="w-3.5 h-3.5" />
                <span>Vista mensual de solo lectura</span>
              </span>
            )}
          </div>
        </div>

        {/* Feedback Alert */}
        {saveSuccessMessage && (
          <div className="p-3 bg-emerald-950/80 border border-emerald-500/50 rounded-xl text-xs text-emerald-300 flex items-center space-x-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-400" />
            <span>{saveSuccessMessage}</span>
          </div>
        )}

        {saveErrorMessage && (
          <div className="p-3 bg-rose-950/80 border border-rose-500/50 rounded-xl text-xs text-rose-200 flex items-center space-x-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
            <span>{saveErrorMessage}</span>
          </div>
        )}

        {/* Ente Information & Progress Strip */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-4 border-t border-slate-800 text-xs">
          <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-1">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Responsable Operativo</span>
            <div className="font-semibold text-white line-clamp-1">{currentEnte?.director}</div>
            <div className="text-[10px] text-slate-400 font-mono">C.I. {currentEnte?.cedula} &bull; {currentEnte?.region}</div>
          </div>

          <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-1">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Ventana de Captura Institucional</span>
            <div className="font-semibold text-blue-300 font-mono">
              {calendar ? `${calendar.diaSemana} ${calendar.fechaActual} · ${calendar.horaActual}` : 'Consultando calendario…'}
            </div>
            <div className="text-[10px] text-slate-400 leading-snug">
              Diaria hasta 23:59 · Semanal {semanalWindowOpen ? 'ABIERTA' : 'solo viernes'} · Mensual directa{' '}
              {monthlyDirectWindowOpen ? 'ABIERTA' : `último viernes ${calendar?.mesActual.ultimoViernes || '—'}`}
            </div>
          </div>

          <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-1">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Distribución de Frecuencia</span>
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="text-blue-300 font-bold">{stats.semanales} Semanales</span>
              <span className="text-slate-400">&bull;</span>
              <span className="text-emerald-300 font-bold">{stats.diarias} Diarias</span>
              <span className="text-slate-400">&bull;</span>
              <span className="text-purple-300 font-bold">{stats.mensuales} Mensuales</span>
            </div>
            <div className="text-[10px] text-slate-400">Total normado: {stats.total} indicadores</div>
          </div>

          <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-slate-400 uppercase font-semibold">Progreso de Captura</span>
              <span className="font-bold text-white font-mono">{completedCount} / {enteIndicators.length} ({completionPercentage}%)</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
              <div 
                className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${completionPercentage}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Calendario institucional y ventanas de captura */}
      <div className="bg-slate-900 text-white rounded-xl border border-slate-800 p-4 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CalendarClock className="w-4 h-4 text-blue-400 mt-0.5" />
            <div className="text-xs">
              <div className="font-bold">
                Calendario Institucional · {calendar ? `${calendar.diaSemana} ${calendar.fechaActual} (${calendar.horaActual})` : 'Cargando…'}
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                {calendar
                  ? `Zona: ${calendar.zonaHoraria} · Semana epidemiológica ${calendar.semanaActual.semana}/${calendar.semanaActual.ano} (${calendar.semanaActual.periodoDesde} al ${calendar.semanaActual.periodoHasta})`
                  : calendarError || 'Consultando ventanas de captura en el servidor…'}
              </div>
            </div>
          </div>
          {calendar && (
            <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
              <span className="px-2 py-1 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Diaria: hasta 23:59
              </span>
              <span className={`px-2 py-1 rounded-md border ${semanalWindowOpen ? 'bg-blue-500/15 text-blue-200 border-blue-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                Semanal: {semanalWindowOpen ? 'ABIERTA hasta 23:59' : 'solo viernes'}
              </span>
              <span className={`px-2 py-1 rounded-md border ${monthlyDirectWindowOpen ? 'bg-purple-500/15 text-purple-200 border-purple-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'}`}>
                Mensual directa: {monthlyDirectWindowOpen ? 'ABIERTA' : `último viernes ${calendar.mesActual.ultimoViernes}`}
              </span>
            </div>
          )}
        </div>
        {calendar && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
            <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-300">
              {calendar.ventanas.DIARIA.mensaje}
            </div>
            <div className={`p-2.5 rounded-lg border ${semanalWindowOpen ? 'bg-blue-950/60 border-blue-800 text-blue-200' : 'bg-slate-800/80 border-slate-700 text-slate-400'}`}>
              {calendar.ventanas.SEMANAL.mensaje}
            </div>
          </div>
        )}
      </div>

      {/* Filter Tabs and Quick Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold text-slate-500 mr-2 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span>Periodicidad:</span>
          </span>

          <button
            type="button"
            onClick={() => setActiveFrequency('Diaria')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeFrequency === 'Diaria'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Diaria (Hoy · 23:59)</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
              activeFrequency === 'Diaria' ? 'bg-emerald-700 text-emerald-100' : 'bg-slate-200 text-slate-700'
            }`}>
              {stats.diarias}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveFrequency('Semanal')}
            disabled={!semanalWindowOpen}
            title={semanalWindowOpen ? 'Captura semanal habilitada hasta las 23:59' : (calendar?.ventanas.SEMANAL.mensaje || 'Solo viernes hasta las 23:59')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              !semanalWindowOpen
                ? 'bg-slate-100 text-slate-400 opacity-60 cursor-not-allowed'
                : activeFrequency === 'Semanal'
                  ? 'bg-blue-600 text-white shadow-xs cursor-pointer'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer'
            }`}
          >
            {!semanalWindowOpen && <Lock className="w-3 h-3" />}
            <span>Semanal (Viernes)</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
              activeFrequency === 'Semanal' && semanalWindowOpen ? 'bg-blue-700 text-blue-100' : 'bg-slate-200 text-slate-700'
            }`}>
              {stats.semanales}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveFrequency('Mensual')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeFrequency === 'Mensual'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Mensual (Consolidado · solo lectura)</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
              activeFrequency === 'Mensual' ? 'bg-purple-700 text-purple-100' : 'bg-slate-200 text-slate-700'
            }`}>
              {stats.mensuales}
            </span>
          </button>
        </div>

        {/* Search input */}
        <div className="relative min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por código, nombre o variable..."
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all"
          />
        </div>
      </div>

      {/* VISTA MENSUAL CONSOLIDADA (SOLO LECTURA) */}
      {activeFrequency === 'Mensual' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-purple-200 p-5 space-y-4 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-bold text-purple-700 uppercase tracking-wider">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Vista mensual de solo lectura</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 font-['Space_Grotesk'] mt-1">
                  Consolidado Mensual · {currentEnte?.siglas} · {currentMonthRef || '—'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
                  Resultado calculado exclusivamente con capturas aprobadas (semanales, diarias y mensual directa del último viernes).
                  Los datos faltantes generan advertencias y no bloquean la consolidación. Esta vista no permite editar valores.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={loadMonthlyView}
                  disabled={monthlyLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${monthlyLoading ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
                {userCanReview && monthlyView?.estadoRegistro !== 'APROBADO' && (
                  <>
                    <button
                      type="button"
                      onClick={handleGenerateMonthly}
                      disabled={monthlyBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{monthlyBusy ? 'Procesando…' : 'Generar instantánea'}</span>
                    </button>
                    {monthlyView?.persistido && (
                      <button
                        type="button"
                        onClick={handleApproveMonthly}
                        disabled={monthlyBusy}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Aprobar consolidado</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {monthlyError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{monthlyError}</span>
              </div>
            )}

            {monthlyLoading && !monthlyView && (
              <p className="text-xs text-slate-500">Calculando consolidado mensual a partir de fuentes aprobadas…</p>
            )}

            {monthlyView && (
              <>
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                  <span className={`px-2 py-1 rounded-md border ${
                    monthlyView.estado === 'COMPLETO'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : monthlyView.estado === 'COMPLETO_CON_ADVERTENCIAS'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : monthlyView.estado === 'SIN_DATOS'
                          ? 'bg-slate-100 text-slate-600 border-slate-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}>
                    Estado: {monthlyView.estado}
                  </span>
                  <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                    {monthlyView.persistido
                      ? `Instantánea ${monthlyView.consolidadoId} · ${monthlyView.estadoRegistro}`
                      : 'Vista previa calculada (sin persistir)'}
                  </span>
                  <span className="px-2 py-1 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                    Fórmula {monthlyView.formulaVersion}
                  </span>
                  {monthlyView.aprobadoPor && (
                    <span className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Aprobado por {monthlyView.aprobadoPor}
                    </span>
                  )}
                  <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                    Fuentes aprobadas: {monthlyView.fuentes.length}
                  </span>
                </div>

                {monthlyView.advertencias.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                    <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Advertencias de consolidación ({monthlyView.advertencias.length})</span>
                    </div>
                    <ul className="list-disc list-inside text-[11px] text-amber-800 space-y-0.5 max-h-40 overflow-y-auto">
                      {monthlyView.advertencias.map((warning, idx) => (
                        <li key={`${warning.tipo}-${idx}`}>{warning.mensaje}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                        <th className="py-2.5 px-3">Código</th>
                        <th className="py-2.5 px-3">Indicador</th>
                        <th className="py-2.5 px-3">Frecuencia</th>
                        <th className="py-2.5 px-3">Método mensual</th>
                        <th className="py-2.5 px-3 text-right">Valor consolidado</th>
                        <th className="py-2.5 px-3">Fuentes</th>
                        <th className="py-2.5 px-3">Fórmula oficial</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {monthlyView.items.map(item => (
                        <tr key={item.codigo} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{item.codigo}</td>
                          <td className="py-2.5 px-3 text-slate-700">{item.nombre}</td>
                          <td className="py-2.5 px-3 text-slate-500">{item.frecuencia}</td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-slate-800">{item.metodo}</span>
                            <div className="text-[10px] text-slate-500">{item.metodoDescripcion}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                            {item.valorConsolidado !== null
                              ? item.valorConsolidado.toLocaleString('es-VE')
                              : 'Sin datos'}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-slate-500">
                            {item.cantidadMuestras} · {item.fuenteTipo}
                          </td>
                          <td className="py-2.5 px-3 text-[11px]">
                            <code className="font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">
                              {item.formulaOficial || '—'}
                            </code>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="text-[10px] text-slate-500 space-y-0.5">
                  <div>
                    Semanas del mes: {monthlyView.semanas.map(s => `${s.semana}/${s.ano} (${s.viernes})`).join(', ') || '—'}
                  </div>
                  {monthlyView.hashSha256 && (
                    <div className="font-mono">
                      Hash del consolidado: {monthlyView.hashSha256}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* RESUMEN SEMANAL DE DIARIAS APROBADAS + BLOQUE MENSUAL DIRECTO */}
      {activeFrequency === 'Semanal' && (
        <div className="bg-white rounded-2xl border border-blue-200 p-4 space-y-2 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-800">
              <Layers className="w-4 h-4 text-blue-600" />
              <span>Resumen semanal de valores diarios aprobados</span>
            </div>
            <span className="text-[11px] text-slate-500">
              {weeklySummary
                ? `Corte ${weeklySummary.semana}/${weeklySummary.ano} · ${weeklySummary.periodoDesde} al ${weeklySummary.periodoHasta}`
                : 'Cargando…'}
            </span>
          </div>
          {weeklySummaryLoading ? (
            <p className="text-xs text-slate-500">Consultando capturas diarias aprobadas…</p>
          ) : weeklySummary ? (
            <>
              <div className="text-[11px] text-slate-600">
                Días con captura diaria aprobada:{' '}
                <strong>{weeklySummary.diasConCapturaAprobada} de {weeklySummary.diasEsperados}</strong>
                {weeklySummary.diasFaltantes.length > 0 && (
                  <span className="text-amber-700">
                    {' '}· Advertencia: faltan {weeklySummary.diasFaltantes.length} día(s) ({weeklySummary.diasFaltantes.join(', ')})
                  </span>
                )}
              </div>
              {weeklySummary.indicadores.length === 0 ? (
                <p className="text-xs text-slate-500">Aún no hay valores diarios aprobados en esta semana.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th className="py-1.5 pr-2">Código</th>
                        <th className="py-1.5 pr-2">Indicador</th>
                        <th className="py-1.5 pr-2">Método</th>
                        <th className="py-1.5 pr-2 text-right">Valor resumen</th>
                        <th className="py-1.5 pr-2 text-right">Muestras</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {weeklySummary.indicadores.map(ind => (
                        <tr key={ind.codigo}>
                          <td className="py-1.5 pr-2 font-mono font-bold text-slate-800">{ind.codigo}</td>
                          <td className="py-1.5 pr-2 text-slate-700">{ind.nombre}</td>
                          <td className="py-1.5 pr-2 text-slate-500">{ind.metodo}</td>
                          <td className="py-1.5 pr-2 text-right font-mono font-bold text-slate-900">
                            {ind.valorResumen !== null ? ind.valorResumen.toLocaleString('es-VE') : '—'}
                          </td>
                          <td className="py-1.5 pr-2 text-right text-slate-500">{ind.muestras.length}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-slate-500">No fue posible consultar el resumen semanal de capturas diarias.</p>
          )}
        </div>
      )}

      {activeFrequency === 'Semanal' && (
        <div className={`rounded-2xl border p-4 space-y-3 shadow-sm ${
          monthlyDirectWindowOpen ? 'bg-purple-50/70 border-purple-300' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-purple-900">
                {monthlyDirectWindowOpen ? (
                  <CalendarClock className="w-4 h-4 text-purple-600" />
                ) : (
                  <Lock className="w-4 h-4 text-slate-500" />
                )}
                <span>Bloque mensual directo · Último viernes del mes</span>
              </div>
              <p className="text-[11px] text-slate-600 mt-1">
                {calendar?.ventanas.MENSUAL_DIRECTA.mensaje || 'La carga mensual directa solo se habilita el último viernes del mes hasta las 23:59.'}
                {' '}Mes de referencia: <strong>{currentMonthRef || '—'}</strong> · Indicadores mensuales del ente:{' '}
                <strong>{monthlyDirectIndicators.length}</strong>.
              </p>
            </div>
            {monthlyDirectIndicators.length > 0 && monthlyDirectWindowOpen && userCanCapture && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleSaveMonthlyDirect(false)}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Borrador mensual</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveMonthlyDirect(true)}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar mensual a revisión</span>
                </button>
              </div>
            )}
          </div>

          {monthlyDirectIndicators.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              Este ente no tiene indicadores con frecuencia Mensual en su checklist.
            </p>
          ) : !monthlyDirectWindowOpen ? (
            <p className="text-[11px] text-slate-500">
              Los indicadores mensuales directos se habilitan para edición el último viernes del mes
              ({calendar?.mesActual.ultimoViernes || '—'}) hasta las 23:59. El consolidado mensual se consulta en la pestaña Mensual.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {monthlyDirectIndicators.map(indicator => {
                const rec = records[indicator.codigo] || { variables: {} };
                const parsedVars = parseIndicatorVariables(indicator);
                return (
                  <div key={indicator.id || indicator.codigo} className="bg-white rounded-xl border border-purple-200 p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 bg-purple-100 text-purple-800 border border-purple-200 font-mono font-bold text-[10px] rounded">
                            {indicator.codigo}
                          </span>
                          <span className="text-[10px] text-slate-500">{indicator.dimension}</span>
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-1">{indicator.nombre}</div>
                        <div className="text-[11px] text-slate-500">{indicator.descripcion}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[9px] uppercase font-bold text-slate-400">Valor</div>
                        <div className="text-base font-mono font-bold text-slate-900">
                          {rec.logrado !== undefined ? rec.logrado.toLocaleString() : '0'}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {parsedVars.map(variable => (
                        <div key={variable.key} className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                          <label className="block text-[10px] font-bold font-mono text-slate-700 mb-1">
                            {variable.key}
                          </label>
                          <input
                            type="number"
                            step="any"
                            disabled={!userCanCapture}
                            value={rec.variables[variable.key] ?? ''}
                            onChange={e => handleVariableChange(indicator.codigo, variable.key, e.target.value)}
                            placeholder="0"
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/30 disabled:bg-slate-100"
                          />
                        </div>
                      ))}
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">Meta Mensual</label>
                        <input
                          type="number"
                          step="any"
                          disabled={!userCanCapture}
                          value={rec.meta ?? ''}
                          onChange={e => handleMetaChange(indicator.codigo, e.target.value)}
                          placeholder="Meta"
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500/30 disabled:bg-slate-100"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      disabled={!userCanCapture}
                      value={rec.observaciones || ''}
                      onChange={e => handleObservacionesChange(indicator.codigo, e.target.value)}
                      placeholder="Observaciones técnicas del reporte mensual…"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-500/30 disabled:bg-slate-100"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeFrequency === 'Diaria' && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-[11px] text-emerald-900 flex items-start gap-2">
          <Calendar className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
          <span>
            Captura diaria del <strong>{calendar?.fechaActual || 'día en curso'}</strong> (ventana hasta las 23:59, hora de Venezuela).
            Solo se muestran indicadores con frecuencia <strong>Diaria</strong> asignados al ente {currentEnte?.siglas}.
            El resumen consolidado de la semana se consulta en la pestaña Semanal los viernes.
          </span>
        </div>
      )}

      {/* List of Parameterized Indicators for this Ente */}
      {activeFrequency !== 'Mensual' && (
      <div className="space-y-4">
        {filteredIndicators.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
            <Info className="w-8 h-8 text-slate-400 mx-auto" />
            <h3 className="text-sm font-bold text-slate-700">No se encontraron indicadores</h3>
            <p className="text-xs text-slate-500">
              No hay indicadores asignados con el criterio de búsqueda o filtro de frecuencia seleccionado.
            </p>
          </div>
        ) : (
          filteredIndicators.map((indicator, index) => {
            const rec = records[indicator.codigo] || { variables: {} };
            const parsedVars = parseIndicatorVariables(indicator);
            const isFilled = rec.logrado !== undefined && rec.logrado > 0;

            return (
              <div
                key={indicator.id || indicator.codigo}
                className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4 hover:border-blue-300 transition-all"
              >
                {/* Header: Code, Name, Frequency, Dimension */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 bg-blue-100 text-blue-800 border border-blue-200 font-mono font-bold text-xs rounded-md">
                        {indicator.codigo}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                        indicator.frecuencia === 'Diaria' 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : indicator.frecuencia === 'Semanal'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-purple-50 text-purple-700 border-purple-200'
                      }`}>
                        {indicator.frecuencia}
                      </span>
                      <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                        {indicator.dimension}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {indicator.eje}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] pt-1">
                      {indicator.nombre}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {indicator.descripcion}
                    </p>
                  </div>

                  {/* Calculated Result Badge */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-[140px] text-right flex flex-col justify-between self-start sm:self-auto">
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">Valor Resultante</span>
                    <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                      {rec.logrado !== undefined ? rec.logrado.toLocaleString() : '0'}
                      <span className="text-xs font-normal text-slate-500 ml-1">
                        {(indicator as any).unidad || ''}
                      </span>
                    </div>
                    {onOpenFormulaAssistant && (
                      <button
                        type="button"
                        onClick={() => onOpenFormulaAssistant(indicator.codigo)}
                        className="text-[10px] text-blue-600 font-semibold hover:underline flex items-center justify-end gap-1 mt-1 cursor-pointer"
                      >
                        <Calculator className="w-3 h-3" />
                        <span>Ver en Asistente</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Mathematical Formula Banner */}
                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
                      Fórmula Oficial:
                    </span>
                    <code className="text-xs font-mono font-bold text-blue-700 bg-white px-2 py-0.5 rounded border border-blue-200">
                      {indicator.formula}
                    </code>
                  </div>
                  <div className="text-[11px] text-slate-500 line-clamp-1 italic">
                    Variables: {indicator.variables}
                  </div>
                </div>

                {/* Dynamic Variable Input Fields */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Captura de Variables Primarias de Medición:
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {parsedVars.map(v => (
                      <div key={v.key} className="bg-slate-50/70 p-2.5 rounded-lg border border-slate-200 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <label className="font-bold font-mono text-slate-700">
                            {v.key}
                          </label>
                          <span className="text-[10px] text-slate-400 line-clamp-1 max-w-[120px]" title={v.label}>
                            {v.label}
                          </span>
                        </div>
                        <input
                          type="number"
                          step="any"
                          disabled={!userCanCapture}
                          value={rec.variables[v.key] ?? ''}
                          onChange={(e) => handleVariableChange(indicator.codigo, v.key, e.target.value)}
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:bg-slate-100"
                        />
                      </div>
                    ))}

                    {/* Meta Semanal si aplica */}
                    <div className="bg-slate-50/70 p-2.5 rounded-lg border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <label className="font-bold text-slate-700">
                          Meta Semanal
                        </label>
                        <span className="text-[10px] text-slate-400">Objetivo</span>
                      </div>
                      <input
                        type="number"
                        step="any"
                        disabled={!userCanCapture}
                        value={rec.meta ?? ''}
                        onChange={(e) => handleMetaChange(indicator.codigo, e.target.value)}
                        placeholder="Meta planificada"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Observaciones y Justificación Técnica */}
                <div className="pt-1">
                  <input
                    type="text"
                    disabled={!userCanCapture}
                    value={rec.observaciones || ''}
                    onChange={(e) => handleObservacionesChange(indicator.codigo, e.target.value)}
                    placeholder="Observaciones técnicas, incidencias o justificación de variación respecto al corte anterior..."
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:bg-slate-100"
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
      )}

      {/* Bottom Sticky Action Bar */}
      <div className="sticky bottom-4 bg-slate-900 text-white p-4 rounded-xl shadow-2xl border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center space-x-3 text-xs">
          <div className="w-8 h-8 rounded-lg bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-blue-300">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-white">
              {activeFrequency === 'Mensual'
                ? `Consolidado Mensual (solo lectura) de ${currentEnte.siglas} · ${currentMonthRef}`
                : activeFrequency === 'Diaria'
                  ? `Captura Diaria de ${currentEnte.siglas} · ${calendar?.fechaActual || 'hoy'} · ${completedCount} de ${enteIndicators.length} cargados (${completionPercentage}%)`
                  : `Corte Semanal de ${currentEnte.siglas} · ${completedCount} de ${enteIndicators.length} cargados (${completionPercentage}%)`}
            </div>
            <div className="text-[11px] text-slate-400">
              {activeFrequency === 'Mensual'
                ? 'Valores derivados de fuentes aprobadas · Solo lectura · No editable'
                : 'Validación continua bajo norma SCIC · Flujo RACI con aprobación del coordinador'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Plantilla Excel</span>
          </button>

          {activeFrequency !== 'Mensual' && (
            <>
              <button
                type="button"
                onClick={() => handleSaveEnteData(false)}
                disabled={saveDisabled}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                Guardar Borrador
              </button>

              <button
                type="button"
                onClick={() => handleSaveEnteData(true)}
                disabled={saveDisabled}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold shadow-md transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{activeFrequency === 'Diaria' ? 'Enviar diaria (RACI)' : 'Refrendar y Enviar (RACI)'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Modal de Personalización de Checklist de Indicadores por Ente */}
      {isChecklistModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in">
          <div className="bg-slate-50 w-full max-w-6xl max-h-[92vh] rounded-2xl shadow-2xl border border-slate-700 flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center space-x-2.5">
                <CheckSquare className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-bold text-sm tracking-tight text-white">
                    Configuración de Checklist &bull; {currentEnte.siglas}
                  </h3>
                  <span className="text-[10px] text-slate-400">
                    Active indicadores no asignados para habilitar su captura en la planilla de este Ente
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsChecklistModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: Componente EnteChecklistManager */}
            <div className="overflow-y-auto p-2 sm:p-4 flex-1">
              <EnteChecklistManager
                initialEnteId={selectedEnteId}
                onNavigateToCapture={() => setIsChecklistModalOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
