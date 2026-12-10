import React, { useEffect, useMemo, useState } from 'react';
import { 
  Tv, 
  Radio, 
  Globe, 
  Newspaper, 
  Share2, 
  Award, 
  Building2, 
  CheckCircle2, 
  Layers,
  Sparkles,
  Info
} from 'lucide-react';
import { Eje1InstrumentoData, UserAccount, EnteInfo, ControlVariables } from '../../types';
import { ENTES_MIPCCI } from '../../data/mockData';
import { getIndicatorsForEnte } from '../../utils/enteIndicatorsMapping';
import { buildEje1CodeFilter, normalizeEje1Code } from '../../utils/eje1ChecklistFilter';
import {
  Eje1SubTabId,
  countEje1IndicatorsBySubTab,
  firstEnabledEje1SubTab
} from '../../utils/eje1SubsectionCounts';
import { ImpresosSection } from './ImpresosSection';
import { RadiosSection } from './RadiosSection';
import { AudiovisualesSection } from './AudiovisualesSection';
import { DigitalesSection } from './DigitalesSection';
import { RedesSocialesSection } from './RedesSocialesSection';
import { CompositeIndicatorsAnnex } from './CompositeIndicatorsAnnex';

interface Eje1MediosInstrumentoCaptureProps {
  eje1Data: Eje1InstrumentoData;
  setEje1Data: React.Dispatch<React.SetStateAction<Eje1InstrumentoData>>;
  control: ControlVariables;
  currentUser?: UserAccount | null;
  userEnte?: EnteInfo | null;
}

export type Eje1SubTab = Eje1SubTabId;

