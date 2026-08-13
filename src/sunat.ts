import { mkdirSync, writeFileSync } from "node:fs";
import { CookieJar } from "./cookies";
import {
  generateToken,
  isDetalleHtml,
  isNotFoundHtml,
  isValidDni,
  isValidRuc,
  parseDetalle,
  parseSearchHits,
  parseSucursales,
} from "./parser";
import { SunatError, type SunatConsulta } from "./types";

const BASE = "https://e-consultaruc.sunat.gob.pe/cl-ti-itmrconsruc";
const SEARCH_URL = `${BASE}/FrameCriterioBusquedaWeb.jsp`;
const POST_URL = `${BASE}/jcrS00Alias`;
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36";

const COMMON_HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "es-PE,es;q=0.9,en;q=0.8",
  Connection: "keep-alive",
  "User-Agent": USER_AGENT,
  "Upgrade-Insecure-Requests": "1",
};

export async function consultarDni(dni: string): Promise<SunatConsulta> {
  if (!isValidDni(dni)) {
    throw new SunatError("DNI inválido: debe tener 8 dígitos", 400);
  }

  const session = await openSession();
  const token = generateToken();
  const searchHtml = await session.post(POST_URL, {
    accion: "consPorTipdoc",
    razSoc: "",
    nroRuc: "",
    nrodoc: dni,
    token,
    contexto: "ti-it",
    modo: "1",
    search1: "",
    rbtnTipo: "2",
    tipdoc: "1",
    search2: dni,
    search3: "",
    codigo: "",
  }, SEARCH_URL);

  if (isNotFoundHtml(searchHtml)) {
    throw new SunatError(`No hay ficha RUC para el DNI ${dni}`, 404);
  }

  if (isDetalleHtml(searchHtml)) {
    return ensureMatch(parseDetalle(searchHtml), { dni });
  }

  const hits = parseSearchHits(searchHtml);
  const hit = hits[0];
  if (!hit) {
    dumpHtml("search-dni", searchHtml);
    throw new SunatError(unparseableMessage(searchHtml, "DNI"), 404);
  }

  const detalleHtml = await session.post(POST_URL, {
    accion: "consPorRuc",
    actReturn: "1",
    nroRuc: hit.nroRuc,
    numRnd: hit.numRnd,
    modo: "1",
  }, POST_URL);

  if (!isDetalleHtml(detalleHtml)) {
    dumpHtml("detalle-dni", detalleHtml);
    throw new SunatError("No se pudo leer la ficha detallada del RUC", 502);
  }

  return ensureMatch(parseDetalle(detalleHtml), { dni, ruc: hit.nroRuc });
}

export async function consultarRuc(
  ruc: string,
  options: { sucursales?: boolean } = {},
): Promise<SunatConsulta> {
  if (!isValidRuc(ruc)) {
    throw new SunatError("RUC inválido: debe tener 11 dígitos", 400);
  }

  const session = await openSession();
  const token = generateToken();
  const html = await session.post(POST_URL, {
    accion: "consPorRuc",
    razSoc: "",
    nroRuc: ruc,
    nrodoc: "",
    token,
    contexto: "ti-it",
    modo: "1",
    search1: ruc,
    rbtnTipo: "1",
    tipdoc: "1",
    search2: "",
    search3: "",
    codigo: "",
  }, SEARCH_URL);

  if (isNotFoundHtml(html)) {
    throw new SunatError(`No hay ficha RUC para ${ruc}`, 404);
  }

  let data: SunatConsulta;
  if (isDetalleHtml(html)) {
    data = ensureMatch(parseDetalle(html), { ruc });
  } else {
    const hits = parseSearchHits(html);
    const hit = hits.find((item) => item.nroRuc === ruc) ?? hits[0];
    if (!hit) {
      throw new SunatError("SUNAT no devolvió la ficha de ese RUC", 404);
    }

    const detalleHtml = await session.post(POST_URL, {
      accion: "consPorRuc",
      actReturn: "1",
      nroRuc: hit.nroRuc,
      numRnd: hit.numRnd,
      modo: "1",
    }, POST_URL);

    if (!isDetalleHtml(detalleHtml)) {
      throw new SunatError("No se pudo leer la ficha detallada del RUC", 502);
    }

    data = ensureMatch(parseDetalle(detalleHtml), { ruc: hit.nroRuc });
  }

  if (options.sucursales) {
    data.sucursales = await fetchSucursales(session, data);
  }

  return data;
}

