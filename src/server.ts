import { consultarDni, consultarRuc } from "./sunat";
import { SunatError } from "./types";

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Access-Control-Allow-Origin": "*",
    },
  });

async function handleConsulta(
  kind: "dni" | "ruc",
  value: string | undefined,
  options: { sucursales?: boolean } = {},
): Promise<Response> {
  if (!value) {
    return json({ ok: false, error: `Falta el ${kind}` }, 400);
  }

  try {
    const data =
      kind === "dni"
        ? await consultarDni(value)
        : await consultarRuc(value, options);
    return json({ ok: true, data });
  } catch (error) {
    if (error instanceof SunatError) {
      return json({ ok: false, error: error.message }, error.status);
    }
    const message = error instanceof Error ? error.message : "Error interno";
    return json({ ok: false, error: message }, 500);
  }
}

export function startServer(
  port = Number(process.env.PORT ?? 3200),
  hostname = process.env.HOST ?? "0.0.0.0",
) {
  const server = Bun.serve({
    port,
    hostname,
    routes: {
      "/health": () => json({ ok: true }),
      "/api/dni/:dni": {
        GET: (req) => handleConsulta("dni", req.params.dni),
      },
      "/api/ruc/:ruc": {
        GET: (req) => {
          const sucursal = new URL(req.url).searchParams.get("sucursal");
          return handleConsulta("ruc", req.params.ruc, {
            sucursales: sucursal === "1",
          });
        },
      },
    },
    fetch() {
      return json(
        {
          ok: true,
          endpoints: {
            dni: "GET /api/dni/:dni",
            ruc: "GET /api/ruc/:ruc?sucursal=0|1",
            health: "GET /health",
          },
        },
      );
    },
  });

  console.log(`SUNAT API en http://${hostname}:${server.port}`);
  return server;
}
