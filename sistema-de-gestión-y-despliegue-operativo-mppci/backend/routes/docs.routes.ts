import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';

export const docsRouter = Router();

const DOCS_ROOT = path.resolve(process.cwd(), 'docs');
const ALLOWED_EXTENSIONS = new Set(['.md', '.markdown', '.txt', '.yaml', '.yml', '.json', '.html']);
const MAX_FILE_BYTES = 2 * 1024 * 1024;

type DocKind = 'markdown' | 'yaml' | 'json' | 'html' | 'text';

function kindForExtension(ext: string): DocKind {
  if (ext === '.md' || ext === '.markdown') return 'markdown';
  if (ext === '.yaml' || ext === '.yml') return 'yaml';
  if (ext === '.json') return 'json';
  if (ext === '.html') return 'html';
  return 'text';
}

function toPosix(relativePath: string): string {
  return relativePath.split(path.sep).join('/');
}

function resolveSafeDocsPath(relativePath: unknown): {
  absolutePath: string | null;
  normalized: string | null;
  code?: 'RUTA_INVALIDA' | 'RUTA_FUERA_DE_DOCS' | 'EXTENSION_NO_PERMITIDA';
} {
  if (typeof relativePath !== 'string') return { absolutePath: null, normalized: null, code: 'RUTA_INVALIDA' };
  const raw = relativePath.trim();
  if (!raw || raw.includes('\0')) return { absolutePath: null, normalized: null, code: 'RUTA_INVALIDA' };

  const normalized = raw.replace(/\\/g, '/').replace(/^\.\/+/, '').replace(/^\/+/, '');
  const segments = normalized.split('/');
  if (segments.some(segment => segment === '..' || segment === '')) {
    return { absolutePath: null, normalized: null, code: 'RUTA_FUERA_DE_DOCS' };
  }

  const ext = path.extname(normalized).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { absolutePath: null, normalized: null, code: 'EXTENSION_NO_PERMITIDA' };
  }

  let rootReal: string;
  try {
    rootReal = fs.realpathSync(DOCS_ROOT);
  } catch {
    return { absolutePath: null, normalized: null, code: 'RUTA_INVALIDA' };
  }

  const candidate = path.resolve(rootReal, normalized);
  if (candidate !== rootReal && !candidate.startsWith(rootReal + path.sep)) {
    return { absolutePath: null, normalized: null, code: 'RUTA_FUERA_DE_DOCS' };
  }

  try {
    const real = fs.realpathSync(candidate);
    if (real !== rootReal && !real.startsWith(rootReal + path.sep)) {
      return { absolutePath: null, normalized: null, code: 'RUTA_FUERA_DE_DOCS' };
    }
    return { absolutePath: real, normalized };
  } catch {
    return { absolutePath: null, normalized: null, code: 'RUTA_INVALIDA' };
  }
}

function collectDocs(dir: string, root: string, acc: Array<{
  path: string;
  name: string;
  kind: DocKind;
  size: number;
  category: string;
}>): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectDocs(full, root, acc);
      continue;
    }
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) continue;
    if (entry.name.startsWith('.')) continue;
    // Los recibos laterales de Archify no se listan como documentos del visor.
    if (/\.(delivery|finalize|finalize-summary|browser-check)\.json$/i.test(entry.name)) continue;

    const rel = toPosix(path.relative(root, full));
    const stats = fs.statSync(full);
    const firstSegment = rel.includes('/') ? rel.split('/')[0] : 'raíz';
    const category =
      firstSegment === 'raíz'
        ? 'Documentos raíz'
        : firstSegment === 'adr'
          ? 'Decisiones (ADR)'
          : firstSegment === 'manuals'
            ? 'Manuales'
            : firstSegment === 'diagrams'
              ? 'Diagramas'
              : firstSegment;

    acc.push({
      path: rel,
      name: entry.name,
      kind: kindForExtension(ext),
      size: stats.size,
      category
    });
  }
}

docsRouter.get('/docs/list', (_req, res) => {
  try {
    const files: Array<{
      path: string;
      name: string;
      kind: DocKind;
      size: number;
      category: string;
    }> = [];
    collectDocs(DOCS_ROOT, DOCS_ROOT, files);
    files.sort((a, b) => a.category.localeCompare(b.category, 'es') || a.path.localeCompare(b.path, 'es'));

    res.json({
      success: true,
      count: files.length,
      categories: Array.from(new Set(files.map(file => file.category))),
      files
    });
  } catch {
    res.status(500).json({
      success: false,
      error: 'No fue posible listar la documentación institucional.'
    });
  }
});

docsRouter.get('/docs/file', (req, res) => {
  const result = resolveSafeDocsPath(req.query.path);
  if (!result.absolutePath || !result.normalized) {
    const message =
      result.code === 'EXTENSION_NO_PERMITIDA'
        ? 'Tipo de archivo no permitido para el visor documental.'
        : result.code === 'RUTA_FUERA_DE_DOCS'
          ? 'Ruta fuera del directorio de documentación.'
          : 'Documento no encontrado o ruta inválida.';
    return res.status(result.code === 'RUTA_INVALIDA' ? 404 : 400).json({
      success: false,
      error: message,
      code: result.code
    });
  }

  try {
    const stats = fs.statSync(result.absolutePath);
    if (!stats.isFile() || stats.size > MAX_FILE_BYTES) {
      return res.status(400).json({
        success: false,
        error: 'El documento excede el tamaño permitido o no es un archivo válido.'
      });
    }

    const ext = path.extname(result.absolutePath).toLowerCase();
    const content = fs.readFileSync(result.absolutePath, 'utf8');
    return res.json({
      success: true,
      path: result.normalized,
      name: path.basename(result.normalized),
      kind: kindForExtension(ext),
      content
    });
  } catch {
    return res.status(404).json({
      success: false,
      error: 'No se pudo leer el documento solicitado.'
    });
  }
});
