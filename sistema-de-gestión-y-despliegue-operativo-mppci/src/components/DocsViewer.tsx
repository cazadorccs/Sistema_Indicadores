import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ExternalLink,
  FileText,
  Folder,
  RefreshCw,
  Search
} from 'lucide-react';

interface DocFile {
  path: string;
  name: string;
  kind: 'markdown' | 'yaml' | 'json' | 'html' | 'text';
  size: number;
  category: string;
}

interface DocsListResponse {
  success: boolean;
  files?: DocFile[];
  categories?: string[];
  error?: string;
}

interface DocsFileResponse {
  success: boolean;
  path?: string;
  name?: string;
  kind?: DocFile['kind'];
  content?: string;
  error?: string;
}

function encodeDocHref(docPath: string): string {
  return `/docs/${docPath.split('/').map(encodeURIComponent).join('/')}`;
}

function resolveRelativeDocPath(currentPath: string, link: string): string | null {
  const clean = link.trim();
  if (!clean) return null;

  let pathPart = clean.split('#')[0].split('?')[0];
  if (!pathPart) return null;
  try {
    pathPart = decodeURIComponent(pathPart);
  } catch {
    // mantener tal cual si no es URL-encoded
  }
  if (/^(https?:|mailto:|data:|javascript:)/i.test(pathPart)) return null;
  if (pathPart.startsWith('/')) return pathPart.replace(/^\/+/, '');

  const baseSegments = currentPath.split('/').slice(0, -1);
  const segments = pathPart.startsWith('./')
    ? pathPart.slice(2).split('/')
    : pathPart.split('/');

  const result = [...baseSegments];
  for (const segment of segments) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (result.length === 0) return null;
      result.pop();
    } else {
      result.push(segment);
    }
  }
  return result.join('/');
}

function splitInlineTokens(text: string): Array<
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; value: string }
  | { type: 'link'; label: string; url: string }
> {
  const tokens: Array<
    | { type: 'text'; value: string }
    | { type: 'code'; value: string }
    | { type: 'strong'; value: string }
    | { type: 'link'; label: string; url: string }
  > = [];
  const regex = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    } else if (raw.startsWith('**')) {
      tokens.push({ type: 'strong', value: raw.slice(2, -2) });
    } else {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        tokens.push({ type: 'link', label: linkMatch[1], url: linkMatch[2] });
      } else {
        tokens.push({ type: 'text', value: raw });
      }
    }
    lastIndex = match.index + raw.length;
  }
  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return tokens;
}

function renderInline(
  text: string,
  keyPrefix: string,
  currentPath: string,
  onNavigate: (docPath: string) => void
): React.ReactNode[] {
  return splitInlineTokens(text).map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    if (token.type === 'text') return <React.Fragment key={key}>{token.value}</React.Fragment>;
    if (token.type === 'code') {
      return (
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[0.85em] font-mono text-slate-800"
        >
          {token.value}
        </code>
      );
    }
    if (token.type === 'strong') {
      return (
        <strong key={key} className="font-bold text-slate-900">
          {token.value}
        </strong>
      );
    }

    const url = token.url.trim();
    const isExternal = /^(https?:|mailto:)/i.test(url);
    if (isExternal) {
      return (
        <a
          key={key}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-700 underline underline-offset-2 hover:text-blue-800"
        >
          {token.label}
        </a>
      );
    }

    const target = resolveRelativeDocPath(currentPath, url);
    if (!target) {
      return (
        <span key={key} className="text-slate-700 underline decoration-dotted" title="Enlace fuera del corpus visible">
          {token.label}
        </span>
      );
    }

    const isHtmlOrAsset = /\.(html|json)$/i.test(target) || target.endsWith('/');
    if (isHtmlOrAsset) {
      return (
        <a
          key={key}
          href={encodeDocHref(target)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-700 underline underline-offset-2 hover:text-blue-800"
        >
          {token.label}
        </a>
      );
    }

    return (
      <a
        key={key}
        href={`#doc:${target}`}
        onClick={event => {
          event.preventDefault();
          onNavigate(target);
        }}
        className="text-blue-700 underline underline-offset-2 hover:text-blue-800"
      >
        {token.label}
      </a>
    );
  });
}

