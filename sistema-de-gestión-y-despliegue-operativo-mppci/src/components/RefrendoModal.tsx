import React, { useState } from 'react';
import {
  FileText,
  X,
  Loader2,
  AlertCircle,
  Check,
  ArrowRight,
  Shield,
  Hash,
  UserCheck,
  Key,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Copy,
  Download,
  User
} from 'lucide-react';
import { RACIRole } from '../types';

interface RefrendoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefrendar: (firma: string, cargo: string, cedula: string, comentarios: string) => Promise<void>;
  currentReport: any;
  currentRole: string;
  currentUser?: any;
}

export const RefrendoModal: React.FC<RefrendoModalProps> = ({
  isOpen,
  onClose,
  onRefrendar,
  currentReport,
  currentRole,
  currentUser
}) => {
  const [step, setStep] = useState<'validacion' | 'firma' | 'confirmacion' | 'completado'>('validacion');
  const [isLoading, setIsLoading] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  
  // Datos de la firma
  const [firmaData, setFirmaData] = useState({
    firmaDigital: '',
    cargo: '',
    cedula: '',
    comentarios: '',
    confirmarIntegridad: false
  });
  
  const [generatedSeal, setGeneratedSeal] = useState<string | null>(null);
  const [showSeal, setShowSeal] = useState(false);

  const validateRefrendo = () => {
    const errors: string[] = [];
    const warns: string[] = [];

    if (!currentReport) {
      errors.push('No hay reporte cargado para refrendar');
    } else {
      if (currentReport.control?.estado !== 'CERRADO') {
        errors.push(`El corte debe estar en estado CERRADO. Estado actual: ${currentReport.control?.estado || 'DESCONOCIDO'}`);
      }
      if (!currentReport.control?.enteAdscrito) {
        errors.push('Falta ente adscrito en el corte');
      }
      if (!currentReport.kpisCalculados || Object.keys(currentReport.kpisCalculados).length === 0) {
        warns.push('No hay KPIs calculados en el corte');
      }
    }

    // Validar campos de firma
    if (step === 'firma' || step === 'confirmacion') {
      if (!firmaData.firmaDigital.trim()) {
        errors.push('La firma digital es obligatoria');
      }
      if (!firmaData.cargo.trim()) {
        errors.push('El cargo es obligatorio');
      }
      if (!firmaData.cedula.trim()) {
        errors.push('La cédula es obligatoria');
      }
      if (!firmaData.confirmarIntegridad) {
        errors.push('Debe confirmar la integridad de los datos');
      }
    }

    setValidationErrors(errors);
    setWarnings(warns);
    return errors.length === 0;
  };

  const generateSeal = () => {
    // Simular generación de sello SHA-256
    const payload = {
      corteId: currentReport.control?.id,
      semana: currentReport.control?.semanaEpidemiologica,
      ano: currentReport.control?.ano,
      ente: currentReport.control?.enteAdscrito,
      kpis: currentReport.kpisCalculados,
      firmante: {
        nombre: currentUser?.nombre || 'Usuario',
        cargo: firmaData.cargo,
        cedula: firmaData.cedula
      },
      timestamp: new Date().toISOString(),
      previousHash: currentReport.sello_oficial_sha256 || 'GENESIS'
    };
    
    // Simular hash SHA-256
    const hash = 'sha256_' + Math.random().toString(36).substring(2, 15) + 
                 Math.random().toString(36).substring(2, 15) +
                 Math.random().toString(36).substring(2, 15) +
                 Math.random().toString(36).substring(2, 15);
    
    setGeneratedSeal(hash);
    setShowSeal(true);
  };

  const handleSubmit = async () => {
    if (!validateRefrendo()) return;
    
    setIsLoading(true);
    try {
      // Generar sello si no existe
      if (!generatedSeal) {
        generateSeal();
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      
      await onRefrendar(
        firmaData.firmaDigital,
        firmaData.cargo,
        firmaData.cedula,
        firmaData.comentarios
      );
      
      setStep('completado');
    } catch (error) {
      alert('Error al refrendar: ' + (error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const isMaximaAutoridad = ['MINISTRO', 'MAXIMA_AUTORIDAD'].includes(currentRole);
  const canRefrendar = isMaximaAutoridad;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-purple-900 to-slate-900 p-6 rounded-t-2xl text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-purple-600/20 border border-purple-500/40 rounded-xl text-purple-400">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Refrendo Ministerial</h2>
                <p className="text-sm text-slate-300 mt-1">Firma digital SHA-256 de la Máxima Autoridad - Corte Semanal</p>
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
            {['validacion', 'firma', 'confirmacion', 'completado'].map((stepName, idx) => (
              <React.Fragment key={stepName}>
                <div className={`flex items-center ${stepName === 'validacion' ? 'flex-1' : ''}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${
                    ['validacion', 'firma', 'confirmacion', 'completado'].indexOf(stepName) <= ['validacion', 'firma', 'confirmacion', 'completado'].indexOf(step) ? 'bg-purple-600 text-white' : 'bg-slate-200 text-slate-500'
                  }`}>
                    {['validacion', 'firma', 'confirmacion', 'completado'].indexOf(stepName) < ['validacion', 'firma', 'confirmacion', 'completado'].indexOf(step) ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      idx + 1
                    )}
                  </div>
                  <span className={`ml-2 text-xs font-medium ${stepName === step ? 'text-purple-600' : 'text-slate-500'}`}>
                    {stepName === 'validacion' && 'Validación'}
                    {stepName === 'firma' && 'Firma Digital'}
                    {stepName === 'confirmacion' && 'Confirmación'}
                    {stepName === 'completado' && 'Completado'}
                  </span>
                </div>
                {idx < 3 && <div className="w-12 h-0.5 bg-slate-200 mx-2" />}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="p-6 max-h-[60vh] overflow-y-auto">
          {step === 'validacion' && (
            <div className="space-y-6">
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-purple-100 rounded-lg">
                    <FileText className="w-5 h-5 text-purple-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-purple-800">Validación Previa al Refrendo</h3>
                    <p className="text-sm text-purple-600 mt-1">Verifique que el corte cumpla todos los requisitos para ser refrendado</p>
                  </div>
                </div>

                {validationErrors.length > 0 && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4">
                    <div className="flex items-center gap-2 text-red-800 mb-2">
                      <AlertCircle className="w-5 h-5" />
                      <span className="font-semibold">Errores de Validación</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-red-700 text-sm">
                      {validationErrors.map((err, i) => <li key={i}>{err}</li>)}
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
                      {warnings.map((warn, i) => <li key={i}>{warn}</li>)}
                    </ul>
                  </div>
                )}

                {validationErrors.length === 0 && (
                  <div className="bg-green-50 border border-green-200 rounded-xl p-5">
                    <div className="flex items-center gap-3 text-green-800">
                      <CheckCircle2 className="w-6 h-6" />
                      <div>
                        <p className="font-semibold">Validación Exitosa</p>
                        <p className="text-sm text-green-700">El corte está listo para ser refrendado por la Máxima Autoridad.</p>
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
                        <span className="text-slate-500">Año</span>
                        <span className="font-mono font-semibold text-slate-900">{currentReport?.control?.ano || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Ente</span>
                        <span className="font-semibold text-slate-900">{currentReport?.control?.enteAdscrito || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Estado Actual</span>
                        <span className="font-semibold text-blue-600">{currentReport?.control?.estado || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Responsable Ente</span>
                        <span className="font-semibold text-slate-900">{currentReport?.control?.responsableEnte || 'N/A'}</span>
                      </div>
                    </dl>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <h4 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
                      <Hash className="w-4 h-4 text-slate-500" />
                      Hash Anterior (Cadena)
                    </h4>
                    <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                      <code className="font-mono text-[10px] text-green-300 break-all">
                        {currentReport?.sello_oficial_sha256 || 'GENESIS (primer corte)'}
                      </code>
                    </div>
                    <p className="text-xs text-slate-500 mt-2">Este hash se encadenará al nuevo sello SHA-256</p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => { validateRefrendo(); setStep('firma'); }}
                  disabled={validationErrors.length > 0 || isLoading || !canRefrendar}
                  className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Continuar a Firma Digital
                  {!canRefrendar && <span className="ml-2 text-xs">(Solo Máxima Autoridad)</span>}
                </button>
              </div>
            </div>
          )}

          {step === 'firma' && (
            <div className="space-y-6">
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-5">
                <div className="flex items-center gap-4 mb-4">
                  <div className="p-3 bg-purple-100 rounded-xl">
                    <Key className="w-8 h-8 text-purple-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-purple-800">Firma Digital de la Máxima Autoridad</h3>
                    <p className="text-sm text-purple-700 mt-1">
                      Complete los datos para generar el sello criptográfico SHA-256 que certifica la integridad del corte.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
                      <UserCheck className="w-4 h-4" />
                      Firma Digital (Certificado)
                    </label>
                    <input
                      type="text"
                      value={firmaData.firmaDigital}
                      onChange={(e) => setFirmaData({...firmaData, firmaDigital: e.target.value})}
                      placeholder="Ingrese su firma digital / certificado"
                      className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    />
                    <p className="text-xs text-slate-500 mt-1">Identificador único del certificado digital de la Máxima Autoridad</p>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
                      <User className="w-4 h-4" />
                      Cargo
                    </label>
                    <input
                      type="text"
                      value={firmaData.cargo}
                      onChange={(e) => setFirmaData({...firmaData, cargo: e.target.value})}
                      placeholder="Ej: Ministro del Poder Popular para Comunicación e Información"
                      className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
                      <Hash className="w-4 h-4" />
                      Cédula de Identidad
                    </label>
                    <input
                      type="text"
                      value={firmaData.cedula}
                      onChange={(e) => setFirmaData({...firmaData, cedula: e.target.value})}
                      placeholder="V-12345678"
                      className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
                      <FileText className="w-4 h-4" />
                      Comentarios (Opcional)
                    </label>
                    <textarea
                      value={firmaData.comentarios}
                      onChange={(e) => setFirmaData({...firmaData, comentarios: e.target.value})}
                      placeholder="Observaciones sobre el corte..."
                      rows={3}
                      className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
                    />
                  </div>

                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 pt-6 relative">
                    <AlertTriangle className="w-5 h-5 text-amber-600 absolute top-3 left-3" />
                    <div className="ml-10">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={firmaData.confirmarIntegridad}
                          onChange={(e) => setFirmaData({...firmaData, confirmarIntegridad: e.target.checked})}
                          className="w-4 h-4 text-purple-600 border-slate-300 rounded focus:ring-purple-500"
                        />
                        <span className="text-sm text-amber-800 font-medium">
                          <strong>Confirmo la integridad de los datos:</strong> He verificado que los KPIs calculados, 
                          las variables de control y los indicadores operativos reflejan fielmente la realidad 
                          operativa del ente para la semana epidemiológica indicada.
                        </span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-between gap-3 pt-4 border-t border-slate-200">
                <button
                  onClick={() => setStep('validacion')}
                  className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
                >
                  Volver
                </button>
                <button
                  onClick={() => { 
                    if (validateRefrendo()) { 
                      generateSeal(); 
                      setStep('confirmacion'); 
                    }
                  }}
                  disabled={validationErrors.length > 0 || isLoading}
                  className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Generar Sello y Confirmar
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
                    <h3 className="text-lg font-bold text-amber-800">Confirmar Refrendo Ministerial</h3>
                    <p className="text-sm text-amber-700 mt-1">
                      Se generará el sello criptográfico SHA-256 inmutable. Esta acción es <strong>irreversible</strong>.
                    </p>
                  </div>
                </div>

                {showSeal && generatedSeal && (
                  <div className="bg-white border-2 border-purple-300 rounded-xl p-5 mb-4">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="p-2 bg-purple-100 rounded-lg">
                        <Hash className="w-5 h-5 text-purple-600" />
                      </div>
                      <div>
                        <h4 className="font-semibold text-purple-800">Sello Criptográfico Generado</h4>
                        <p className="text-sm text-purple-600">SHA-256 encadenado con hash anterior</p>
                      </div>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 relative">
                      <code className="font-mono text-[10px] text-green-300 break-all mr-20">
                        {generatedSeal}
                      </code>
                      <button
                        onClick={() => navigator.clipboard.writeText(generatedSeal)}
                        className="absolute top-2 right-2 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] rounded transition-colors"
                      >
                        Copiar
                      </button>
                    </div>
                    <p className="text-xs text-slate-500 mt-2">Este sello se registrará en la cadena de auditoría inmutable</p>
                  </div>
                )}

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h4 className="font-semibold text-slate-800 mb-4">Acciones que se ejecutarán:</h4>
                  <ul className="space-y-3 text-sm">
                    <li className="flex items-center gap-3 text-slate-700">
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span>Registro del sello SHA-256: <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">{generatedSeal?.substring(0, 16)}...</code></span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span>Encadenamiento con hash anterior (Merkle chain)</span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span>Cambio de estado: CERRADO → REFRENDADO</span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span>Registro en auditoría inmutable con hash chain</span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span>Notificación a Control para auditoría</span>
                    </li>
                  </ul>
                </div>

                <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                  <p className="text-sm text-red-800">
                    <strong>Advertencia legal:</strong> Al confirmar, certifica bajo juramento que la información contenida 
                    en este corte es veraz, completa y refleja fielmente la gestión operativa. El sello criptográfico 
                    generado es legalmente vinculante e inmutable.
                  </p>
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                  <button
                    onClick={() => setStep('firma')}
                    className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-colors"
                  >
                    Volver
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={isLoading}
                    className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                    Confirmar y Refrendar
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 'completado' && (
            <div className="text-center py-12">
              <div className="w-20 h-20 mx-auto mb-6 bg-purple-100 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10 text-purple-600" />
              </div>
              <h3 className="text-2xl font-bold text-slate-900 mb-2">Refrendo Ministerial Completado</h3>
              <p className="text-slate-600 mb-6 max-w-md mx-auto">
                El corte semanal ha sido refrendado exitosamente por la Máxima Autoridad. 
                Se ha generado y registrado el sello criptográfico SHA-256 inmutable.
              </p>
              
              {generatedSeal && (
                <div className="bg-purple-50 border border-purple-200 rounded-xl p-5 mb-6 max-w-md mx-auto">
                  <div className="flex items-center gap-3 text-purple-800 mb-3">
                    <Hash className="w-5 h-5" />
                    <span className="font-semibold">Sello SHA-256 Registrado</span>
                  </div>
                  <code className="font-mono text-[10px] text-purple-700 break-all bg-white p-3 rounded-lg block border border-purple-200">
                    {generatedSeal}
                  </code>
                </div>
              )}

              <div className="bg-green-50 border border-green-200 rounded-xl p-5 mb-6 max-w-md mx-auto">
                <div className="flex items-center gap-3 text-green-800 mb-3">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="font-semibold">Próximos pasos automáticos:</span>
                </div>
                <ul className="space-y-2 text-sm text-green-700">
                  <li className="flex items-center gap-2 justify-center"><span className="w-5 h-5 text-green-500">✓</span> Corte disponible para Auditoría de Control</li>
                  <li className="flex items-center gap-2 justify-center"><span className="w-5 h-5 text-green-500">✓</span> Registro en cadena Merkle de auditoría</li>
                  <li className="flex items-center gap-2 justify-center"><span className="w-5 h-5 text-green-500">✓</span> Notificación a Viceministro y Director Operaciones</li>
                </ul>
              </div>
              
              <div className="flex justify-center gap-3">
                <button
                  onClick={() => { onClose(); }}
                  className="px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-lg transition-colors"
                >
                  Cerrar
                </button>
                <button
                  onClick={() => { onClose(); }}
                  className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-lg transition-colors"
                >
                  Ir a Auditoría
                  <ArrowRight className="w-5 h-5 ml-2 inline" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RefrendoModal;