import type { FC } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BarChart3, Check, Clock, FileEdit, Lock } from 'lucide-react';
import type {
  OperationalStageDefinition,
  OperationalStageId
} from '../utils/operationalStages';

interface OperationalStageNavProps {
  stages: OperationalStageDefinition[];
  activeStage: OperationalStageId;
  access: Record<OperationalStageId, boolean>;
  onSelectStage: (stage: OperationalStageId) => void;
}

const STAGE_ICONS: Record<OperationalStageId, LucideIcon> = {
  1: FileEdit,
  2: BarChart3,
  3: Clock
};

export const OperationalStageNav: FC<OperationalStageNavProps> = ({
  stages,
  activeStage,
  access,
  onSelectStage
}) => {
  return (
    <nav
      aria-label="Etapas del flujo operativo"
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 font-['Space_Grotesk']">
            Flujo operativo
          </h2>
          <p className="text-[11px] text-slate-500">
            Tres etapas para capturar, revisar y dar seguimiento a los indicadores del corte.
          </p>
        </div>
        <span className="self-start sm:self-auto text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded-full px-2.5 py-0.5">
          3 etapas
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {stages.map((stage) => {
          const Icon = STAGE_ICONS[stage.id];
          const isActive = activeStage === stage.id;
          const isAllowed = access[stage.id];

          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => {
                if (isAllowed) onSelectStage(stage.id);
              }}
              disabled={!isAllowed}
              aria-current={isActive ? 'step' : undefined}
              aria-disabled={!isAllowed}
              title={!isAllowed ? 'Acceso restringido para su perfil' : stage.title}
              className={`text-left rounded-xl border p-3.5 transition-all ${
                isActive
                  ? 'border-blue-500 bg-blue-50/80 ring-1 ring-blue-500/20 shadow-sm'
                  : isAllowed
                    ? 'border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 cursor-pointer'
                    : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : isAllowed
                        ? 'bg-slate-100 text-slate-700'
                        : 'bg-slate-200 text-slate-400'
                  }`}
                  aria-hidden="true"
                >
                  {isActive ? <Check className="w-4 h-4" /> : stage.id}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-blue-700' : isAllowed ? 'text-slate-500' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`text-xs font-bold ${
                        isActive ? 'text-blue-900' : isAllowed ? 'text-slate-900' : 'text-slate-500'
                      }`}
                    >
                      {stage.shortTitle}
                    </span>
                    {!isAllowed && <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />}
                  </div>
                  <p
                    className={`text-[10px] leading-snug mt-1 ${
                      isActive ? 'text-blue-800/80' : isAllowed ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {stage.description}
                  </p>
                  {!isAllowed && (
                    <span className="inline-block mt-1.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                      Acceso restringido
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
