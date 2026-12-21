/**
 * Valida una URL de fotografía de perfil antes de asignarla a <img src>.
 * Evita data URLs truncadas o esquemas no permitidos que provocan ERR_INVALID_URL.
 */
export function isValidProfileImageUrl(value?: string | null): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  if (trimmed.startsWith('data:image/')) {
    return /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed);
  }

  return /^https?:\/\/[^\s]+$/i.test(trimmed);
}
