import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  History,
  Lock,
  RefreshCw,
  Send,
  XCircle
} from 'lucide-react';
import {
  CaptureWorkflowHistoryItem,
  CaptureWorkflowRecord,
  CaptureWorkflowStatus,
  EnteRole,
  UserAccount
} from '../types';
import {
  canUserCaptureForEnte,
  canUserReviewEnte,
  getEnteRoleOption
} from '../utils/capturePermissions';

interface CapturaWorkflowPanelProps {
  currentUser: UserAccount | null | undefined;
  enteId: string;
  semana: number;
  ano: number;
  refreshKey?: number;
  onWorkflowChange?: () => void;
}

interface WorkflowPermissions {
  rolesEnte: EnteRole[];
  puedeCapturar: boolean;
  puedeEnviar: boolean;
  puedeRevisar: boolean;
  esAutorDeCaptura: boolean;
}

const STATUS_META: Record<
  CaptureWorkflowStatus,
  { label: string; description: string; className: string }
> = {
  BORRADOR: {
    label: 'Borrador',
    description: 'Editable por el operador del ente. Aún no ingresa al consolidado oficial.',
    className: 'bg-slate-100 text-slate-700 border-slate-200'
  },
  EN_REVISION: {
    label: 'En revisión',
    description: 'Bloqueada para edición mientras el coordinador del ente la valida.',
    className: 'bg-blue-50 text-blue-700 border-blue-200'
  },
  OBSERVADO: {
    label: 'Observado',
    description: 'Devuelta por el coordinador con observaciones. El operador debe corregir.',
    className: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  CORREGIDO: {
    label: 'Corregido',
    description: 'Correcciones guardadas por el operador. Lista para reenviar a revisión.',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200'
  },
  APROBADO: {
    label: 'Aprobado · Carga definitiva',
    description: 'Aprobada por el coordinador. Inmutable y disponible para consolidación.',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  }
};

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('es-VE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const CapturaWorkflowPanel: React.FC<CapturaWorkflowPanelProps> = ({
  currentUser,
  enteId,
  semana,
  ano,
  refreshKey = 0,
  onWorkflowChange
}) => {
  const [captura, setCaptura] = useState<CaptureWorkflowRecord | null>(null);
  const [historial, setHistorial] = useState<CaptureWorkflowHistoryItem[]>([]);
  const [permisos, setPermisos] = useState<WorkflowPermissions | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [comentario, setComentario] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [focusCapturaId, setFocusCapturaId] = useState<string | null>(null);
  const [bandejaOpen, setBandejaOpen] = useState(false);
  const [bandeja, setBandeja] = useState<CaptureWorkflowRecord[]>([]);
  const [bandejaLoading, setBandejaLoading] = useState(false);

  const activeEnte = captura?.enteId || enteId;
  const hasSession = Boolean(currentUser);

  const loadEstado = useCallback(async () => {
    if (!hasSession) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (focusCapturaId) {
        params.set('capturaId', focusCapturaId);
      } else {
        if (!enteId) {
          setCaptura(null);
          setHistorial([]);
          return;
        }
        params.set('enteId', enteId);
        params.set('semana', String(semana));
        params.set('ano', String(ano));
      }

      const response = await fetch(`/api/v1/captura/estado?${params.toString()}`, {
        credentials: 'same-origin'
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        setError(data.error || 'No fue posible consultar el estado de la captura.');
        setCaptura(null);
        setHistorial([]);
        setPermisos(null);
        return;
      }

      setCaptura(data.captura || null);
      setHistorial(Array.isArray(data.historial) ? data.historial : []);
      setPermisos(data.permisos || null);
    } catch {
      setError('Error de conexión al consultar el estado de la captura.');
    } finally {
      setLoading(false);
    }
  }, [hasSession, enteId, semana, ano, focusCapturaId]);

  const loadBandeja = useCallback(async () => {
    if (!hasSession) return;
    setBandejaLoading(true);
    try {
      const response = await fetch('/api/v1/captura/bandeja?estado=EN_REVISION', {
        credentials: 'same-origin'
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.success && Array.isArray(data.capturas)) {
        setBandeja(data.capturas);
      } else {
        setBandeja([]);
      }
    } catch {
      setBandeja([]);
    } finally {
      setBandejaLoading(false);
    }
  }, [hasSession]);

  useEffect(() => {
    loadEstado();
  }, [loadEstado, refreshKey]);

  useEffect(() => {
    if (bandejaOpen) {
      loadBandeja();
    }
  }, [bandejaOpen, loadBandeja, refreshKey]);

  const puedeCapturar = useMemo(() => {
    if (permisos) return permisos.puedeCapturar;
    return canUserCaptureForEnte(currentUser, activeEnte);
  }, [permisos, currentUser, activeEnte]);

  const puedeRevisar = useMemo(() => {
    if (permisos) return permisos.puedeRevisar;
    return canUserReviewEnte(currentUser, activeEnte);
  }, [permisos, currentUser, activeEnte]);

  const esAutor = Boolean(
    permisos?.esAutorDeCaptura ||
      (captura && currentUser && (captura.usuarioId === currentUser.id || captura.enviadoPor === currentUser.id))
  );

  const rolesEnte: EnteRole[] = permisos?.rolesEnte || [];

  const handleEnviar = async () => {
    if (!captura) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/v1/captura/enviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ capturaId: captura.id })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        setFeedback({ type: 'error', text: data.error || data.message || 'No fue posible enviar a revisión.' });
        return;
      }
      setFeedback({ type: 'success', text: data.message || 'Captura enviada a revisión.' });
      await loadEstado();
      if (bandejaOpen) await loadBandeja();
      onWorkflowChange?.();
    } catch {
      setFeedback({ type: 'error', text: 'Error de conexión al enviar la captura.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (decision: 'APROBAR' | 'OBSERVAR') => {
    if (!captura) return;
    if (decision === 'OBSERVAR' && !comentario.trim()) {
      setFeedback({ type: 'error', text: 'Indique el motivo de la observación antes de devolver la captura.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/v1/captura/revisar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ capturaId: captura.id, decision, comentario })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        setFeedback({ type: 'error', text: data.error || data.message || 'No fue posible registrar la revisión.' });
        return;
      }
      setFeedback({
        type: 'success',
        text:
          data.message ||
          (decision === 'APROBAR'
            ? 'Captura aprobada y cargada definitivamente.'
            : 'Captura observada y devuelta al operador.')
      });
      setComentario('');
      await loadEstado();
      if (bandejaOpen) await loadBandeja();
      onWorkflowChange?.();
    } catch {
      setFeedback({ type: 'error', text: 'Error de conexión al registrar la decisión.' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!currentUser) return null;

  const statusMeta = captura ? STATUS_META[captura.estado] || STATUS_META.BORRADOR : null;
  const canSendNow =
    Boolean(captura) &&
    puedeCapturar &&
    ['BORRADOR', 'OBSERVADO', 'CORREGIDO'].includes(captura!.estado) &&
    captura!.corteEstado === 'ABIERTO';
  const canReviewNow =
    Boolean(captura) &&
    captura!.estado === 'EN_REVISION' &&
    puedeRevisar &&
    !esAutor;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="p-4 bg-gradient-to-r from-slate-900 via-slate-800 to-blue-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start space-x-3">
          <div className="p-2 rounded-xl bg-blue-500/20 border border-blue-400/30 text-blue-300">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold font-['Space_Grotesk']">
              Flujo RACI de Aprobación · Carga definitiva del ente
            </h3>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Ente <strong className="text-white">{activeEnte || 'Sin ente'}</strong> · Corte{' '}
              <strong className="text-white">
                {captura?.semana ?? semana}/{captura?.ano ?? ano}
              </strong>
              {focusCapturaId && (
                <button
                  type="button"
                  onClick={() => {
                    setFocusCapturaId(null);
                    setFeedback(null);
                  }}
                  className="ml-2 underline text-blue-300 hover:text-blue-200 cursor-pointer"
                >
                  Volver a mi ente
                </button>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => loadEstado()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          <button
            type="button"
            onClick={() => setBandejaOpen(prev => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-blue-400/40 text-[11px] font-semibold text-white cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Bandeja de revisión {bandejaOpen && bandeja.length > 0 ? `(${bandeja.length})` : ''}
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {rolesEnte.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="font-semibold text-slate-500 uppercase tracking-wider">Sus roles RACI en este ente:</span>
            {rolesEnte.map(role => {
              const option = getEnteRoleOption(role);
              return (
                <span
                  key={role}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-bold ${option.color}`}
                  title={option.descripcion}
                >
                  {option.raci} · {option.siglas}
                </span>
              );
            })}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {!loading && !captura && !error && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
            <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              Aún no existe captura registrada para este ente en el corte{' '}
              <strong>{semana}/{ano}</strong>. El <strong>OPERADOR_ENTE</strong> debe guardar el borrador para iniciar el flujo de aprobación.
            </span>
          </div>
        )}

        {captura && statusMeta && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-3">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 font-mono">{captura.id}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-500">
                      v{captura.version}
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusMeta.className}`}>
                    {captura.estado === 'APROBADO' ? (
                      <Lock className="w-3 h-3" />
                    ) : captura.estado === 'EN_REVISION' ? (
                      <Clock className="w-3 h-3" />
                    ) : captura.estado === 'OBSERVADO' ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3" />
                    )}
                    {statusMeta.label}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">{statusMeta.description}</p>
                {captura.observaciones && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                    <strong>Observaciones del coordinador:</strong> {captura.observaciones}
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] text-slate-500 pt-1">
                  <div>
                    <div className="uppercase font-bold text-slate-400">Capturada por</div>
                    <div className="font-mono text-slate-700">{captura.usuarioId}</div>
                  </div>
                  <div>
                    <div className="uppercase font-bold text-slate-400">Enviada</div>
                    <div className="text-slate-700">{formatDateTime(captura.enviadoAt)}</div>
                  </div>
                  <div>
                    <div className="uppercase font-bold text-slate-400">Revisada por</div>
                    <div className="font-mono text-slate-700">{captura.revisadoPor || '—'}</div>
                  </div>
                  <div>
                    <div className="uppercase font-bold text-slate-400">Aprobada</div>
                    <div className="text-slate-700">{formatDateTime(captura.aprobadoAt)}</div>
                  </div>
                </div>

                {captura.corteEstado && captura.corteEstado !== 'ABIERTO' && (
                  <div className="text-[10px] text-slate-500">
                    Estado del corte: <strong>{captura.corteEstado}</strong>
                  </div>
                )}
              </div>

              {/* Acciones del operador */}
              {canSendNow && (
                <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-[11px] text-blue-900">
                    <strong>Operador del ente:</strong> al enviar, la captura queda bloqueada para edición hasta la decisión del coordinador.
                  </div>
                  <button
                    type="button"
                    onClick={handleEnviar}
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {captura.estado === 'OBSERVADO' ? 'Reenviar a revisión' : 'Enviar a revisión'}
                  </button>
                </div>
              )}

              {/* Acciones del coordinador */}
              {canReviewNow && (
                <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                  <div className="text-[11px] text-emerald-900">
                    <strong>Coordinador del ente:</strong> apruebe para cargar definitivamente los indicadores o devuelva con observaciones para corrección.
                  </div>
                  <textarea
                    value={comentario}
                    onChange={event => setComentario(event.target.value)}
                    rows={2}
                    placeholder="Comentario u observación para el operador (obligatorio si observa)…"
                    className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    aria-label="Comentario de revisión"
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleDecision('OBSERVAR')}
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Observar y devolver
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision('APROBAR')}
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Aprobar y cargar definitivamente
                    </button>
                  </div>
                </div>
              )}

              {captura.estado === 'EN_REVISION' && esAutor && puedeRevisar && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                  <strong>Separación de funciones:</strong> usted registró o envió esta captura; otro coordinador del ente debe revisarla.
                </div>
              )}

              {captura.estado === 'APROBADO' && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Carga definitiva inmutable. Disponible para el cierre del corte y los tableros consolidados.</span>
                </div>
              )}
            </div>

            {/* Historial */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 mb-2">
                <History className="w-3.5 h-3.5 text-blue-600" />
                Historial inmutable ({historial.length})
              </div>
              <ol className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {historial.map(item => (
                  <li key={item.id} className="text-[10px] border-l-2 border-blue-300 pl-2.5 py-0.5">
                    <div className="font-bold text-slate-800">
                      {item.estadoNuevo}
                      {item.estadoAnterior ? ` · desde ${item.estadoAnterior}` : ''}
                    </div>
                    <div className="text-slate-500">
                      {formatDateTime(item.createdAt)} · <span className="font-mono">{item.actorId}</span>
                    </div>
                    {item.comentario && <div className="text-slate-600 mt-0.5 italic">“{item.comentario}”</div>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}

        {bandejaOpen && (
          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-blue-600" />
                Bandeja de capturas en revisión
              </h4>
              <button
                type="button"
                onClick={loadBandeja}
                disabled={bandejaLoading}
                className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold cursor-pointer disabled:opacity-60"
              >
                {bandejaLoading ? 'Cargando…' : 'Refrescar'}
              </button>
            </div>
            {bandeja.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No hay capturas en revisión visibles para su perfil.
              </p>
            ) : (
              <div className="space-y-2">
                {bandeja.map(item => {
                  const meta = STATUS_META[item.estado] || STATUS_META.BORRADOR;
                  return (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="text-[11px]">
                        <div className="font-bold text-slate-900">
                          {item.enteId} · Corte {item.semana}/{item.ano}
                        </div>
                        <div className="text-slate-500 font-mono text-[10px]">
                          {item.id} · v{item.version} · enviada {formatDateTime(item.enviadoAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${meta.className}`}>
                          {meta.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setFocusCapturaId(item.id);
                            setFeedback(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-700 text-white text-[10px] font-semibold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          Abrir revisión
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
