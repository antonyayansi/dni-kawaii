import { consultarDni, consultarRuc } from "./src/sunat";
import { startServer } from "./src/server";

const [command, value] = process.argv.slice(2);

if (command === "dni" && value) {
  const data = await consultarDni(value);
  console.log(JSON.stringify(data, null, 2));
} else if (command === "ruc" && value) {
  const data = await consultarRuc(value);
  console.log(JSON.stringify(data, null, 2));
} else if (!command || command === "serve") {
  startServer();
} else {
  console.log(`Uso:
  bun run index.ts serve
  bun run index.ts dni 77021318
  bun run index.ts ruc 10770213181

API:
  GET /api/dni/:dni
  GET /api/ruc/:ruc
`);
  process.exit(1);
}