async function fetchSucursales(
  session: SunatSession,
  data: SunatConsulta,
): Promise<ReturnType<typeof parseSucursales>> {
  const nroRuc = data.ruc;
  if (!nroRuc) {
    throw new SunatError("No hay RUC para consultar sucursales", 502);
  }

  const html = await session.post(POST_URL, {
    accion: "getLocAnex",
    contexto: "ti-it",
    modo: "1",
    nroRuc,
    desRuc: data.razonSocial ?? "",
  }, POST_URL);

  const sucursales = parseSucursales(html);
  if (sucursales.length === 0 && /request rejected|criterios de la b|btnAceptar/i.test(html)) {
    dumpHtml("sucursales", html);
    throw new SunatError("SUNAT no devolvió la tabla de sucursales", 502);
  }
  return sucursales;
}

async function openSession(): Promise<SunatSession> {
  const session = new SunatSession();
  const html = await session.get(SEARCH_URL, `${BASE}/jcrS00Alias`);
  if (/request rejected/i.test(html) || html.length < 500) {
    throw new SunatError("SUNAT rechazó la sesión (WAF). Reintenta en unos segundos.", 503);
  }
  return session;
}

function ensureMatch(
  data: SunatConsulta,
  expected: { dni?: string; ruc?: string },
): SunatConsulta {
  if (expected.dni && data.dni && data.dni !== expected.dni) {
    throw new SunatError("El DNI de la ficha no coincide con la consulta", 502);
  }
  if (expected.ruc && data.ruc && data.ruc !== expected.ruc) {
    throw new SunatError("El RUC de la ficha no coincide con la consulta", 502);
  }
  if (!data.ruc && expected.ruc) data.ruc = expected.ruc;
  if (!data.dni && expected.dni) data.dni = expected.dni;
  return data;
}

class SunatSession {
  private readonly cookies = new CookieJar();

  get(url: string, referer?: string) {
    return this.request(url, { method: "GET" }, referer);
  }

  post(url: string, body: Record<string, string>, referer: string) {
    return this.request(
      url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Origin: "https://e-consultaruc.sunat.gob.pe",
        },
        body: new URLSearchParams(body).toString(),
      },
      referer,
    );
  }

  private async request(
    url: string,
    init: RequestInit,
    referer?: string,
  ): Promise<string> {
    let current = url;
    let options: RequestInit = { ...init, redirect: "manual" };

    for (let i = 0; i < 6; i++) {
      const headers = new Headers(options.headers);
      for (const [key, value] of Object.entries(COMMON_HEADERS)) {
        if (!headers.has(key)) headers.set(key, value);
      }
      if (referer) headers.set("Referer", referer);
      const cookie = this.cookies.header();
      if (cookie) headers.set("Cookie", cookie);

      const response = await fetch(current, { ...options, headers });
      this.cookies.apply(response);

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) break;
        referer = current;
        current = new URL(location, current).toString();
        options = { method: "GET", redirect: "manual" };
        continue;
      }

      const buffer = await response.arrayBuffer();
      const charset = charsetOf(response) ?? "iso-8859-1";
      const html = new TextDecoder(charset === "iso-8859-1" ? "latin1" : charset).decode(
        buffer,
      );

      if (response.status >= 400) {
        throw new SunatError(`SUNAT respondió HTTP ${response.status}`, response.status);
      }
      if (/request rejected/i.test(html)) {
        throw new SunatError("SUNAT rechazó la petición (WAF)", 503);
      }
      return html;
    }

    throw new SunatError("Demasiadas redirecciones en el portal SUNAT", 502);
  }
}

function charsetOf(response: Response): string | null {
  const contentType = response.headers.get("content-type") ?? "";
  return contentType.match(/charset=([^;]+)/i)?.[1]?.trim().toLowerCase() ?? null;
}

function dumpHtml(name: string, html: string) {
  try {
    const dir = `${import.meta.dir}/../debug`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/${name}.html`, html);
  } catch {
    // ignore debug IO errors
  }
}

function unparseableMessage(html: string, kind: string): string {
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const snippet = text.slice(0, 240);
  if (/criterios de la b/i.test(html) || /btnAceptar/i.test(html)) {
    return `SUNAT devolvió el formulario de búsqueda otra vez (${kind}). Suele ser sesión o token.`;
  }
  if (snippet) {
    return `SUNAT no devolvió resultados parseables para ese ${kind}. Página: ${snippet}`;
  }
  return `SUNAT no devolvió resultados parseables para ese ${kind}`;
}