function renderMarkdown(
  source: string,
  currentPath: string,
  onNavigate: (docPath: string) => void
): React.ReactNode[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let index = 0;
  let key = 0;

  const nextKey = () => `md-${key++}`;
  const isBlockStart = (line: string): boolean =>
    /^\s*$/.test(line) ||
    /^```/.test(line.trim()) ||
    /^#{1,6}\s+/.test(line) ||
    /^\s*>/.test(line) ||
    /^\s*[-*+]\s+/.test(line) ||
    /^\s*\d+\.\s+/.test(line) ||
    /^\s*\|.*\|\s*$/.test(line) ||
    /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line);

  while (index < lines.length) {
    const line = lines[index];

    if (/^\s*$/.test(line)) {
      index += 1;
      continue;
    }

    const codeFence = line.trim().match(/^```(.*)$/);
    if (codeFence) {
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !/^```/.test(lines[index].trim())) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push(
        <pre
          key={nextKey()}
          className="overflow-x-auto rounded-xl bg-slate-900 text-slate-100 p-3 text-[11px] leading-relaxed"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = Math.min(heading[1].length, 4);
      const content = renderInline(heading[2], nextKey(), currentPath, onNavigate);
      if (level === 1) {
        blocks.push(
          <h1 key={nextKey()} className="text-xl font-bold text-slate-900 border-b border-slate-200 pb-2">
            {content}
          </h1>
        );
      } else if (level === 2) {
        blocks.push(
          <h2 key={nextKey()} className="text-lg font-bold text-slate-900 pt-2">
            {content}
          </h2>
        );
      } else if (level === 3) {
        blocks.push(
          <h3 key={nextKey()} className="text-base font-bold text-slate-800 pt-1">
            {content}
          </h3>
        );
      } else {
        blocks.push(
          <h4 key={nextKey()} className="text-sm font-bold text-slate-800">
            {content}
          </h4>
        );
      }
      index += 1;
      continue;
    }

    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push(<hr key={nextKey()} className="border-slate-200 my-2" />);
      index += 1;
      continue;
    }

    if (/^\s*\|.*\|\s*$/.test(line)) {
      const tableLines: string[] = [];
      while (index < lines.length && /^\s*\|.*\|\s*$/.test(lines[index])) {
        tableLines.push(lines[index].trim());
        index += 1;
      }
      if (tableLines.length >= 2 && /^\|?[\s:|-]+\|?$/.test(tableLines[1])) {
        const parseRow = (row: string) =>
          row.replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
        const headerCells = parseRow(tableLines[0]);
        const bodyRows = tableLines.slice(2).map(parseRow);
        blocks.push(
          <div key={nextKey()} className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                  {headerCells.map((cell, cellIndex) => (
                    <th key={cellIndex} className="py-2 px-3 align-top">
                      {renderInline(cell, nextKey(), currentPath, onNavigate)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bodyRows.map((row, rowIndex) => (
                  <tr key={rowIndex} className="hover:bg-slate-50/70">
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} className="py-2 px-3 align-top text-slate-700">
                        {renderInline(cell, nextKey(), currentPath, onNavigate)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }
      // Si no es tabla válida, se procesa como párrafo.
    }

    if (/^\s*>/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^\s*>/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^\s*>\s?/, ''));
        index += 1;
      }
      blocks.push(
        <blockquote
          key={nextKey()}
          className="border-l-4 border-blue-400 bg-blue-50/60 px-3 py-2 rounded-r-lg text-xs text-slate-700 space-y-1"
        >
          {quoteLines.map((quoteLine, lineIndex) => (
            <p key={lineIndex}>{renderInline(quoteLine, nextKey(), currentPath, onNavigate)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*+]\s+/, ''));
        index += 1;
      }
      blocks.push(
        <ul key={nextKey()} className="list-disc pl-5 space-y-1 text-sm text-slate-700">
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item, nextKey(), currentPath, onNavigate)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+\.\s+/, ''));
        index += 1;
      }
      blocks.push(
        <ol key={nextKey()} className="list-decimal pl-5 space-y-1 text-sm text-slate-700">
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item, nextKey(), currentPath, onNavigate)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paragraphLines: string[] = [line.trim()];
    index += 1;
    while (
      index < lines.length &&
      !/^\s*$/.test(lines[index]) &&
      !isBlockStart(lines[index])
    ) {
      paragraphLines.push(lines[index].trim());
      index += 1;
    }
    blocks.push(
      <p key={nextKey()} className="text-sm text-slate-700 leading-relaxed">
        {renderInline(paragraphLines.join(' '), nextKey(), currentPath, onNavigate)}
      </p>
    );
  }

  return blocks;
}

interface PortalLink {
  label: string;
  doc?: string;
  tab?: string;
}

interface PortalCard {
  tag: string;
  tagClass: string;
  title: string;
  description: string;
  links: PortalLink[];
}

const TAG_CLASSES: Record<string, string> = {
  arch: 'bg-blue-50 text-blue-700 border-blue-200',
  flow: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  sec: 'bg-rose-50 text-rose-700 border-rose-200',
  data: 'bg-amber-50 text-amber-800 border-amber-200',
  ops: 'bg-slate-100 text-slate-700 border-slate-200'
};

const PORTAL_SECTIONS: Array<{ id: string; title: string; cards: PortalCard[] }> = [
  {
    id: 'constitucion',
    title: 'Constitución · Qué es el sistema',
    cards: [
      {
        tag: 'Constitución',
        tagClass: TAG_CLASSES.arch,
        title: 'Índice y gobernanza',
        description: 'Organización en Constitución, Mapa, Estado e Historia; reglas de fuente de verdad y TBD.',
        links: [
          { label: 'Índice de documentación', doc: 'INDICE_DOCUMENTACION.md' },
          { label: 'PRD', doc: 'PRD.md' },
          { label: 'SRS · Requisitos', doc: '01_ESPECIFICACION_REQUISITOS_SRS.md' },
          { label: 'Inventario de prompts clave', doc: 'INVENTARIO_PROMPTS_CLAVE.md' },
          { label: 'README del sistema', tab: '' }
        ]
      },
      {
        tag: 'Flujo',
        tagClass: TAG_CLASSES.flow,
        title: 'Arquitectura y usuario',
        description: 'Contenedores, flujo de captura RACI, calendario institucional y recorridos por rol.',
        links: [
          { label: 'Arquitectura y flujo de usuario', doc: '02_ARQUITECTURA_Y_FLUJO_USUARIO.md' },
          { label: 'TRD de arquitectura', doc: 'ARQUITECTURA_TRD.md' },
          { label: 'Separación de roles y UI', doc: '12_SEPARACION_ROLES_Y_SIMPLIFICACION_UI.md' },
          { label: 'Guía de desarrollo', doc: 'GUIA_DE_DESARROLLO_Y_BUENAS_PRACTICAS.md' }
        ]
      },
      {
        tag: 'Portal',
        tagClass: TAG_CLASSES.ops,
        title: 'Portal HTML institucional',
        description: 'Página autocontenida con tarjetas, badges y acceso a todo el corpus; se abre en pestaña nueva.',
        links: [
          { label: 'Abrir docs/index.html en pestaña nueva', tab: 'index.html' },
          { label: 'Reglas de trabajo', doc: 'OPTIMIZACION_FLUJOS_TRABAJO.md' }
        ]
      }
    ]
  },
  {
    id: 'mapa',
    title: 'Mapa · Arquitectura, datos y contratos',
    cards: [
      {
        tag: 'Datos',
        tagClass: TAG_CLASSES.data,
        title: 'Modelo y diccionario de datos',
        description: 'Esquema relacional SQLite WAL, migraciones 001–007, triggers de inmutabilidad y diccionario canónico.',
        links: [
          { label: 'Esquema de base de datos y modelo', doc: '03_ESQUEMA_BASE_DATOS_Y_MODELO.md' },
          { label: 'Diccionario de datos (canónico)', doc: '04_DICCIONARIO_DE_DATOS.md' },
          { label: 'Alias de gobernanza 07', doc: '07_DICCIONARIO_DE_DATOS.md' },
          { label: 'Diagrama ERD físico', tab: 'diagrams/modelo-datos-erd.html' }
        ]
      },
      {
        tag: 'Contrato',
        tagClass: TAG_CLASSES.arch,
        title: 'API y decisiones',
        description: 'OpenAPI 3.1 con endpoints reales y decisiones arquitectónicas registradas.',
        links: [
          { label: 'OpenAPI 3.1', doc: 'openapi.yaml' },
          { label: 'Índice de ADRs (0001–0013)', doc: 'adr/README.md' },
          { label: 'Plantilla de ADR', doc: 'adr/template.md' },
          { label: 'ADR-0012 · RACI por ente', doc: 'adr/ADR-0012-estructura-raci-multi-usuario-por-ente.md' },
          { label: 'ADR-0013 · Periodicidad y mensual', doc: 'adr/ADR-0013-periodicidad-diaria-semanal-y-consolidado-mensual.md' }
        ]
      },
      {
        tag: 'Diagramas',
        tagClass: TAG_CLASSES.arch,
        title: 'Diagramas interactivos',
        description: 'JSON fuente y HTML autocontenido con navegación, leyenda y tema claro/oscuro.',
        links: [
          { label: 'Índice de diagramas', doc: 'diagrams/README.md' },
          { label: 'Arquitectura general', tab: 'diagrams/arquitectura-general.html' },
          { label: 'C4 contenedores', tab: 'diagrams/c4-contenedores.html' },
          { label: 'Flujo RACI principal', tab: 'diagrams/flujo-principal.html' },
          { label: 'Ciclo de vida de captura', tab: 'diagrams/ciclo-vida-dato.html' },
          { label: 'Recorrido de usuario', tab: 'diagrams/recorrido-usuario.html' },
          { label: 'Offline / PWA', tab: 'diagrams/distribucion-offline-pwa.html' }
        ]
      }
    ]
  },
  {
    id: 'estado',
    title: 'Estado · Seguridad, operación y administración',
    cards: [
      {
        tag: 'Seguridad',
        tagClass: TAG_CLASSES.sec,
        title: 'Seguridad y permisos',
        description: 'RBAC, RACI por ente, sesiones revocables, CSRF, auditoría append-only y límites explícitos.',
        links: [
          { label: 'Matriz de seguridad y accesos', doc: 'SEGURIDAD_ACCESOS.md' },
          { label: 'Guía de seguridad y permisos', doc: '05_GUIA_SEGURIDAD_Y_PERMISOS.md' },
          { label: 'Manual de seguridad', doc: 'manuals/MANUAL_SEGURIDAD.md' },
          { label: 'Auditoría técnica histórica', doc: 'AUDITORIA_TECNICA_SGDO_VSCC.md' }
        ]
      },
      {
        tag: 'Operación',
        tagClass: TAG_CLASSES.ops,
        title: 'Operaciones y manuales',
        description: 'Go-live, respaldo/restauración, despliegue/rollback y guías por perfil.',
        links: [
          { label: 'Operaciones y checklist', doc: '06_MANUAL_OPERACIONES_Y_CHECKLIST.md' },
          { label: 'Manual del sistema', doc: '08_MANUAL_DEL_SISTEMA.md' },
          { label: 'Manual de administración', doc: '09_MANUAL_DE_ADMINISTRACION.md' },
          { label: 'Manual de usuario', doc: '10_MANUAL_DE_USUARIO.md' },
          { label: 'Instalación', doc: 'manuals/MANUAL_INSTALACION.md' },
          { label: 'Administrador', doc: 'manuals/MANUAL_ADMINISTRADOR.md' },
          { label: 'Operador', doc: 'manuals/MANUAL_OPERADOR.md' },
          { label: 'Soporte', doc: 'manuals/MANUAL_SOPORTE.md' }
        ]
      },
      {
        tag: 'Historia',
        tagClass: TAG_CLASSES.flow,
        title: 'Bitácora y evolución',
        description: 'Tareas implementadas, cambios recientes y hoja de ruta técnica.',
        links: [
          { label: 'Tareas de implementación', doc: 'TAREAS_IMPLEMENTACION.md' },
          { label: 'Bitácora de auditoría y prompts SDD', doc: '11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md' },
          { label: 'Plan de mejoras y hoja de ruta', doc: '13_PLAN_DE_MEJORAS_Y_HOJA_DE_RUTA_TECNICA.md' },
          { label: 'Aceptación de entrega', doc: 'ACEPTACION_ENTREGA.md' }
        ]
      }
    ]
  }
];

interface PortalHomeProps {
  onOpenDoc: (docPath: string) => void;
}

const PortalHome: React.FC<PortalHomeProps> = ({ onOpenDoc }) => {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-sky-900 to-sky-700 text-white p-6 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-block text-[10px] uppercase tracking-widest bg-white/10 border border-white/25 rounded-full px-2.5 py-0.5">
              República Bolivariana de Venezuela · VSCC / MPPCI
            </span>
            <h2 className="text-xl sm:text-2xl font-bold mt-2 font-['Space_Grotesk']">
              Portal Documental Institucional · SGDO-VSCC
            </h2>
            <p className="text-xs sm:text-sm text-sky-100 max-w-3xl mt-1">
              Corpus verificable: captura de indicadores SCIC, aprobación RACI por ente, consolidación diaria/semanal/mensual y refrendo criptográfico.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            <span className="px-2 py-1 rounded-full border border-white/30 bg-white/10">Versión 3.5.0</span>
            <span className="px-2 py-1 rounded-full border border-white/30 bg-white/10">Node 22 · React 19</span>
            <span className="px-2 py-1 rounded-full border border-white/30 bg-white/10">SQLite WAL</span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-2">
        <h3 className="text-sm font-bold text-slate-900">Acceso rápido</h3>
        <p className="text-xs text-slate-500">
          Seleccione un documento para abrirlo en el visor integrado; los diagramas HTML y el portal original se abren en pestaña nueva.
        </p>
        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
          <span className="px-2 py-1 rounded-full border border-blue-200 bg-blue-50 text-blue-700">Arquitectura</span>
          <span className="px-2 py-1 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700">Flujo y captura</span>
          <span className="px-2 py-1 rounded-full border border-rose-200 bg-rose-50 text-rose-700">Seguridad</span>
          <span className="px-2 py-1 rounded-full border border-amber-200 bg-amber-50 text-amber-800">Datos</span>
          <span className="px-2 py-1 rounded-full border border-slate-200 bg-slate-100 text-slate-700">Operación</span>
          <span className="px-2 py-1 rounded-full border border-slate-200 bg-slate-100 text-slate-700">Auditoría</span>
        </div>
      </div>

      {PORTAL_SECTIONS.map(section => (
        <section key={section.id} aria-labelledby={`portal-${section.id}`} className="space-y-3">
          <h3 id={`portal-${section.id}`} className="text-base font-bold text-slate-900 font-['Space_Grotesk']">
            {section.title}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {section.cards.map(card => (
              <article
                key={card.title}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col gap-2.5"
              >
                <span className={`self-start text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${card.tagClass}`}>
                  {card.tag}
                </span>
                <h4 className="text-sm font-bold text-slate-900">{card.title}</h4>
                <p className="text-xs text-slate-500">{card.description}</p>
                <ul className="space-y-1 text-xs">
                  {card.links.map(link => (
                    <li key={`${card.title}-${link.label}`} className="flex items-start gap-1.5">
                      <span className="text-slate-400 mt-0.5" aria-hidden="true">•</span>
                      {link.doc ? (
                        <button
                          type="button"
                          onClick={() => onOpenDoc(link.doc!)}
                          className="text-left text-blue-700 hover:text-blue-900 underline underline-offset-2 cursor-pointer"
                        >
                          {link.label}
                        </button>
                      ) : link.tab ? (
                        <a
                          href={encodeDocHref(link.tab)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 hover:text-blue-900 underline underline-offset-2"
                        >
                          {link.label}
                        </a>
                      ) : (
                        <a
                          href="/docs/index.html"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 hover:text-blue-900 underline underline-offset-2"
                        >
                          {link.label}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      ))}

      <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-amber-500 p-4 text-xs text-slate-600">
        <strong>Alcance y límites:</strong> el sistema usa SQLite local mononodo y PWA web; no implementa sincronización multinodo, TWA nativa, MFA real, Passkeys ni PKI/certificado ministerial. La recuperación automática de contraseña está deshabilitada hasta contar con canal OTP seguro.
      </div>
    </div>
  );
};

export const DocsViewer: React.FC = () => {
  const [files, setFiles] = useState<DocFile[]>([]);
  const [activePath, setActivePath] = useState<string>('INDICE_DOCUMENTACION.md');
  const [viewMode, setViewMode] = useState<'portal' | 'doc'>('portal');
  const [docContent, setDocContent] = useState<string>('');
  const [docKind, setDocKind] = useState<DocFile['kind']>('markdown');
  const [listLoading, setListLoading] = useState(true);
  const [docLoading, setDocLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [refreshToken, setRefreshToken] = useState(0);
  const requestSeq = useRef(0);

  useEffect(() => {
    let cancelled = false;
    setListLoading(true);
    setError(null);

    fetch('/api/v1/docs/list', { credentials: 'same-origin' })
      .then(response => response.json())
      .then((data: DocsListResponse) => {
        if (cancelled) return;
        if (!data.success || !Array.isArray(data.files)) {
          setError(data.error || 'No fue posible listar la documentación institucional.');
          setFiles([]);
          return;
        }
        setFiles(data.files);
        if (data.files.length > 0) {
          const preferred = data.files.find(file => file.path === 'INDICE_DOCUMENTACION.md');
          setActivePath(previous =>
            data.files!.some(file => file.path === previous)
              ? previous
              : preferred?.path || data.files![0].path
          );
        }
      })
      .catch(() => {
        if (!cancelled) setError('Error de conexión al listar la documentación.');
      })
      .finally(() => {
        if (!cancelled) setListLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshToken]);

  useEffect(() => {
    if (viewMode !== 'doc' || !activePath) return;
    const seq = ++requestSeq.current;
    setDocLoading(true);
    setError(null);

    fetch(`/api/v1/docs/file?path=${encodeURIComponent(activePath)}`, { credentials: 'same-origin' })
      .then(response => response.json())
      .then((data: DocsFileResponse) => {
        if (seq !== requestSeq.current) return;
        if (!data.success || typeof data.content !== 'string') {
          setError(data.error || 'No fue posible cargar el documento seleccionado.');
          setDocContent('');
          return;
        }
        setDocContent(data.content);
        setDocKind(data.kind || 'markdown');
      })
      .catch(() => {
        if (seq !== requestSeq.current) return;
        setError('Error de conexión al cargar el documento.');
        setDocContent('');
      })
      .finally(() => {
        if (seq === requestSeq.current) setDocLoading(false);
      });
  }, [activePath, refreshToken, viewMode]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      file =>
        file.path.toLowerCase().includes(q) ||
        file.category.toLowerCase().includes(q) ||
        file.name.toLowerCase().includes(q)
    );
  }, [files, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, DocFile[]>();
    for (const file of filteredFiles) {
      const list = map.get(file.category) || [];
      list.push(file);
      map.set(file.category, list);
    }
    return Array.from(map.entries());
  }, [filteredFiles]);

  const activeFile = files.find(file => file.path === activePath) || null;
  const markdownNodes = useMemo(
    () =>
      docKind === 'markdown' && docContent
        ? renderMarkdown(docContent, activePath, target => {
            setActivePath(target);
            setViewMode('doc');
          })
        : [],
    [docContent, docKind, activePath]
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100 text-blue-700">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
              Visor documental integrado · Exclusivo SUPER_ADMIN
            </span>
            <h2 className="text-lg font-bold text-slate-900 font-['Space_Grotesk']">
              Documentación Institucional SGDO-VSCC
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
              Lee el corpus dentro del sistema (Markdown renderizado de forma segura) o abre el portal HTML y los diagramas interactivos en una pestaña nueva.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'doc' && (
            <button
              type="button"
              onClick={() => setViewMode('portal')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setRefreshToken(prev => prev + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Recargar</span>
          </button>
          <a
            href="/docs/index.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Abrir portal HTML</span>
          </a>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {viewMode === 'portal' ? (
        <PortalHome
          onOpenDoc={docPath => {
            setActivePath(docPath);
            setViewMode('doc');
            setError(null);
          }}
        />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-3 self-start">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Folder className="w-4 h-4 text-blue-600" />
              <span>Documentos ({files.length})</span>
            </h3>
            {listLoading && <span className="text-[10px] text-slate-500">Cargando…</span>}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Buscar documento o categoría…"
              aria-label="Buscar documento"
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>
          <div className="max-h-[65vh] overflow-y-auto space-y-3 pr-1">
            {grouped.length === 0 && !listLoading && (
              <p className="text-xs text-slate-500">No se encontraron documentos con el criterio de búsqueda.</p>
            )}
            {grouped.map(([category, list]) => (
              <div key={category} className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  {category}
                </div>
                <ul className="space-y-0.5">
                  {list.map(file => {
                    const isActive = file.path === activePath;
                    return (
                      <li key={file.path}>
                        <button
                          type="button"
                          onClick={() => {
                            setActivePath(file.path);
                            setViewMode('doc');
                            setError(null);
                          }}
                          aria-current={isActive ? 'page' : undefined}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] flex items-center gap-2 cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-blue-600 text-white font-semibold'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                          title={file.path}
                        >
                          <FileText className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                          <span className="truncate">{file.name}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </aside>

        <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                {activeFile?.name || activePath}
              </div>
              <div className="text-[10px] text-slate-500 font-mono truncate">{activePath}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => setViewMode('portal')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Volver</span>
              </button>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 uppercase">
                {docKind}
              </span>
              <a
                href={encodeDocHref(activePath)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Abrir original</span>
              </a>
            </div>
          </div>

          <div className="p-5 max-h-[75vh] overflow-y-auto">
            {docLoading && (
              <p className="text-xs text-slate-500">Cargando documento…</p>
            )}
            {!docLoading && docKind === 'html' && activePath && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-2">
                <p>Este recurso es un documento HTML interactivo (portal o diagrama).</p>
                <a
                  href={encodeDocHref(activePath)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir en pestaña nueva</span>
                </a>
              </div>
            )}
            {!docLoading && docKind === 'markdown' && markdownNodes.length > 0 && (
              <article className="space-y-3">{markdownNodes}</article>
            )}
            {!docLoading && docKind !== 'markdown' && docKind !== 'html' && docContent && (
              <pre className="overflow-x-auto rounded-xl bg-slate-900 text-slate-100 p-3 text-[11px] leading-relaxed whitespace-pre-wrap">
                <code>{docContent}</code>
              </pre>
            )}
            {!docLoading && !docContent && !error && (
              <p className="text-xs text-slate-500">Seleccione un documento del listado.</p>
            )}
          </div>
        </section>
      </div>
      )}
    </div>
  );
};
