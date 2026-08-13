import { consultarDni, consultarRuc } from "./src/sunat";
import { startServer } from "./src/server";

const [command, value] = process.argv.slice(2);

if (command === "dni" && value) {
  const data = await consultarDni(value);
  console.log(JSON.stringify(data, null, 2));
} else if (command === "ruc" && value) {
  const extra = process.argv.slice(4);
  const sucursales = extra.includes("--sucursales") || extra.includes("1");
  const data = await consultarRuc(value, { sucursales });
  console.log(JSON.stringify(data, null, 2));
} else if (!command || command === "serve") {
  startServer();
} else {
  console.log(`Uso:
  bun run index.ts serve
  bun run index.ts dni 77021318
  bun run index.ts ruc 10770213181
  bun run index.ts ruc 20608173201 --sucursales

API:
  GET /api/dni/:dni
  GET /api/ruc/:ruc
  GET /api/ruc/:ruc?sucursal=1
`);
  process.exit(1);
}
