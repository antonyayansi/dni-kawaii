import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  generateToken,
  isDetalleHtml,
  isValidDni,
  parseDetalle,
  parseSearchHits,
  parseSucursales,
} from "./parser";

const detalle = readFileSync(join(import.meta.dir, "../fixtures/detalle.html"), "utf8");
const busqueda = readFileSync(join(import.meta.dir, "../fixtures/busqueda.html"), "utf8");
const sucursalesHtml = readFileSync(
  join(import.meta.dir, "../fixtures/sucursales.html"),
  "utf8",
);

describe("parser", () => {
  test("extrae dni, ruc, razon social y domicilio del detalle", () => {
    expect(isDetalleHtml(detalle)).toBe(true);
    expect(parseDetalle(detalle)).toEqual({
      dni: "77021318",
      ruc: "10770213181",
      razonSocial: "AYANSI HUISA ANTONY ELIO",
      nombreDocumento: "AYANSI HUISA, ANTONY ELIO",
      domicilioFiscal: null,
      tipoContribuyente: "PERSONA NATURAL SIN NEGOCIO",
      estado: "ACTIVO",
      condicion: "HABIDO",
      nombreComercial: null,
      fechaInscripcion: "16/01/2020",
      fechaInicioActividades: "16/01/2020",
    });
  });

  test("extrae nroRuc y numRnd de la lista de búsqueda", () => {
    expect(parseSearchHits(busqueda)).toEqual([
      {
        nroRuc: "10770213181",
        numRnd: "-1395423010",
        razonSocial: "AYANSI HUISA ANTONY ELIO",
      },
    ]);
  });

  test("genera token al estilo sunatrecaptcha3", () => {
    const token = generateToken();
    expect(token).toHaveLength(52);
    expect(token).toMatch(/^[a-z0-9]+$/);
  });

  test("valida dni de 8 dígitos", () => {
    expect(isValidDni("77021318")).toBe(true);
    expect(isValidDni("123")).toBe(false);
  });

  test("recorre la tabla de sucursales", () => {
    expect(parseSucursales(sucursalesHtml)).toEqual([
      {
        codigo: "0001",
        tipoEstablecimiento: "SU. SUCURSAL",
        direccion:
          "AV. HUANACAURE MZA. D LOTE. 17 C.P. VALLECITO (SALON MULTIUSO PILLAO MATAO) CUSCO - CUSCO - SAN JERONIMO",
        actividadEconomica: "4741",
      },
      {
        codigo: "0002",
        tipoEstablecimiento: "SU. SUCURSAL",
        direccion: "JR. EJEMPLO 123 - LIMA - LIMA - MIRAFLORES",
        actividadEconomica: "6201",
      },
    ]);
  });

  test("tabla de sucursales vacía", () => {
    expect(parseSucursales("<table><tbody></tbody></table>")).toEqual([]);
  });
});
