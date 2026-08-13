import type { SearchHit, Sucursal, SunatConsulta } from "./types";

const EMPTY = new Set(["", "-", "NINGUNO"]);

export function generateToken(length = 52): string {
  let token = "";
  while (token.length < length) {
    token += Math.random().toString(36).slice(2);
  }
  return token.slice(0, length);
}

export function isValidDni(dni: string): boolean {
  return /^\d{8}$/.test(dni);
}

export function isValidRuc(ruc: string): boolean {
  return /^\d{11}$/.test(ruc);
}

export function cleanText(html: string): string {
  return decodeEntities(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|h4|td|tr|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n+/g, "\n")
    .trim();
}

export function normalizeValue(value: string | null | undefined): string | null {
  if (value == null) return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (EMPTY.has(text.toUpperCase())) return null;
  return text;
}

export function isDetalleHtml(html: string): boolean {
  const text = decodeEntities(html);
  return /N[uú]mero de RUC:/i.test(text) && /list-group-item/i.test(html);
}

export function isNotFoundHtml(html: string): boolean {
  const text = decodeEntities(html);
  return /no existe ficha ruc/i.test(text) || /no se encontr[oó]/i.test(text);
}

export function parseSearchHits(html: string): SearchHit[] {
  const numRnd =
    html.match(/name=["']numRnd["'][^>]*value=["']([^"']*)["']/i)?.[1] ??
    html.match(/value=["']([^"']*)["'][^>]*name=["']numRnd["']/i)?.[1] ??
    html.match(/numRnd\.value\s*=\s*['"]([^'"]+)['"]/i)?.[1] ??
    null;

  if (!numRnd) return [];

  const rucs = new Map<string, string | null>();

  const add = (ruc: string | undefined, razonSocial?: string | null) => {
    if (!ruc || !/^\d{11}$/.test(ruc)) return;
    rucs.set(ruc, rucs.get(ruc) ?? normalizeValue(razonSocial) ?? null);
  };

  for (const match of html.matchAll(/data-ruc=["'](\d{11})["']([\s\S]*?)<\/a>/gi)) {
    const block = match[2] ?? "";
    const headings = [...block.matchAll(/<h4[^>]*>([\s\S]*?)<\/h4>/gi)].map((m) =>
      cleanText(m[1] ?? ""),
    );
    const razon = headings.find((h) => h && !/^RUC:/i.test(h)) ?? null;
    add(match[1], razon);
  }

  for (const match of html.matchAll(/nroRuc\.value\s*=\s*['"](\d{11})['"]/gi)) {
    add(match[1]);
  }
  for (const match of html.matchAll(/setNroRuc\(\s*['"](\d{11})['"]/gi)) {
    add(match[1]);
  }
  for (const match of html.matchAll(/name=["']nroRuc["'][^>]*value=["'](\d{11})["']/gi)) {
    add(match[1]);
  }
  for (const match of html.matchAll(/RUC:\s*(\d{11})/gi)) {
    add(match[1]);
  }
  for (const match of html.matchAll(/(\d{11})\s*-\s*([^<]{3,120})/g)) {
    add(match[1], match[2]);
  }

  return [...rucs.entries()].map(([nroRuc, razonSocial]) => ({
    nroRuc,
    numRnd,
    razonSocial,
  }));
}

export function parseDetalle(html: string): SunatConsulta {
  const fields = parseListGroup(html);
  const rucLine = fields["Número de RUC:"] ?? fields["RUC:"] ?? "";
  const { ruc, razonSocial } = splitRucRazonSocial(rucLine);
  const documento = parseDocumento(fields["Tipo de Documento:"] ?? "");

  return {
    dni: documento.dni,
    ruc,
    razonSocial,
    nombreDocumento: documento.nombre,
    domicilioFiscal: normalizeValue(
      fields["Domicilio Fiscal:"] ?? fields["Dirección del Domicilio Fiscal:"],
    ),
    tipoContribuyente: normalizeValue(fields["Tipo Contribuyente:"]),
    estado: normalizeValue(fields["Estado del Contribuyente:"] ?? fields["Estado:"]),
    condicion: normalizeValue(
      fields["Condición del Contribuyente:"] ?? fields["Condición:"],
    ),
    nombreComercial: normalizeValue(fields["Nombre Comercial:"]),
    fechaInscripcion: normalizeValue(fields["Fecha de Inscripción:"]),
    fechaInicioActividades: normalizeValue(fields["Fecha de Inicio de Actividades:"]),
  };
}

export function parseSucursales(html: string): Sucursal[] {
  const tbody = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] ?? html;
  const sucursales: Sucursal[] = [];

  for (const row of tbody.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...(row[1] ?? "").matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) =>
      normalizeValue(cleanText(cell[1] ?? "")),
    );
    if (cells.length < 3) continue;
    sucursales.push({
      codigo: cells[0] ?? null,
      tipoEstablecimiento: cells[1] ?? null,
      direccion: cells[2] ?? null,
      actividadEconomica: cells[3] ?? null,
    });
  }

  return sucursales;
}

function parseListGroup(html: string): Record<string, string> {
  const fields: Record<string, string> = {};
  const chunks = html.split(/<div class="list-group-item[^"]*">/i).slice(1);

  for (const chunk of chunks) {
    const headings = [...chunk.matchAll(/<h4[^>]*>([\s\S]*?)<\/h4>/gi)].map((m) =>
      cleanText(m[1] ?? ""),
    );
    const texts = [...chunk.matchAll(/<p[^>]*list-group-item-text[^>]*>([\s\S]*?)<\/p>/gi)].map(
      (m) => cleanText(m[1] ?? ""),
    );
    const cells = [...chunk.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
      cleanText(m[1] ?? ""),
    );

    if (headings.length >= 2 && texts.length === 0 && cells.length === 0) {
      fields[headings[0] ?? ""] = headings[1] ?? "";
      continue;
    }

    for (let i = 0; i < headings.length; i++) {
      const label = headings[i];
      if (!label) continue;
      if (texts[i] != null) {
        fields[label] = texts[i] ?? "";
      } else if (cells.length > 0 && i === headings.length - 1) {
        fields[label] = cells.filter(Boolean).join("\n");
      }
    }
  }

  return fields;
}

function splitRucRazonSocial(line: string): {
  ruc: string | null;
  razonSocial: string | null;
} {
  const match = line.match(/^(\d{11})\s*-\s*(.+)$/);
  if (!match) {
    return { ruc: normalizeValue(line), razonSocial: null };
  }
  return {
    ruc: match[1] ?? null,
    razonSocial: normalizeValue(match[2]),
  };
}

function parseDocumento(text: string): { dni: string | null; nombre: string | null } {
  const match = text.match(/DNI\s+(\d{8})(?:\s*-\s*(.+))?/i);
  if (!match) {
    return { dni: null, nombre: normalizeValue(text) };
  }
  return {
    dni: match[1] ?? null,
    nombre: normalizeValue(match[2]),
  };
}

function decodeEntities(html: string): string {
  return html
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&oacute;/gi, "ó")
    .replace(/&Oacute;/gi, "Ó")
    .replace(/&aacute;/gi, "á")
    .replace(/&eacute;/gi, "é")
    .replace(/&iacute;/gi, "í")
    .replace(/&uacute;/gi, "ú")
    .replace(/&ntilde;/gi, "ñ")
    .replace(/&Ntilde;/gi, "Ñ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
