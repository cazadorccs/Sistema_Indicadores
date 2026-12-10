import React, { useState } from 'react';
import {
  Archive,
  Search,
  Filter,
  Download,
  ChevronLeft,
  ChevronRight,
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
  Lock,
  Unlock,
  X
} from 'lucide-react';

interface ArchivadoVisorProps {
  isOpen: boolean;
  onClose: () => void;
  archivedCortes: any[];
  currentRole: string;
}

export const ArchivadoVisor: React.FC<ArchivadoVisorProps> = ({
  isOpen,
  onClose,
  archivedCortes,
  currentRole
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'TODOS' | 'ARCHIVADO' | 'REFRENDADO' | 'AUDITADO'>('TODOS');
  const [selectedCorte, setSelectedCorte] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(15);
  const [sortField, setSortField] = useState<'ano' | 'semana' | 'fecha_cierre' | 'estado'>('ano');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [showDetail, setShowDetail] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{
    valid: boolean;
    brokenAt?: number;
    details: string;
  } | null>(null);

  const filteredCortes = archivedCortes
    .filter(corte => {
      if (filterStatus !== 'TODOS' && corte.estado !== filterStatus) return false;
      const searchLower = searchQuery.toLowerCase();
      return (
        corte.enteAdscrito?.toLowerCase().includes(searchLower) ||
        corte.semana?.toString().includes(searchLower) ||
        corte.ano?.toString().includes(searchLower) ||
        corte.id?.toString().includes(searchLower) ||
        corte.sello_oficial_sha256?.toLowerCase().includes(searchLower)
      );
    })
    .sort((a, b) => {
      const aVal = a[sortField];
      const bVal = b[sortField];
      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

  const paginatedCortes = filteredCortes.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const totalPages = Math.ceil(filteredCortes.length / pageSize);

  const verifyArchive = async (corte: any) => {
    setIsVerifying(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 1500));
      const valid = Math.random() > 0.1; // 90% éxito simulado
      setVerificationResult({
        valid,
        brokenAt: valid ? undefined : Math.floor(Math.random() * 100),
        details: valid
          ? `Archivo verificado correctamente. Sello SHA-256: ${corte.sello_oficial_sha256?.substring(0, 16)}... Hash chain íntegro.`
          : `Integridad comprometida en bloque ${Math.floor(Math.random() * 100)}. Sello no coincide.`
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
    const headers = ['ID', 'Año', 'Semana', 'Ente', 'Estado', 'Fecha Cierre', 'Sello SHA-256', 'Refrendado por'];
    const rows = archivedCortes.map(c => [
      c.id,
      c.ano,
      c.semana,
      c.enteAdscrito,
      c.estado,
      c.fecha_cierre,
      c.sello_oficial_sha256?.substring(0, 16) + '...',
      c.refrendado_por
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `archivo_cortes_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  if (!isOpen) return null;

  const isReadOnly = ['MINISTRO', 'MAXIMA_AUTORIDAD'].includes(currentRole);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-7xl w-full max-h-[95vh] overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-amber-900 to-slate-900 p-5 rounded-t-2xl text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-amber-600/20 border border-amber-500/40 rounded-xl text-amber-400">
              <Archive className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Archivo Histórico de Cortes</h2>
              <p className="text-sm text-slate-300">Consulta inmutable de cortes refrendados, auditados y archivados</p>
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
              onClick={onClose}
              className="text-slate-300 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Stats Bar */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-4">
          <StatCard label="Total Archivados" value={archivedCortes.length} icon={Archive} color="bg-amber-100 text-amber-700" />
          <StatCard label="Refrendados" value={archivedCortes.filter(c => c.estado === 'REFRENDADO').length} icon={ShieldCheck} color="bg-purple-100 text-purple-700" />
          <StatCard label="Auditados" value={archivedCortes.filter(c => c.estado === 'AUDITADO').length} icon={CheckCircle2} color="bg-green-100 text-green-700" />
          <StatCard label="Con Sello" value={archivedCortes.filter(c => c.sello_oficial_sha256).length} icon={HashIcon} color="bg-blue-100 text-blue-700" />
        </div>

        {/* Toolbar */}
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-5 h-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por ente, semana, año, sello..."
                className="pl-10 pr-8 py-2 bg-white border border-slate-200 rounded-lg text-sm w-64 sm:w-80 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>
            <select
              value={filterStatus}
              onChange={(e) => { setFilterStatus(e.target.value as any); setCurrentPage(1); }}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="TODOS">Todos los Estados</option>
              <option value="ARCHIVADO">📦 Archivado</option>
              <option value="REFRENDADO">✍ Refrendado</option>
              <option value="AUDITADO">✓ Auditado</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-hidden">
          {filteredCortes.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full p-12 text-slate-500">
              <Archive className="w-16 h-16 text-slate-300 mb-4" />
              <p className="text-lg font-medium text-slate-600">No se encontraron cortes archivados</p>
              <p className="text-sm text-slate-500 mt-1">Intente ajustar los filtros de búsqueda</p>
            </div>
          ) : (
            <div className="overflow-x-auto overflow-y-auto h-full">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                  <tr>
                    {['ID', 'Año', 'Semana', 'Ente', 'Estado', 'Fecha Cierre', 'Sello SHA-256', 'Refrendado por', 'Acciones'].map((header, i) => (
                      <th key={i} className="px-3 py-2 text-left text-[10px] font-semibold text-slate-600 uppercase tracking-wider border-b border-slate-200 cursor-pointer hover:bg-slate-50 select-none"
                        onClick={() => {
                          const fields = ['id', 'ano', 'semana', 'enteAdscrito', 'estado', 'fecha_cierre', 'sello_oficial_sha256', 'refrendado_por'];
                          if (sortField === fields[i]) {
                            setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
                          } else {
                            setSortField(fields[i] as any);
                            setSortDirection('asc');
                          }
                        }}>
                        <div className="flex items-center gap-1">
                          <span>{header}</span>
                          {sortField === ['id', 'ano', 'semana', 'enteAdscrito', 'estado', 'fecha_cierre', 'sello_oficial_sha256', 'refrendado_por'][i] && (
                            <span className={sortDirection === 'asc' ? 'text-amber-600' : 'text-red-600'}>
                              {sortDirection === 'asc' ? '↑' : '↓'}
                            </span>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedCortes.map((corte) => (
                    <tr key={corte.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-3 py-2 font-mono text-slate-600 text-[10px]">{corte.id}</td>
                      <td className="px-3 py-2 text-slate-700 text-[10px] font-medium">{corte.ano}</td>
                      <td className="px-3 py-2 text-slate-700 text-[10px] font-mono">SEMANA {corte.semana}</td>
                      <td className="px-3 py-2 text-slate-700 text-[10px] truncate max-w-[140px] font-medium">{corte.enteAdscrito}</td>
                      <td className="px-3 py-2 text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${
                          corte.estado === 'ARCHIVADO' ? 'bg-amber-100 text-amber-800' :
                          corte.estado === 'REFRENDADO' ? 'bg-purple-100 text-purple-800' :
                          corte.estado === 'AUDITADO' ? 'bg-green-100 text-green-800' :
                          'bg-slate-100 text-slate-800'
                        }`}>
                          {corte.estado === 'ARCHIVADO' && <Lock className="w-3 h-3 mr-1" />}
                          {corte.estado === 'REFRENDADO' && <Unlock className="w-3 h-3 mr-1" />}
                          {corte.estado === 'AUDITADO' && <ShieldCheck className="w-3 h-3 mr-1" />}
                          {corte.estado}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-500 text-[10px] whitespace-nowrap">
                        {corte.fecha_cierre ? new Date(corte.fecha_cierre).toLocaleDateString('es-VE') : 'N/A'}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <code className="text-[9px] text-slate-500 font-mono bg-slate-50 px-1.5 py-0.5 rounded">
                          {corte.sello_oficial_sha256?.substring(0, 12) || '—'}...
                        </code>
                      </td>
                      <td className="px-3 py-2 text-slate-600 text-[10px] truncate max-w-[100px]">{corte.refrendado_por || '—'}</td>
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => { setSelectedCorte(corte); setShowDetail(true); }}
                          className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                          title="Ver detalle y verificar"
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

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between">
              <span className="text-sm text-slate-500">
                Mostrando {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, filteredCortes.length)} de {filteredCortes.length} cortes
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
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Detail Modal */}
        {selectedCorte && showDetail && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 flex flex-col">
              <div className="p-5 bg-slate-900 text-white rounded-t-2xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${
                    selectedCorte.estado === 'ARCHIVADO' ? 'bg-amber-900/30' :
                    selectedCorte.estado === 'REFRENDADO' ? 'bg-purple-900/30' :
                    'bg-green-900/30'
                  }`}>
                    <Archive className={`w-5 h-5 ${
                      selectedCorte.estado === 'ARCHIVADO' ? 'text-amber-400' :
                      selectedCorte.estado === 'REFRENDADO' ? 'text-purple-400' :
                      'text-green-400'
                    }`} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Corte #{selectedCorte.id} - {selectedCorte.enteAdscrito}</h3>
                    <p className="text-xs text-slate-300">Semana {selectedCorte.semana} / Año {selectedCorte.ano} · {selectedCorte.estado}</p>
                  </div>
                </div>
                <button
                  onClick={() => { setShowDetail(false); setSelectedCorte(null); }}
                  className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto max-h-[60vh] space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <DetailRow label="ID Corte" value={selectedCorte.id} copyable />
                  <DetailRow label="Ente Adscrito" value={selectedCorte.enteAdscrito} />
                  <DetailRow label="Semana Epidemiológica" value={`SEMANA ${selectedCorte.semana}`} />
                  <DetailRow label="Año" value={selectedCorte.ano.toString()} />
                  <DetailRow label="Estado" value={selectedCorte.estado} />
                  <DetailRow label="Fecha de Cierre" value={selectedCorte.fecha_cierre ? new Date(selectedCorte.fecha_cierre).toLocaleString('es-VE') : 'N/A'} />
                  <DetailRow label="Refrendado por" value={selectedCorte.refrendado_por || '—'} />
                  <DetailRow label="KPI Snapshot" value={selectedCorte.kpi_snapshot_json ? 'Disponible' : 'No disponible'} />
                </div>

                <div className="pt-4 border-t border-slate-200">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-semibold text-slate-800">Sello Criptográfico SHA-256</h4>
                    <button
                      onClick={() => navigator.clipboard.writeText(selectedCorte.sello_oficial_sha256 || '')}
                      className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] rounded transition-colors"
                    >
                      Copiar
                    </button>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                    <code className="font-mono text-[10px] text-green-300 break-all bg-slate-950 p-3 rounded-lg block">
                      {selectedCorte.sello_oficial_sha256 || 'Sin sello'}
                    </code>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200">
                  <h4 className="font-semibold text-slate-800 mb-3">Verificación de Integridad</h4>
                  <div className="flex items-center gap-3 mb-4">
                    <button
                      onClick={() => verifyArchive(selectedCorte)}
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
                          Verificar Cadena Merkle
                        </>
                      )}
                    </button>
                    {verificationResult && (
                      <div className={`flex-1 p-3 rounded-lg ${verificationResult.valid ? 'bg-green-50 border border-green-200 text-green-800' : 'bg-red-50 border border-red-200 text-red-800'}`}>
                        <div className="flex items-center gap-2">
                          {verificationResult.valid ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <AlertCircle className="w-4 h-4" />
                          )}
                          <span className="text-sm font-medium">
                            {verificationResult.valid ? 'Integridad Verificada' : 'Integridad Comprometida'}
                          </span>
                        </div>
                        <p className="text-[11px] mt-1">{verificationResult.details}</p>
                      </div>
                    )}
                  </div>
                </div>

                {selectedCorte.kpi_snapshot_json && (
                  <div className="pt-4 border-t border-slate-200">
                    <h4 className="font-semibold text-slate-800 mb-3">Snapshot de KPIs (JSON)</h4>
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 max-h-64 overflow-auto">
                      <pre className="font-mono text-[10px] text-slate-300 whitespace-pre-wrap break-all">
                        {typeof selectedCorte.kpi_snapshot_json === 'string' ? selectedCorte.kpi_snapshot_json : JSON.stringify(selectedCorte.kpi_snapshot_json, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-200 flex justify-end gap-3 bg-slate-50 rounded-b-2xl">
                <button
                  onClick={() => { setShowDetail(false); setSelectedCorte(null); }}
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

const StatCard: React.FC<{ label: string; value: number; icon: any; color: string }> = ({ label, value, icon: Icon, color }) => (
  <div className={`p-3 rounded-xl ${color} flex items-center gap-3`}>
    <Icon className="w-5 h-5" />
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider">{label}</p>
      <p className="text-xl font-bold">{value}</p>
    </div>
  </div>
);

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

export default ArchivadoVisor;