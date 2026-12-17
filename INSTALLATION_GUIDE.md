# MADEASI V1.0.0 · Windows local installation

Use Docker Desktop with Linux containers and Compose. The verified machine ran Engine 29.10.2, Compose 5.8.1 and WSL 2, with 12 CPUs and 7.522 GiB assigned to Docker. These are observations, not minimum requirements. Public registries are needed on cache misses. No Git checkout, host database, host Maven repository, host Python or host Java is required to run the packaged stack.

## A. Launch a local sandbox

Extract the ZIP to a clean directory. Open a **new** PowerShell process in the directory containing `docker-compose.yml`. Use fresh credentials for the sandbox. Do not copy an existing project environment. The following commands keep values in that shell, override inherited database settings and avoid printing rendered secrets.

```powershell
$env:DOCKER_CONTEXT='desktop-linux'
docker info --format '{{.ServerVersion}}'
docker compose version
if (netstat -ano -p tcp | Select-String ':(5173|8080)\s+.*LISTENING') { throw 'Choose a machine with free demo ports' }
$id=[guid]::NewGuid().ToString('N').Substring(0,12)
$env:COMPOSE_PROJECT_NAME="madeasi-$id"
$env:POSTGRES_DB="mq_demo_$id"
$env:POSTGRES_USER='mq_init'
$env:DB_USERNAME='mq_runtime'
$env:DB_URL="jdbc:postgresql://postgres:5432/$env:POSTGRES_DB"
$env:AI_SERVICE_URL='http://ai-service:8000'
$env:VITE_API_BASE_URL='/api'
$env:APP_CORS_ALLOWED_ORIGINS='http://127.0.0.1:5173,http://localhost:5173'
foreach ($key in 'DB_PASSWORD','POSTGRES_PASSWORD','JWT_SECRET') {
  [Environment]::SetEnvironmentVariable($key,([guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N')),'Process')
}
if (docker volume ls -q --filter "name=$env:COMPOSE_PROJECT_NAME") { throw 'Volume name collision' }
docker compose config --quiet
if ($LASTEXITCODE) { throw 'Invalid configuration' }
docker compose up --build -d --wait --wait-timeout 180
if ($LASTEXITCODE) { throw 'Inspect health before continuing' }
docker compose ps
curl.exe -fsS http://127.0.0.1:8080/actuator/health
```