export const Eje1MediosInstrumentoCapture: React.FC<Eje1MediosInstrumentoCaptureProps> = ({
  eje1Data,
  setEje1Data,
  control,
  currentUser,
  userEnte
}) => {
  // Determine user category default sub-tab
  const getDefaultSubTab = (): Eje1SubTab => {
    if (!userEnte) return '1C_AUDIOVISUALES';
    const tipo = userEnte.tipo;
    if (tipo === 'RADIO') return '1B_RADIOS';
    if (tipo === 'IMPRESO') return '1A_IMPRESOS';
    if (tipo === 'TELEVISION') return '1C_AUDIOVISUALES';
    if (tipo === 'DIGITAL') return '1D_DIGITALES';
    return '1C_AUDIOVISUALES';
  };

  const resolvedEnte = userEnte || ENTES_MIPCCI.find(
    ente =>
      ente.id === control.enteAdscrito ||
      ente.siglas === control.enteAdscrito ||
      ente.nombre === control.enteAdscrito
  ) || null;

  // Versión del checklist: permite refrescar la captura cuando el usuario
  // activa o desactiva indicadores del ente.
  const [checklistVersion, setChecklistVersion] = useState(0);

  useEffect(() => {
    const handleChecklistUpdated = () => setChecklistVersion(prev => prev + 1);
    window.addEventListener('sgdo-checklist-updated', handleChecklistUpdated);
    return () => window.removeEventListener('sgdo-checklist-updated', handleChecklistUpdated);
  }, []);

  const checklistIndicators = useMemo(
    () => (resolvedEnte?.id ? getIndicatorsForEnte(resolvedEnte.id) : []),
    // checklistVersion se incrementa al modificar el checklist del ente
    // (evento global 'sgdo-checklist-updated') para recalcular la vista.
    [resolvedEnte?.id, checklistVersion]
  );

  // Solo los indicadores activados en el checklist del ente deben capturarse.
  // `null` cuando no hay checklist: se conserva el instrumento completo.
  const allowedCodes = useMemo(
    () => buildEje1CodeFilter(checklistIndicators),
    [checklistIndicators]
  );

  // Códigos que este instrumento puede capturar realmente (filas de formulario).
  const instrumentCodes = useMemo<ReadonlySet<string>>(() => {
    const codes = new Set<string>();
    const add = (rows: Array<{ codigo?: string }>) => {
      rows.forEach(row => {
        const code = normalizeEje1Code(row.codigo);
        if (code) codes.add(code);
      });
    };

    add(eje1Data.impresos.produccion);
    add(eje1Data.impresos.editorial);
    add(eje1Data.impresos.distribucion);
    add(eje1Data.radios.alcance);
    add(eje1Data.radios.produccion);
    add(eje1Data.radios.infraestructura);
    add(eje1Data.audiovisuales.alcance);
    add(eje1Data.audiovisuales.produccion);
    add(eje1Data.audiovisuales.logistica);
    add(eje1Data.digitales.portales);
    add(eje1Data.digitales.suscripciones);
    add(eje1Data.digitales.tramitesServicios);
    add(eje1Data.redesSociales.produccionTactica);
    add(eje1Data.redesSociales.creadoresAliados);
    add(eje1Data.redesSociales.kpisCanales);

    return codes;
  }, [eje1Data]);

  // Indicadores activos del checklist que sí tienen formulario en este Eje 1.
  const capturableIndicators = useMemo(
    () =>
      checklistIndicators.filter(indicator =>
        instrumentCodes.has(normalizeEje1Code(indicator.codigo))
      ),
    [checklistIndicators, instrumentCodes]
  );

  // Indicadores del checklist que aún no tienen formulario en el instrumento.
  const missingFormIndicators = useMemo(
    () =>
      checklistIndicators
        .map(indicator => normalizeEje1Code(indicator.codigo))
        .filter(code => code && !instrumentCodes.has(code)),
    [checklistIndicators, instrumentCodes]
  );

  const hasChecklist = checklistIndicators.length > 0;

  const counts = useMemo<Record<Eje1SubTabId, number>>(
    () => countEje1IndicatorsBySubTab(capturableIndicators),
    [capturableIndicators]
  );

  const [activeSubTab, setActiveSubTab] = useState<Eje1SubTab>(() => {
    const preferred = getDefaultSubTab();
    if (!hasChecklist || (counts[preferred] ?? 0) > 0) return preferred;
    return firstEnabledEje1SubTab(counts) || preferred;
  });

  useEffect(() => {
    if (hasChecklist && (counts[activeSubTab] ?? 0) === 0) {
      const fallback = firstEnabledEje1SubTab(counts);
      if (fallback) setActiveSubTab(fallback);
    }
  }, [hasChecklist, counts, activeSubTab]);

  // --- Handlers for Impresos ---
  const handleUpdateImpresosProduccion = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.impresos.produccion];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, impresos: { ...prev.impresos, produccion: updated } };
    });
  };

  const handleUpdateImpresosEditorial = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.impresos.editorial];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, impresos: { ...prev.impresos, editorial: updated } };
    });
  };

  const handleUpdateImpresosDistribucion = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.impresos.distribucion];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, impresos: { ...prev.impresos, distribucion: updated } };
    });
  };

  // --- Handlers for Radios ---
  const handleUpdateRadiosAlcance = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.radios.alcance];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, radios: { ...prev.radios, alcance: updated } };
    });
  };

  const handleUpdateRadiosProduccion = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.radios.produccion];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, radios: { ...prev.radios, produccion: updated } };
    });
  };

  const handleUpdateRadiosDesgloseTematico = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.radios.desgloseTematico];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, radios: { ...prev.radios, desgloseTematico: updated } };
    });
  };

  const handleUpdateRadiosInfraestructura = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.radios.infraestructura];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, radios: { ...prev.radios, infraestructura: updated } };
    });
  };

  // --- Handlers for Audiovisuales ---
  const handleUpdateAudiovisualesAlcance = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.audiovisuales.alcance];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, audiovisuales: { ...prev.audiovisuales, alcance: updated } };
    });
  };

  const handleUpdateAudiovisualesProduccion = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.audiovisuales.produccion];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, audiovisuales: { ...prev.audiovisuales, produccion: updated } };
    });
  };

  const handleUpdateAudiovisualesDesgloseProduccion = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.audiovisuales.desgloseProduccion];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, audiovisuales: { ...prev.audiovisuales, desgloseProduccion: updated } };
    });
  };

  const handleUpdateAudiovisualesLogistica = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.audiovisuales.logistica];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, audiovisuales: { ...prev.audiovisuales, logistica: updated } };
    });
  };

  // --- Handlers for Digitales ---
  const handleUpdateDigitalesPortales = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.digitales.portales];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, digitales: { ...prev.digitales, portales: updated } };
    });
  };

  const handleUpdateDigitalesContenidoTematico = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.digitales.contenidoTematico];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, digitales: { ...prev.digitales, contenidoTematico: updated } };
    });
  };

  const handleUpdateDigitalesSuscripciones = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.digitales.suscripciones];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, digitales: { ...prev.digitales, suscripciones: updated } };
    });
  };

  const handleUpdateDigitalesTramitesServicios = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.digitales.tramitesServicios];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, digitales: { ...prev.digitales, tramitesServicios: updated } };
    });
  };

  // --- Handlers for Redes Sociales ---
  const handleUpdateRedesKpisCanales = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.redesSociales.kpisCanales];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, redesSociales: { ...prev.redesSociales, kpisCanales: updated } };
    });
  };

  const handleUpdateRedesAlcanceAudiencia = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.redesSociales.alcanceAudiencia];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, redesSociales: { ...prev.redesSociales, alcanceAudiencia: updated } };
    });
  };

  const handleUpdateRedesProduccionTactica = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.redesSociales.produccionTactica];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, redesSociales: { ...prev.redesSociales, produccionTactica: updated } };
    });
  };

  const handleUpdateRedesEntrevistas = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.redesSociales.entrevistas];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, redesSociales: { ...prev.redesSociales, entrevistas: updated } };
    });
  };

  const handleUpdateRedesCreadoresAliados = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.redesSociales.creadoresAliados];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, redesSociales: { ...prev.redesSociales, creadoresAliados: updated } };
    });
  };

  const handleUpdateRedesCanalesActivos = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.redesSociales.canalesActivos];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, redesSociales: { ...prev.redesSociales, canalesActivos: updated } };
    });
  };

  const handleUpdateRedesEngagementPorContenido = (index: number, field: string, value: any) => {
    setEje1Data(prev => {
      const updated = [...prev.redesSociales.engagementPorContenido];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, redesSociales: { ...prev.redesSociales, engagementPorContenido: updated } };
    });
  };

  const subTabs = [
    { id: '1A_IMPRESOS' as const, label: '1.A Medios Impresos', icon: Newspaper },
    { id: '1B_RADIOS' as const, label: '1.B Radios AM/FM', icon: Radio },
    { id: '1C_AUDIOVISUALES' as const, label: '1.C Audiovisuales / TV', icon: Tv },
    { id: '1D_DIGITALES' as const, label: '1.D Medios Digitales', icon: Globe },
    { id: '1E_REDES' as const, label: '1.E Redes Sociales', icon: Share2 },
    { id: '1F_COMPUESTOS' as const, label: 'Anexo: Compuestos (IDMG)', icon: Award },
  ];

  const fallbackCounts: Record<Eje1SubTab, number> = {
    '1A_IMPRESOS': 17,
    '1B_RADIOS': 18,
    '1C_AUDIOVISUALES': 19,
    '1D_DIGITALES': 18,
    '1E_REDES': 16,
    '1F_COMPUESTOS': 0
  };

  const effectiveCounts = hasChecklist ? counts : fallbackCounts;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Module Header Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-600">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                  EJE 1 • INSTRUMENTO OFICIAL
                </span>
                <span className="text-xs text-slate-500">
                  {hasChecklist
                    ? `${capturableIndicators.length} de ${checklistIndicators.length} Indicadores del Checklist`
                    : '65+ Indicadores Estandarizados'}
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 font-['Space_Grotesk']">
                Medios de Comunicación Social del Estado
              </h2>
            </div>
          </div>

          {/* Ente Indicator Badge */}
          <div className="flex items-center space-x-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-xs">
            <Building2 className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-slate-600">Ente Creador:</span>
            <span className="font-bold text-slate-900 font-mono">{control.enteAdscrito}</span>
            <span className="text-slate-400">|</span>
            <span className="text-slate-600">Semana:</span>
            <span className="font-bold text-blue-700 font-mono">N° {control.semanaEpidemiologica}</span>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex space-x-1.5 overflow-x-auto bg-slate-100 p-1.5 rounded-xl border border-slate-200">
          {subTabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            const count = effectiveCounts[tab.id];
            const isEnabled = !hasChecklist || count > 0;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (isEnabled) setActiveSubTab(tab.id);
                }}
                disabled={!isEnabled}
                aria-disabled={!isEnabled}
                title={
                  !isEnabled
                    ? 'Sin indicadores activos en el checklist de su ente'
                    : `${count} indicador(es) activo(s) en el checklist`
                }
                className={`flex items-center space-x-2 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  !isEnabled
                    ? 'opacity-40 cursor-not-allowed text-slate-500'
                    : isActive
                      ? 'bg-white text-emerald-700 shadow-sm border border-slate-200 font-bold cursor-pointer'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 cursor-pointer'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                <span
                  className={`ml-2 min-w-[1.4rem] text-center text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    !isEnabled
                      ? 'bg-slate-200 text-slate-400'
                      : isActive
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {tab.id === '1F_COMPUESTOS' && !hasChecklist ? '—' : count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Indicadores del checklist sin formulario en este instrumento */}
        {hasChecklist && missingFormIndicators.length > 0 && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>{missingFormIndicators.length} indicador(es) del checklist sin formulario en este Eje 1:</strong>{' '}
              <span className="font-mono">{missingFormIndicators.join(', ')}</span>.
              <span className="block text-amber-700 mt-0.5">
                No se muestran en la captura porque aún no tienen planilla asociada en el instrumento.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Sub-Section 1.A */}
      {activeSubTab === '1A_IMPRESOS' && (
        <ImpresosSection
          produccion={eje1Data.impresos.produccion}
          editorial={eje1Data.impresos.editorial}
          distribucion={eje1Data.impresos.distribucion}
          onChangeProduccion={handleUpdateImpresosProduccion}
          onChangeEditorial={handleUpdateImpresosEditorial}
          onChangeDistribucion={handleUpdateImpresosDistribucion}
          allowedCodes={allowedCodes}
        />
      )}

      {/* Sub-Section 1.B */}
      {activeSubTab === '1B_RADIOS' && (
        <RadiosSection
          alcance={eje1Data.radios.alcance}
          produccion={eje1Data.radios.produccion}
          desgloseTematico={eje1Data.radios.desgloseTematico}
          infraestructura={eje1Data.radios.infraestructura}
          onChangeAlcance={handleUpdateRadiosAlcance}
          onChangeProduccion={handleUpdateRadiosProduccion}
          onChangeDesgloseTematico={handleUpdateRadiosDesgloseTematico}
          onChangeInfraestructura={handleUpdateRadiosInfraestructura}
          allowedCodes={allowedCodes}
        />
      )}

      {/* Sub-Section 1.C */}
      {activeSubTab === '1C_AUDIOVISUALES' && (
        <AudiovisualesSection
          alcance={eje1Data.audiovisuales.alcance}
          produccion={eje1Data.audiovisuales.produccion}
          desgloseProduccion={eje1Data.audiovisuales.desgloseProduccion}
          logistica={eje1Data.audiovisuales.logistica}
          onChangeAlcance={handleUpdateAudiovisualesAlcance}
          onChangeProduccion={handleUpdateAudiovisualesProduccion}
          onChangeDesgloseProduccion={handleUpdateAudiovisualesDesgloseProduccion}
          onChangeLogistica={handleUpdateAudiovisualesLogistica}
          allowedCodes={allowedCodes}
        />
      )}

      {/* Sub-Section 1.D */}
      {activeSubTab === '1D_DIGITALES' && (
        <DigitalesSection
          portales={eje1Data.digitales.portales}
          contenidoTematico={eje1Data.digitales.contenidoTematico}
          suscripciones={eje1Data.digitales.suscripciones}
          tramitesServicios={eje1Data.digitales.tramitesServicios}
          onChangePortales={handleUpdateDigitalesPortales}
          onChangeContenidoTematico={handleUpdateDigitalesContenidoTematico}
          onChangeSuscripciones={handleUpdateDigitalesSuscripciones}
          onChangeTramitesServicios={handleUpdateDigitalesTramitesServicios}
          allowedCodes={allowedCodes}
        />
      )}

      {/* Sub-Section 1.E */}
      {activeSubTab === '1E_REDES' && (
        <RedesSocialesSection
          kpisCanales={eje1Data.redesSociales.kpisCanales}
          alcanceAudiencia={eje1Data.redesSociales.alcanceAudiencia}
          produccionTactica={eje1Data.redesSociales.produccionTactica}
          entrevistas={eje1Data.redesSociales.entrevistas}
          creadoresAliados={eje1Data.redesSociales.creadoresAliados}
          canalesActivos={eje1Data.redesSociales.canalesActivos}
          engagementPorContenido={eje1Data.redesSociales.engagementPorContenido}
          onChangeKpisCanales={handleUpdateRedesKpisCanales}
          onChangeAlcanceAudiencia={handleUpdateRedesAlcanceAudiencia}
          onChangeProduccionTactica={handleUpdateRedesProduccionTactica}
          onChangeEntrevistas={handleUpdateRedesEntrevistas}
          onChangeCreadoresAliados={handleUpdateRedesCreadoresAliados}
          onChangeCanalesActivos={handleUpdateRedesCanalesActivos}
          onChangeEngagementPorContenido={handleUpdateRedesEngagementPorContenido}
          allowedCodes={allowedCodes}
        />
      )}

      {/* Sub-Section 1.F: Indicadores Compuestos */}
      {activeSubTab === '1F_COMPUESTOS' && (
        <CompositeIndicatorsAnnex eje1Data={eje1Data} />
      )}
    </div>
  );
};
