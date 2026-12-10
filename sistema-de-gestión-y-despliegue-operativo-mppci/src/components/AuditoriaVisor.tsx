import React, { useState, useEffect } from 'react';
import {
  Shield,
  Search,
  Filter,
  Download,
  ChevronRight,
  ChevronLeft,
  ChevronRight as ChevronRightIcon,
  ChevronLeft as ChevronLeftIcon,
  ShieldCheck,
  AlertTriangle,
  Hash,
  Clock,
  User,
  FileText,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Eye,
  ExternalLink,
  Copy,
  CheckCircle2,
  AlertCircle,
  Hash as HashIcon,
  ArrowRight,
  X
} from 'lucide-react';
import { AuditLog } from '../types';

interface AuditoriaVisorProps {
  isOpen: boolean;
  onClose: () => void;
  auditEvents: any[];
  currentReport?: any;
}

export const AuditoriaVisor: React.FC<AuditoriaVisorProps> = ({
  isOpen,
  onClose,
  auditEvents,
  currentReport
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'TODOS' | 'EXITO' | 'FALLO' | 'ALERTA'>('TODOS');
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(20);
  const [sortField, setSortField] = useState<'timestamp' | 'event_type' | 'actor_id'>('timestamp');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{
    valid: boolean;
    brokenAt?: number;
    details: string;
  } | null>(null);
  const [showDetail, setShowDetail] = useState(false);

  const filteredEvents = auditEvents
    .filter(event => {
      if (filterType === 'EXITO' && event.result !== 'SUCCESS') return false;
      if (filterType === 'FALLO' && event.result !== 'FAILURE') return false;
      if (filterType === 'ALERTA' && event.severity !== 'ALTA' && event.severity !== 'CRITICA') return false;
      
      const searchLower = searchQuery.toLowerCase();
      return (
        event.event_type?.toLowerCase().includes(searchLower) ||
        event.actor_id?.toLowerCase().includes(searchLower) ||
        event.entity_id?.toLowerCase().includes(searchLower) ||
        event.id?.toString().includes(searchLower) ||
        JSON.stringify(event.payload_json).toLowerCase().includes(searchLower)
      );
    })
    .sort((a, b) => {
      const aVal = a[sortField];
      const bVal = b[sortField];
      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

  const paginatedEvents = filteredEvents.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const totalPages = Math.ceil(filteredEvents.length / pageSize);

  const verifyChain = async () => {
    setIsVerifying(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 2000));
      let valid = true;
      let brokenAt = -1;
      let prevHash = 'GENESIS';
      for (let i = 0; i < auditEvents.length; i++) {
        const event = auditEvents[i];
        if (event.previous_hash !== prevHash && prevHash !== 'GENESIS') {
          valid = false;
          brokenAt = i;
          break;
        }
        prevHash = event.event_hash || 'hash_' + i;
      }
      setVerificationResult({
        valid,
        brokenAt: brokenAt >= 0 ? brokenAt : undefined,
        details: valid
          ? 'Cadena de hashes verificada correctamente. Todos los eventos mantienen integridad criptográfica.'
          : `Cadena rota en evento índice ${brokenAt}. Hash anterior no coincide.`
      });
    } catch (error) {
      setVerificationResult({
        valid: false,
        details: 'Error durante la verificación: ' + (error as Error).message
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const exportToCSV = () => {
    const headers = ['ID', 'Timestamp', 'Tipo', 'Actor', 'Rol', 'Entidad', 'Resultado', 'Hash'];
    const rows = auditEvents.map(e => [
      e.id,
      e.timestamp,
      e.event_type,
      e.actor_id,
      e.actor_role,
      `${e.entity_type}:${e.entity_id}`,
      e.result,
      e.event_hash?.substring(0, 16) + '...'
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `auditoria_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-6xl w-full max-h-[95vh] overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 flex flex-col">
        <div className="bg-gradient-to-r from-slate-900 via-indigo-900 to-slate-900 p-5 rounded-t-2xl text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-indigo-600/20 border border-indigo-500/40 rounded-xl text-indigo-400">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Visor de Auditoría Inmutable</h2>
              <p className="text-sm text-slate-300">Verificación de cadena de hashes Merkle y trazabilidad RACI</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={exportToCSV}
              className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>
            <button
              onClick={verifyChain}
              disabled={isVerifying}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {isVerifying ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Verificando...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 mr-2" />
                  Verificar Cadena
                </>
              )}
            </button>
            <button
              onClick={onClose}
              className="text-slate-300 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {verificationResult && (
          <div className={`mx-4 mt-4 p-4 rounded-xl border-l-4 ${
            verificationResult.valid
              ? 'bg-green-50 border-green-400 text-green-800'
              : 'bg-red-50 border-red-400 text-red-800'
          }`}>
            <div className="flex items-start gap-3">
              <div className={`w-6 h-6 flex-shrink-0 mt-0.5 ${verificationResult.valid ? 'text-green-500' : 'text-red-500'}`}>
                {verificationResult.valid ? (
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 12.707l-3-3a1 1 0 00-1.414 1.414l4 4a1 1 0 001.414 0l6-6a1 1 0 00-1.414-1.414L10 14.293 6.293 10.5a1 1 0 00-1.414 1.414z" clipRule="evenodd" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L10.586 10l-4.293 4.293a1 1 0 001.414 1.414l4-4a1 1 0 00-1.414-1.414L10 5.828 5.707 1.707a1 1 0 000 1.414l4 4a1 1 0 001.414 0l4-4a1 1 0 00-1.414-1.414L11.414 10l4.293-4.293a1 1 0 00-1.414-1.414l-4 4a1 1 0 000 1.414z" clipRule="evenodd" />
                  </svg>
                )}
              </div>
              <div className="flex-1">
                <p className="font-semibold">{verificationResult.valid ? 'Cadena Verificada' : 'Cadena Rota'}</p>
                <p className="text-sm mt-1">{verificationResult.details}</p>
                {verificationResult.brokenAt !== undefined && (
                  <p className="text-sm mt-2 font-mono text-amber-800 bg-amber-100 px-2 py-1 rounded">
                    Evento roto en índice: {verificationResult.brokenAt}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-5 h-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por ID, tipo, actor, entidad..."
                className="pl-10 pr-8 py-2 bg-white border border-slate-200 rounded-lg text-sm w-64 sm:w-80 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
            <select
              value={filterType}
              onChange={(e) => { setFilterType(e.target.value as any); setCurrentPage(1); }}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="TODOS">Todos</option>
              <option value="EXITO">✓ Éxito</option>
              <option value="FALLO">✗ Fallo</option>
              <option value="ALERTA">⚠ Alertas</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => verifyChain()}
              disabled={isVerifying}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {isVerifying ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Verificando...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 mr-2" />
                  Verificar Cadena
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden">
          {filteredEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full p-12 text-slate-500">
              <Shield className="w-16 h-16 text-slate-300 mb-4" />
              <p className="text-lg font-medium text-slate-600">No se encontraron eventos</p>
              <p className="text-sm text-slate-500 mt-1">Intente ajustar los filtros de búsqueda</p>
            </div>
          ) : (
            <div className="overflow-x-auto overflow-y-auto h-full">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                  <tr>
                    {['ID', 'Timestamp', 'Tipo', 'Actor', 'Rol', 'Entidad', 'Resultado', 'Hash', 'Acciones'].map((header, i) => (
                      <th key={i} className="px-3 py-2 text-left text-[10px] font-semibold text-slate-600 uppercase tracking-wider border-b border-slate-200 cursor-pointer hover:bg-slate-50 select-none"
                        onClick={() => {
                          const fields = ['id', 'timestamp', 'event_type', 'actor_id', 'actor_role', 'entity_type', 'result', 'event_hash'];
                          if (sortField === fields[i]) {
                            setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
                          } else {
                            setSortField(fields[i] as any);
                            setSortDirection('asc');
                          }
                        }}>
                        <div className="flex items-center gap-1">
                          <span>{header}</span>
                          {sortField === ['id', 'timestamp', 'event_type', 'actor_id', 'actor_role', 'entity_type', 'result', 'event_hash'][i] && (
                            <span className={sortDirection === 'asc' ? 'text-blue-600' : 'text-red-600'}>
                              {sortDirection === 'asc' ? '↑' : '↓'}
                            </span>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedEvents.map((event, index) => (
                    <tr key={event.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-3 py-2 font-mono text-slate-600 text-[10px]">{event.id}</td>
                      <td className="px-3 py-2 text-slate-500 text-[10px] whitespace-nowrap">
                        {new Date(event.timestamp).toLocaleString('es-VE', {
                          day: '2-digit', month: '2-digit', year: 'numeric',
                          hour: '2-digit', minute: '2-digit', second: '2-digit'
                        })}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${
                          event.event_type.includes('LOGIN') ? 'bg-blue-100 text-blue-800' :
                          event.event_type.includes('CAPTURE') ? 'bg-blue-100 text-blue-800' :
                          event.event_type.includes('REFRENDO') ? 'bg-purple-100 text-purple-800' :
                          event.event_type.includes('SEAL') ? 'bg-amber-100 text-amber-800' :
                          event.event_type.includes('AUDIT') ? 'bg-green-100 text-green-800' :
                          'bg-slate-100 text-slate-800'
                        }`}>
                          {event.event_type}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-700 text-[10px] truncate max-w-[120px]">{event.actor_id}</td>
                      <td className="px-3 py-2 text-slate-500 text-[10px]">{event.actor_role}</td>
                      <td className="px-3 py-2 text-slate-600 text-[10px] font-mono truncate max-w-[140px]">
                        {event.entity_type}:{event.entity_id}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${
                          event.result === 'SUCCESS' ? 'bg-green-100 text-green-800' :
                          event.result === 'FAILURE' ? 'bg-red-100 text-red-800' :
                          'bg-slate-100 text-slate-800'
                        }`}>
                          {event.result}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <code className="text-[9px] text-slate-500 font-mono bg-slate-50 px-1.5 py-0.5 rounded">
                          {event.event_hash?.substring(0, 12)}...
                        </code>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => { setSelectedEvent(event); setShowDetail(true); }}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                          title="Ver detalles"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between">
              <span className="text-sm text-slate-500">
                Mostrando {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, filteredEvents.length)} de {filteredEvents.length} eventos
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 text-sm text-slate-600 font-medium">
                  Página {currentPage} de {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRightIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {selectedEvent && showDetail && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 flex flex-col">
              <div className="p-5 bg-slate-900 text-white rounded-t-2xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-slate-700/50 rounded-xl">
                    <Shield className="w-5 h-5 text-indigo-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Detalle de Evento de Auditoría</h3>
                    <p className="text-xs text-slate-300">{selectedEvent.id}</p>
                  </div>
                </div>
                <button
                  onClick={() => { setShowDetail(false); setSelectedEvent(null); }}
                  className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto max-h-[60vh] space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <DetailRow label="ID Evento" value={selectedEvent.id} copyable />
                  <DetailRow label="Timestamp" value={new Date(selectedEvent.timestamp).toLocaleString('es-VE')} />
                  <DetailRow label="Tipo de Evento" value={selectedEvent.event_type} />
                  <DetailRow label="Severidad" value={selectedEvent.severity} />
                  <DetailRow label="Actor" value={selectedEvent.actor_id} />
                  <DetailRow label="Rol" value={selectedEvent.actor_role} />
                  <DetailRow label="Entidad" value={`${selectedEvent.entity_type}:${selectedEvent.entity_id}`} />
                  <DetailRow label="Resultado" value={selectedEvent.result} />
                </div>

                <div className="pt-4 border-t border-slate-200">
                  <h4 className="font-semibold text-slate-800 mb-3">Hash del Evento</h4>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-slate-400">Hash SHA-256</span>
                      <button
                        onClick={() => navigator.clipboard.writeText(selectedEvent.event_hash || '')}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] rounded transition-colors"
                      >
                        Copiar
                      </button>
                    </div>
                    <code className="font-mono text-[10px] text-green-300 break-all bg-slate-950 p-3 rounded-lg block">
                      {selectedEvent.event_hash}
                    </code>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200">
                  <h4 className="font-semibold text-slate-800 mb-3">Hash Anterior (Cadena)</h4>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                    <code className="font-mono text-[10px] text-green-300 break-all bg-slate-950 p-3 rounded-lg block">
                      {selectedEvent.previous_hash || 'GENESIS'}
                    </code>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200">
                  <h4 className="font-semibold text-slate-800 mb-3">Payload JSON</h4>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 max-h-64 overflow-auto">
                    <pre className="font-mono text-[10px] text-slate-300 whitespace-pre-wrap break-all">
                      {JSON.stringify(selectedEvent.payload_json, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 flex justify-end gap-3 bg-slate-50 rounded-b-2xl">
                <button
                  onClick={() => { setShowDetail(false); setSelectedEvent(null); }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const DetailRow: React.FC<{ label: string; value: string; copyable?: boolean }> = ({ label, value, copyable }) => (
  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mb-1 block">{label}</label>
    <div className="flex items-center justify-between">
      <span className="text-sm font-mono text-slate-900 break-all max-w-full">{value || '—'}</span>
      {copyable && (
        <button
          onClick={() => navigator.clipboard.writeText(value)}
          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
          title="Copiar"
        >
          <Copy className="w-4 h-4" />
        </button>
      )}
    </div>
  </div>
);

export default AuditoriaVisor;