Open [the local site](http://127.0.0.1:5173). Nginx listens on 8081 inside its container. Only 5173 and 8080 are published, both on IPv4 loopback. FastAPI and PostgreSQL use internal service DNS. New volumes initialize in SQL order 01, 02, 03. A fresh demo starts empty. Self-registration creates a patient. Use procedure B for a full staffed walkthrough.

Stop only this sandbox in its original shell with `docker compose down`. It retains the named volume. Closing the shell discards generated credentials. For a reusable demo, supply and retain the same generated values securely, or use an untracked `.env` based on `.env.example`. Process variables take precedence over that file. Always keep initializer and application roles distinct. Never point these rehearsals at real records.

## B. Prepare an isolated verification run

Use a separate installation from A, with ports free. Run Node 24, locally installed Chrome and the following verification-only dependencies. Day 10 used existing Playwright 1.62.1 and bcryptjs 2.4.3. No browser binary is included. Skip the npm install if these packages already resolve.

```powershell
npm.cmd install --prefix .verification-logs/qa --no-save --ignore-scripts --no-audit playwright@1.62.1 bcryptjs@2.4.3
$env:NODE_PATH=(Resolve-Path .verification-logs/qa/node_modules).Path
$env:DOCKER_CONTEXT='desktop-linux'
$id=[guid]::NewGuid().ToString('N').Substring(0,12)
```

### Replay Day 9 on the current build

In the same shell, run the following sequence once. It uses a fresh project and two databases, checks the four browser roles, performs the short timing run and restarts all four test containers. The Day 9 screenshots and Maven summary from this run stay under `.verification-logs/$env:E2E_PROJECT/screenshots` and `.verification-logs/clean-$env:E2E_PROJECT/maven.txt`. The original evidence stays intact.

```powershell
$env:E2E_PROJECT="mqday9-$id"
$env:E2E_DB="mq_d9_ui_$id"
foreach ($step in 'install','start') {
  node verification/local.cjs $step
  if ($LASTEXITCODE) { throw "Day 9 $step failed" }
}
node frontend/e2e/day8.cjs
if ($LASTEXITCODE) { throw 'Day 9 browser or recovery check failed' }
node verification/security.cjs
if ($LASTEXITCODE) { throw 'Access checks failed' }
node verification/local.cjs verify-clean
if ($LASTEXITCODE) { throw 'Inspect the isolated databases before proceeding' }
```

Skip the Day 10 sequence below for this run. Continue with the [additional suites and shutdown](#additional-suites-and-shutdown).

### Reproduce Day 10

Use the preparation commands from section B with a fresh identifier and free demo ports.

```powershell
$env:E2E_PROJECT="mqday10-$id"
$env:E2E_DB="mq_d10_ui_$id"
node verification/local.cjs install
if ($LASTEXITCODE) { throw 'Installation or regression failed' }
node verification/local.cjs start
if ($LASTEXITCODE) { throw 'Readiness failed' }
node verification/recovery.cjs
node verification/performance.cjs sustained
node verification/security.cjs
```

Run each step individually. Stop on a nonzero exit. The harness stages an allowlisted build tree in `.verification-logs/clean-<id>`, checks collisions, generates secrets, builds images, starts a new database, clones the empty UI schema for Maven, then starts the app. It records no plaintext credential file. Scripts recover test connection settings in memory from the named local containers. A Docker administrator can inspect these settings. Keep raw logs private.

Complete the [restore and rollback check](ROLLBACK_GUIDE.md) with a known prior local image, then run `node frontend/e2e/day8.cjs` as described in the [demo guide](DEMO_GUIDE.md). Run `node verification/local.cjs verify-clean` to check the UI and Maven databases. The restored copy intentionally retains its synthetic rows. Scripts expect empty fixture tables and must run serially. If interrupted, use a new project identifier and retain the interrupted volume for inspection.

The sustained workload runs the 450-request comparison, then 25 users for five minutes. Omit `sustained` for the earlier 5/10/25 schedule. Maven summaries go to `docs/day-10/<project>/` and timing data to `docs/day-10/<project>-<mode>/`. Run from a clean extraction to preserve previous evidence. See the [diagnostic comparison](PERFORMANCE_TEST_REPORT.md#isolating-the-delay) for the separate instrumented run.

### Additional suites and shutdown

```powershell
docker run --rm --network none -v "${PWD}/ai-service/tests:/app/tests:ro" "$env:E2E_PROJECT-ai-service" python -B -m unittest discover -s tests -v
Push-Location frontend
npm.cmd ci
npm.cmd run lint
npm.cmd exec --yes --ignore-scripts --package=eslint@10.10.0 -- eslint --config ../verification/eslint.config.mjs src tests e2e vite.config.js
node --test tests/*.test.mjs
npm.cmd run build
Pop-Location
```

To stop just the isolated verification project, use the following in its own shell. This leaves its network and volume in place.

```powershell
if ($env:E2E_PROJECT -notmatch '^mqday(9|10)-[a-f0-9]{8,16}$') { throw 'Invalid test project' }
docker stop "$env:E2E_PROJECT-frontend-1" "$env:E2E_PROJECT-backend-1" "$env:E2E_PROJECT-ai-service-1" "$env:E2E_PROJECT-postgres-1"
```

For a startup failure, check `docker ps -a` and the affected health probe. A running container may still be starting. For Nginx, run `docker exec "$env:E2E_PROJECT-frontend-1" nginx -t`. Existing database volumes do not reapply initialization or password changes. Use another fresh project rather than clearing an existing volume. This package is for loopback demonstrations only.

## C. Verify the source package

Keep the supplied SHA-256 sidecar with the ZIP. From the directory containing both files, check the digest before extraction.

```powershell
$zip='MADEASI-V1.0.0-local.zip'
$expected=((Get-Content -Raw "$zip.sha256") -split '\s+')[0]
if ((Get-FileHash -Algorithm SHA256 $zip).Hash -ne $expected) { throw 'Package digest mismatch' }
```

To rebuild from a reviewed source tree, run `./verification/package.ps1` from PowerShell. The script selects source, documentation, evidence, test scripts and blank environment templates. It checks every entry against the local file hash and creates the ZIP and sidecar in `release/`. Use a new `-Name` to keep a previous archive. File timestamps are preserved, so different extractions can produce different ZIP hashes. Verify the checksum for the exact archive being used.
