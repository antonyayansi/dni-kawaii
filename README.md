# sunat-scraper

API local (Bun) para consultar DNI/RUC en el portal público [Consulta RUC](https://e-consultaruc.sunat.gob.pe/cl-ti-itmrconsruc/FrameCriterioBusquedaWeb.jsp).

Devuelve DNI, RUC, razón social y domicilio fiscal cuando SUNAT lo publica.

## Docker

```bash
docker compose up --build -d
curl http://localhost:3200/health
curl http://localhost:3200/api/dni/77021318
```

```bash
docker compose down
```

## Uso local

```bash
bun install
bun test
bun run index.ts serve
```

```bash
curl http://localhost:3200/api/dni/77021318
curl http://localhost:3200/api/ruc/10770213181
```

CLI:

```bash
bun run index.ts dni 77021318
bun run index.ts ruc 10770213181
```

## Flujo

1. `GET FrameCriterioBusquedaWeb.jsp` — cookies de sesión (`ITMRCONSRUCSESSION`, `TS*`).
2. `POST jcrS00Alias` con `accion=consPorTipdoc` y un token aleatorio (el JS `sunatrecaptcha3` no es reCAPTCHA real).
3. `POST jcrS00Alias` con `accion=consPorRuc`, `nroRuc` y `numRnd` del listado.
4. Parseo del `list-group` de la ficha (RUC, DNI, razón social, domicilio, estado).

El domicilio puede venir como `-` (persona natural sin negocio). En ese caso la API lo devuelve `null`.
