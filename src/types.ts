export type SunatConsulta = {
  dni: string | null;
  ruc: string | null;
  razonSocial: string | null;
  nombreDocumento: string | null;
  domicilioFiscal: string | null;
  tipoContribuyente: string | null;
  estado: string | null;
  condicion: string | null;
  nombreComercial: string | null;
  fechaInscripcion: string | null;
  fechaInicioActividades: string | null;
};

export type SearchHit = {
  nroRuc: string;
  numRnd: string;
  razonSocial: string | null;
};

export class SunatError extends Error {
  readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "SunatError";
    this.status = status;
  }
}
