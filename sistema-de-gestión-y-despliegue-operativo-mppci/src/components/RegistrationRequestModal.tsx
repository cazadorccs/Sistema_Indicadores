import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Mail,
  Phone,
  Send,
  UserPlus,
  X
} from 'lucide-react';

interface RegistrationEnteOption {
  id: string;
  nombre: string;
  ejePrincipal: string;
}

interface RegistrationRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const EMPTY_FORM = {
  enteAdscrito: '',
  nombre: '',
  apellido: '',
  cedula: '',
  email: '',
  telefono: '',
  cargo: '',
  password: '',
  confirmPassword: ''
};

export const RegistrationRequestModal: React.FC<RegistrationRequestModalProps> = ({
  isOpen,
  onClose
}) => {
  const [entes, setEntes] = useState<RegistrationEnteOption[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [isLoadingEntes, setIsLoadingEntes] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setForm(EMPTY_FORM);
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoadingEntes(true);

    fetch('/api/v1/auth/register/entes', { credentials: 'same-origin' })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
          throw new Error(data.error || 'No fue posible cargar el catálogo de entes.');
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
        if (!cancelled) setIsLoadingEntes(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const selectedEnte = entes.find(ente => ente.id === form.enteAdscrito);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!form.enteAdscrito) {
      setErrorMsg('Seleccione su ente adscrito.');
      return;
    }

    if (!form.nombre.trim() || !form.apellido.trim() || !form.cargo.trim()) {
      setErrorMsg('Complete nombre, apellido y cargo.');
      return;
    }

    if (!/^[VE]?-?\d{6,10}$/i.test(form.cedula.trim())) {
      setErrorMsg('La cédula debe tener el formato V-12345678 o E-12345678.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setErrorMsg('Ingrese un correo electrónico válido.');
      return;
    }

    if (form.telefono.replace(/\D/g, '').length < 7) {
      setErrorMsg('Ingrese un teléfono de contacto válido.');
      return;
    }

    if (form.password.length < 10) {
      setErrorMsg('La contraseña debe contener al menos 10 caracteres.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setErrorMsg('Las contraseñas no coinciden.');
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/v1/auth/register-request', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enteAdscrito: form.enteAdscrito,
          nombre: form.nombre.trim(),
          apellido: form.apellido.trim(),
          cedula: form.cedula.trim().toUpperCase(),
          email: form.email.trim(),
          telefono: form.telefono.trim(),
          cargo: form.cargo.trim(),
          dependencia: selectedEnte?.nombre,
          password: form.password
        })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        setErrorMsg(data.message || data.error || 'No fue posible registrar la solicitud.');
        return;
      }

      setSuccessMsg(data.message || 'Solicitud registrada. Queda pendiente de aprobación administrativa.');
      setForm(EMPTY_FORM);
    } catch {
      setErrorMsg('No se pudo contactar al servidor institucional. Intente nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="registration-request-title"
        className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col text-slate-100 max-h-[90vh]"
      >
        <div className="p-5 bg-gradient-to-r from-emerald-950 via-slate-900 to-blue-950 border-b border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-500/30">
              <UserPlus className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-mono font-bold tracking-widest uppercase text-emerald-400 bg-emerald-950/60 border border-emerald-800 px-2 py-0.5 rounded-md">
                Cuenta no precargada
              </span>
              <h2 id="registration-request-title" className="text-base font-bold text-white font-['Space_Grotesk'] mt-1">
                Solicitud de Registro Institucional
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar solicitud de registro"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-950/60 border border-rose-800/80 rounded-xl text-rose-200 flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg ? (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-950/50 border border-emerald-800/70 rounded-xl text-emerald-200 flex items-start space-x-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Solicitud enviada</div>
                  <p className="text-[11px] mt-1 leading-relaxed">{successMsg}</p>
                </div>
              </div>
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-400 text-[11px] leading-relaxed">
                Un administrador revisará sus datos. Si la solicitud es aprobada, su cuenta quedará habilitada y podrá iniciar sesión con su cédula o correo y la contraseña que definió.
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-[11px] text-slate-400 leading-relaxed">
                Complete sus datos. Esta solicitud <strong className="text-slate-200">no crea acceso inmediato</strong>: queda pendiente de aprobación por el administrador institucional.
              </div>

              <div>
                <label htmlFor="registration-ente" className="block text-xs font-semibold text-slate-300 mb-1">
                  Ente adscrito *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="registration-ente"
                    value={form.enteAdscrito}
                    onChange={event => setForm({ ...form, enteAdscrito: event.target.value })}
                    disabled={isLoadingEntes}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 disabled:opacity-60"
                    required
                  >
                    <option value="">{isLoadingEntes ? 'Cargando entes...' : 'Seleccione su ente'}</option>
                    {entes.map(ente => (
                      <option key={ente.id} value={ente.id}>{ente.nombre}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="registration-nombre" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Nombres *
                  </label>
                  <input
                    id="registration-nombre"
                    type="text"
                    value={form.nombre}
                    onChange={event => setForm({ ...form, nombre: event.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="registration-apellido" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Apellidos *
                  </label>
                  <input
                    id="registration-apellido"
                    type="text"
                    value={form.apellido}
                    onChange={event => setForm({ ...form, apellido: event.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="registration-cedula" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Cédula de Identidad *
                </label>
                <div className="relative">
                  <CreditCard className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="registration-cedula"
                    type="text"
                    value={form.cedula}
                    onChange={event => setForm({ ...form, cedula: event.target.value.toUpperCase() })}
                    placeholder="V-12345678"
                    className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm font-mono text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="registration-email" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Correo institucional o personal *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="registration-email"
                      type="email"
                      value={form.email}
                      onChange={event => setForm({ ...form, email: event.target.value })}
                      autoComplete="email"
                      className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="registration-telefono" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Teléfono de contacto *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="registration-telefono"
                      type="tel"
                      value={form.telefono}
                      onChange={event => setForm({ ...form, telefono: event.target.value })}
                      placeholder="+58 412 0000000"
                      autoComplete="tel"
                      className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      required
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="registration-cargo" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Cargo institucional *
                </label>
                <input
                  id="registration-cargo"
                  type="text"
                  value={form.cargo}
                  onChange={event => setForm({ ...form, cargo: event.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="registration-password" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Contraseña *
                  </label>
                  <input
                    id="registration-password"
                    type="password"
                    minLength={10}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={event => setForm({ ...form, password: event.target.value })}
                    placeholder="Mínimo 10 caracteres"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="registration-confirm-password" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Confirmar contraseña *
                  </label>
                  <input
                    id="registration-confirm-password"
                    type="password"
                    minLength={10}
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    onChange={event => setForm({ ...form, confirmPassword: event.target.value })}
                    placeholder="Repita la contraseña"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    required
                  />
                </div>
              </div>

              {selectedEnte && (
                <div className="text-[10px] text-slate-500">
                  Dependencia: <span className="text-slate-300">{selectedEnte.nombre}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? (
                  <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Enviar solicitud de registro</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
