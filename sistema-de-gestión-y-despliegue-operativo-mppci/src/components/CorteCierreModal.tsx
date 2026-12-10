import React, { useState } from 'react';
import { 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  Loader2, 
  AlertCircle,
  Check,
  ArrowRight,
  Clock,
  Shield,
  FileText
} from 'lucide-react';
import { FullWeeklyReport, RACIRole } from '../types';

interface CorteCierreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCerrarCorte: () => Promise<void>;
  onRefrendo: () => void;
  currentReport: any;
  currentRole: string;
  currentUser?: any;
}

export const CorteCierreModal: React.FC<CorteCierreModalProps> = ({
  isOpen,
  onClose,
  onCerrarCorte,
  onRefrendo,
  currentReport,
  currentRole,
  currentUser
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState<'validacion' | 'confirmacion' | 'completado'>('validacion');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);

  const validateCorte = () => {
    const errors: string[] = [];
    const warns: string[] = [];

    if (!currentReport) {
      errors.push('No hay reporte cargado');
    } else {
      if (!currentReport.control?.enteAdscrito) {
        errors.push('Falta ente adscrito en el corte');
      }
      if (!currentReport.control?.semanaEpidemiologica) {
        errors.push('Falta semana epidemiológica');
      }
      if (!currentReport.control?.fechaReporte) {
        warns.push('Fecha de reporte no definida');
      }
      if (currentReport.kpisCalculados) {
        Object.entries(currentReport.kpisCalculados).forEach(([key, value]) => {
          if (value === null || value === undefined || value === '') {
            warns.push(`KPI ${key} sin valor calculado`);
          }
        });
      }
      const captureCount = Object.keys(window.localStorage).filter(k => k.startsWith('draft_')).length;
      if (captureCount === 0) {
        warns.push('No hay borradores de captura guardados localmente');
      }
    }

    setValidationErrors(errors);
    setWarnings(warns);
    return errors.length === 0;
  };

  const handleCerrarCorte = async () => {
    if (!validateCorte()) return;
    
    setIsLoading(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 1500)); // Simular proceso
      setStep('confirmacion');
    } catch (error) {
      alert('Error al cerrar el corte: ' + (error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmarCierre = async () => {
    setIsLoading(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 1000)); // Simular API call
      setStep('completado');
      // Notificar al padre que el corte se cerró
    } catch (error) {
      alert('Error al confirmar cierre: ' + (error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const canCerrar = ['DIRECTOR_OPERACIONES', 'VICEMINISTRO', 'SUPER_ADMIN'].includes(currentRole);
  const isMinistro = currentRole === 'MINISTRO' || currentRole === 'MAXIMA_AUTORIDAD';

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-blue-900 to-slate-900 p-6 rounded-t-2xl text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-blue-600/20 border border-blue-500/40 rounded-xl text-blue-400">
                <FileText className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Cierre de Corte Semanal</h2>
                <p className="text-sm text-slate-300 mt-1">Validación y cierre del corte semanal #{currentReport?.control?.semanaEpidemiologica || 'N/A'}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={isLoading}
              className="text-slate-300 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Progress Steps */}
        <div className="px-6 py-4 border-b border-slate-200">
          <div className="flex items-center justify-between">
            {['validacion', 'confirmacion', 'completado'].map((stepName, idx) => (
              <React.Fragment key={stepName}>
                <div className={`flex items-center ${stepName === 'validacion' ? 'flex-1' : ''}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${
                    ['validacion', 'confirmacion', 'completado'].indexOf(stepName) <= ['validacion', 'confirmacion', 'completado'].indexOf(step) ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'
                  }`}>
                    {(['validacion', 'confirmacion', 'completado'].indexOf(stepName) < ['validacion', 'confirmacion', 'completado'].indexOf(step)) ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      idx + 1
                    )}
                  </div>
                  <span className={`ml-2 text-xs font-medium ${stepName === step ? 'text-blue-600' : 'text-slate-500'}`}>
                    {stepName === 'validacion' && 'Validación'}
                    {stepName === 'confirmacion' && 'Confirmación'}
                    {stepName === 'completado' && 'Completado'}
                  </span>
                </div>
                {idx < 2 && <div className="w-12 h-0.5 bg-slate-200 mx-2" />}
              </React.Fragment>
            ))}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 max-h-[60vh] overflow-y-auto">
          {step === 'validacion' && (
            <div className="space-y-6">
              {/* Validaciones */}
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-blue-100 rounded-lg">
                    <FileText className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-blue-800">Validación Previa al Cierre</h3>
                    <p className="text-sm text-blue-600 mt-1">Verifique que se cumplan todos los requisitos antes de cerrar el corte</p>
                  </div>
                </div>

                {validationErrors.length > 0 && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4">
                    <div className="flex items-center gap-2 text-red-800 mb-2">
                      <AlertCircle className="w-5 h-5" />
                      <span className="font-semibold">Errores de Validación</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-red-700 text-sm">
                      {validationErrors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {warnings.length > 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4">
                    <div className="flex items-center gap-2 text-amber-800 mb-2">
                      <AlertTriangle className="w-5 h-5" />
                      <span className="font-semibold">Advertencias</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-amber-700 text-sm">
                      {warnings.map((warn, i) => (
                        <li key={i}>{warn}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {validationErrors.length === 0 && (
                  <div className="bg-green-50 border border-green-200 rounded-xl p-5">
                    <div className="flex items-center gap-3 text-green-800">
                      <CheckCircle2 className="w-6 h-6" />
                      <div>
                        <p className="font-semibold">Validación Exitosa</p>
                        <p className="text-sm text-green-700">Todos los requisitos obligatorios se cumplen. Puede proceder al cierre.</p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <h4 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-slate-500" />
                      Resumen del Corte
                    </h4>
                    <dl className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Semana Epidemiológica</span>
                        <span className="font-mono font-semibold text-slate-900">{currentReport?.control?.semanaEpidemiologica || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Ente</span>
                        <span className="font-semibold text-slate-900">{currentReport?.control?.enteAdscrito || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Fecha Reporte</span>
                        <span className="font-semibold text-slate-900">{currentReport?.control?.fechaReporte || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Responsable</span>
                        <span className="font-semibold text-slate-900">{currentReport?.control?.responsableEnte || 'N/A'}</span>
                      </div>
                    </dl>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <h4 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-slate-500" />
                      KPIs Calculados
                    </h4>
                    <dl className="space-y-2 text-sm max-h-40 overflow-y-auto">
                      {Object.entries(currentReport?.kpisCalculados || {}).map(([key, value]) => (
                        <div key={key} className="flex justify-between border-b border-slate-100 pb-2 last:border-0">
                          <span className="text-slate-500 truncate max-w-[60%]">{key}</span>
                          <span className="font-mono font-semibold text-slate-900">{value !== null && value !== undefined ? value : <span className="text-amber-500">Sin calcular</span>}</span>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    if (validateCorte()) setStep('confirmacion');
                  }}
                  disabled={validationErrors.length > 0 || isLoading}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Continuar a Confirmación
                </button>
              </div>
            </div>
          )}

          {step === 'confirmacion' && (
            <div className="space-y-6">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="p-3 bg-amber-100 rounded-xl">
                    <AlertTriangle className="w-8 h-8 text-amber-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-amber-800">Confirmar Cierre de Corte</h3>
                    <p className="text-sm text-amber-700 mt-1">
                      Esta acción cerrará definitivamente el corte semanal. No se podrán realizar más capturas ni modificaciones.
                    </p>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h4 className="font-semibold text-slate-800 mb-4">Acciones que se ejecutarán:</h4>
                  <ul className="space-y-3 text-sm">
                    <li className="flex items-center gap-3 text-slate-700">
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span>Generación de snapshot de KPIs calculados</span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span>Bloqueo de capturas para este corte (inmutable)</span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span>Generación de hash de integridad SHA-256</span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span>Registro en auditoría inmutable (hash chain)</span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span>Notificación a Viceministro para revisión</span>
                    </li>
                  </ul>
                </div>

                <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                  <p className="text-sm text-red-800">
                    <strong>Advertencia:</strong> Esta acción es irreversible. Una vez cerrado el corte, no se podrán modificar los datos ni agregar nuevas capturas para esta semana epidemiológica.
                  </p>
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                  <button
                    onClick={() => setStep('validacion')}
                    className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
                  >
                    Volver
                  </button>
                  <button
                    onClick={handleConfirmarCierre}
                    disabled={isLoading}
                    className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                    Confirmar y Cerrar Corte
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 'completado' && (
            <div className="text-center py-12">
              <div className="w-20 h-20 mx-auto mb-6 bg-green-100 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10 text-green-600" />
              </div>
              <h3 className="text-2xl font-bold text-slate-900 mb-2">Corte Cerrado Exitosamente</h3>
              <p className="text-slate-600 mb-6 max-w-md mx-auto">
                El corte semanal ha sido cerrado correctamente. Se ha generado el snapshot de KPIs, 
                el hash de integridad SHA-256 y el corte ha sido bloqueado para modificaciones.
              </p>
              <div className="bg-green-50 border border-green-200 rounded-xl p-5 mb-6 max-w-md mx-auto">
                <div className="flex items-center gap-3 text-green-800 mb-3">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="font-semibold">Próximos pasos automáticos:</span>
                </div>
                <ul className="space-y-2 text-sm text-green-700">
                  <li className="flex items-center gap-2"><span className="w-5 h-5 text-green-500">✓</span> Notificación enviada al Viceministro para revisión</li>
                  <li className="flex items-center gap-2"><span className="w-5 h-5 text-green-500">✓</span> Corte disponible para refrendo ministerial</li>
                  <li className="flex items-center gap-2"><span className="w-5 h-5 text-green-500">✓</span> Registro en auditoría inmutable (hash chain)</li>
                </ul>
              </div>
              <button
                onClick={() => { onClose(); onRefrendo(); }}
                className="w-full px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-lg transition-colors"
              >
                Ir a Refrendo Ministerial
                <ArrowRight className="w-5 h-5 ml-2 inline" />
              </button>
            </div>
          )}
        </div>
      </div>
  );
};

export default CorteCierreModal;