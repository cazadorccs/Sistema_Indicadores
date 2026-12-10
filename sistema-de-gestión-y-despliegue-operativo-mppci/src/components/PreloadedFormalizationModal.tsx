import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  KeyRound,
  ShieldCheck,
  User,
  X
} from 'lucide-react';
import { UserAccount } from '../types';

interface PreloadedUserOption {
  id: string;
  nombre: string;
  apellido: string;
  cargo: string;
}

interface PreloadedEnteGroup {
  code: string;
  nombre: string;
  usuarios: PreloadedUserOption[];
}

interface PreloadedFormalizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerified: (user: UserAccount) => void;
}

type Step = 'ENTE' | 'NOMBRE' | 'CODIGO';

export const PreloadedFormalizationModal: React.FC<PreloadedFormalizationModalProps> = ({
  isOpen,
  onClose,
  onVerified
}) => {
  const [step, setStep] = useState<Step>('ENTE');
  const [entes, setEntes] = useState<PreloadedEnteGroup[]>([]);
  const [selectedEnte, setSelectedEnte] = useState<PreloadedEnteGroup | null>(null);
  const [selectedUser, setSelectedUser] = useState<PreloadedUserOption | null>(null);
  const [inviteCode, setInviteCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setStep('ENTE');
    setSelectedEnte(null);
    setSelectedUser(null);
    setInviteCode('');
    setErrorMsg(null);
    setIsLoading(true);

    fetch('/api/v1/auth/preload/entes', { credentials: 'same-origin' })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
          throw new Error(data.error || 'No fue posible consultar las cuentas precargadas.');
        }
        if (!cancelled) {
          setEntes(Array.isArray(data.entes) ? data.entes : []);
        }
      })
      .catch(error => {
        if (!cancelled) {
          setErrorMsg(error instanceof Error ? error.message : 'Error de conexión con el servidor.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedUser) return;

    const code = inviteCode.trim().toUpperCase();
    if (!code) {
      setErrorMsg('Ingrese el código de invitación entregado por el administrador.');
      return;
    }

    setIsVerifying(true);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/v1/auth/preload/verify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: selectedUser.id, inviteCode: code })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success || !data.user) {
        setErrorMsg(data.error || 'Código de invitación inválido o vencido.');
        return;
      }

      onVerified(data.user as UserAccount);
    } catch {
      setErrorMsg('No se pudo contactar al servidor institucional. Intente nuevamente.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="preloaded-formalization-title"
        className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col text-slate-100"
      >
        <div className="p-5 bg-gradient-to-r from-blue-950 via-slate-900 to-indigo-950 border-b border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-blue-500/20 text-blue-400 rounded-xl border border-blue-500/30">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-mono font-bold tracking-widest uppercase text-blue-400 bg-blue-950/60 border border-blue-800 px-2 py-0.5 rounded-md">
                Acceso por Invitación
              </span>
              <h2 id="preloaded-formalization-title" className="text-base font-bold text-white font-['Space_Grotesk'] mt-1">
                Formalización de Cuenta Precargada
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formalización de cuenta precargada"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-950/60 border border-rose-800/80 rounded-xl text-xs text-rose-200 flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isLoading ? (
            <div className="py-10 text-center text-slate-400 flex flex-col items-center gap-3">
              <span className="inline-block w-5 h-5 border-2 border-slate-600 border-t-white rounded-full animate-spin" />
              <span>Consultando cuentas pendientes de formalización...</span>
            </div>
          ) : (
            <>
              {/* PASO 1: ENTE */}
              {step === 'ENTE' && (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-blue-400" />
                      <span>Seleccione su ente adscrito</span>
                    </h3>
                    <p className="text-slate-400 mt-0.5">
                      Solo aparecen las cuentas que el administrador precargó y que aún no han sido formalizadas.
                    </p>
                  </div>

                  {entes.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-slate-400">
                      No hay cuentas pendientes de formalización en este momento.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {entes.map(ente => (
                        <button
                          key={ente.code}
                          type="button"
                          onClick={() => {
                            setSelectedEnte(ente);
                            setSelectedUser(null);
                            setStep('NOMBRE');
                          }}
                          className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-blue-500/60 hover:bg-slate-900 transition-colors text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate">{ente.nombre}</div>
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                              {ente.usuarios.length} {ente.usuarios.length === 1 ? 'funcionario' : 'funcionarios'} por formalizar
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* PASO 2: NOMBRE */}
              {step === 'NOMBRE' && selectedEnte && (
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <User className="w-4 h-4 text-blue-400" />
                      <span>Seleccione su nombre</span>
                    </h3>
                    <p className="text-slate-400 mt-0.5">
                      {selectedEnte.nombre}
                    </p>
                  </div>

                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {selectedEnte.usuarios.map(user => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => {
                          setSelectedUser(user);
                          setInviteCode('');
                          setStep('CODIGO');
                        }}
                        className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-blue-500/60 hover:bg-slate-900 transition-colors text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {user.nombre} {user.apellido}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate">{user.cargo}</div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEnte(null);
                      setStep('ENTE');
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Volver a entes</span>
                  </button>
                </div>
              )}

              {/* PASO 3: CÓDIGO */}
              {step === 'CODIGO' && selectedEnte && selectedUser && (
                <form onSubmit={handleVerify} className="space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-amber-400" />
                      <span>Ingrese su código de invitación</span>
                    </h3>
                    <p className="text-slate-400 mt-0.5">
                      Cuenta seleccionada: <strong className="text-white">{selectedUser.nombre} {selectedUser.apellido}</strong> — {selectedEnte.nombre}
                    </p>
                  </div>

                  <div>
                    <label htmlFor="preload-invite-code" className="block text-xs font-semibold text-slate-300 mb-1">
                      Código de un solo uso
                    </label>
                    <input
                      id="preload-invite-code"
                      type="text"
                      value={inviteCode}
                      onChange={event => setInviteCode(event.target.value.toUpperCase())}
                      placeholder="Ej: K7M2P9QX4R"
                      autoComplete="one-time-code"
                      spellCheck={false}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm font-mono tracking-widest text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500"
                      required
                    />
                    <p className="text-[10px] text-slate-500 mt-1.5">
                      El código se entrega por un canal institucional confiable. No lo comparta ni lo reenvíe.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUser(null);
                        setStep('NOMBRE');
                      }}
                      className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Volver a nombres</span>
                    </button>

                    <button
                      type="submit"
                      disabled={isVerifying}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-60"
                    >
                      {isVerifying ? (
                        <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Validar y continuar</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/60 text-[10px] text-slate-500">
          La invitación es personal, de un solo uso y vence automáticamente. Si no la tiene, solicítela al administrador institucional.
        </div>
      </div>
    </div>
  );
};
