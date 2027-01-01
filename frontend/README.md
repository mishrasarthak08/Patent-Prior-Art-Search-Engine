# Frontend

Next.js 16 (App Router), React 19 and Tailwind 4. The browser talks only to this server: `/api/v1/*`,
`/health` and `/ready` are proxied to the FastAPI backend, which is set by `BACKEND_INTERNAL_URL`
at build time (default `http://127.0.0.1:8000`).

```bash
npm install -g npm@11      # the lockfile is written by npm 11
npm ci
npm run dev                # http://localhost:3000
npm run lint && npm run typecheck && npm run build
npm run gen:api            # regenerate src/lib/api/schema.d.ts from openapi.json
                           # (export openapi.json first: python scripts/export_openapi.py)
BASE_URL=http://127.0.0.1:3000 npx playwright test   # needs a backend in demo mode started with
                                                     # AUTH_RATE_LIMIT=300/minute (many sign-ins from one address)
SCREENSHOTS=1 npx playwright test e2e/responsive.spec.ts   # writes ../docs/screenshots/
```

See the root [README](../README.md) and [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).
