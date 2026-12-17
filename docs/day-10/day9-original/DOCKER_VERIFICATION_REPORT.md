# Docker verification · MADEASI V1.0

**17 December 2026 · Local Compose verification passed**

Docker Desktop was stopped when checked. After starting it, the local `desktop-linux` engine reported 29.10.2, Compose v5.8.1, 12 CPUs and 7.522 GiB. Only `hello-world` was cached initially. Public images and build dependencies were downloaded for local use. No application was published.

## Isolation and configuration

- Checked TCP listeners before startup. Ports 5173 and 8080 were free. The Windows PostgreSQL listener on 5432 was left alone. No host port was needed for PostgreSQL or FastAPI.
- Project `mqday9-f62ac9bd` had no containers, matching networks or volumes at preflight. Compose created `mqday9-f62ac9bd_default` and `mqday9-f62ac9bd_postgres_data`. The four service names were confirmed on that network after recovery.
- `docker compose config --quiet` passed. The resolved JDBC address used `postgres:5432/mq_d9_ui_f62ac9bd`. The API uses `http://ai-service:8000`, 1,500 ms connect and 3,000 ms read timeouts. The browser uses `/api` and both loopback origins on 5173 were configured. Secrets were supplied in process environments.
- The backend regression database `mq_d9_reg_f62ac9bd` was cloned from the empty initialized UI database before the API started. Neither the original database nor any existing volume was used for testing.

## Images and checks

| Service | Image or build | Observed result |
| --- | --- | --- |
| PostgreSQL | Official `postgres:17-alpine` pulled, 17.12 | TCP ready, 14 tables, 95 constraints, 41 indexes |
| AI | Python 3.12.16 slim, FastAPI 0.168.1, Pydantic 2.14.4 | UID 10001, health returned HTTP 200 and `ok` from the backend container |
| Spring Boot | Maven 3.9 / Temurin 25 build, Temurin 25 JRE | UID 10001, Hikari connected as `mq_runtime`, Hibernate validation passed. Actuator returned `UP` from Nginx. Spring startup took 10.512 s initially and 11.264 s on the first restart. |
| React | Node 24 Alpine, `npm ci`, Vite, Nginx 1.27.5 | 2,209 modules built. `nginx -t` passed. SPA root, login and dashboard deep link returned 200. Anonymous `/api/v1/auth/me` returned JSON 401. Bare `/api` returned 404. |

The backend resolved both database and AI hostnames. The frontend reached `backend:8080` by service name. Only `127.0.0.1:5173` and `127.0.0.1:8080` were published. All four health checks passed after the Nginx correction.

## Database and restart evidence

Entrypoint logs showed `01_madeasi_core_schema.sql`, `02_active_appointment_slot_index.sql` and `03_runtime_role.sql` in order. The schema already creates the unique active-slot index. Both initialization and an explicit replay of step 02 safely skipped the existing index. The catalog showed 14 primary keys, 33 foreign keys, 14 unique and 34 check constraints. The partial index covers hospital, doctor, date and time for non-null slots excluding cancelled appointments. The two-transaction regression recorded SQLSTATE 23505 on this index with one committed appointment.

The browser runner stopped the frontend and API, restarted PostgreSQL and FastAPI, then restored the API and frontend in health order. PostgreSQL reported that it skipped initialization. Checksums of all appointment and triage rows and the four-user count matched across restart. The initial run recovered in 45.36 s including Docker polling, with three appointments and 26 assessments. The original doctor's session could read the queue, the patient could log in again and a new assessment reached FastAPI.

The final run after the booking fix recovered in **41.74 seconds**. All 28 appointment rows (three lifecycle visits and 25 timing fixtures), 26 assessments and four accounts persisted. The active queue again returned 16 visits after restart.

## Corrected during verification

Nginx passed syntax validation but returned 500 with an internal redirect cycle. Its replacement server configuration had no document root pointing at the copied build. Setting `/usr/share/nginx/html` fixed both root and client-side routing. The backend image has neither curl nor wget. Its health check uses Bash to read the actuator HTTP status. PostgreSQL readiness uses TCP to avoid accepting the temporary initialization socket.

## Repeating on Docker Desktop

Use a fresh PowerShell process at the repository root with Chrome and Node 24. Make Playwright and bcryptjs resolvable by Node for the E2E step. The Day 8 test guide describes these optional dependencies. Use a dedicated shell so inherited project secrets do not take precedence over test settings. Never print the expanded Compose configuration.

```powershell
$env:DOCKER_CONTEXT = 'desktop-linux'
$id = [guid]::NewGuid().ToString('N').Substring(0,12)
$env:COMPOSE_PROJECT_NAME = "mqday9-$id"
$env:POSTGRES_DB = "mq_d9_ui_$id"
$env:POSTGRES_USER = 'mq_init'
$env:DB_USERNAME = 'mq_runtime'
$env:DB_URL = "jdbc:postgresql://postgres:5432/$env:POSTGRES_DB"
$env:AI_SERVICE_URL = 'http://ai-service:8000'
$env:VITE_API_BASE_URL = '/api'
$env:APP_CORS_ALLOWED_ORIGINS = 'http://127.0.0.1:5173,http://localhost:5173'
foreach ($key in 'DB_PASSWORD','POSTGRES_PASSWORD','JWT_SECRET') {
    $value = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
    [Environment]::SetEnvironmentVariable($key,$value,'Process')
}
if (Get-NetTCPConnection -State Listen -LocalPort 5173,8080 -ErrorAction SilentlyContinue) { throw 'Port in use' }
docker compose -f docker-compose.yml config --quiet
if ($LASTEXITCODE) { throw 'Invalid Compose configuration' }
if ((docker volume ls -q --filter "name=$env:COMPOSE_PROJECT_NAME") -or
    (docker network ls -q --filter "name=$env:COMPOSE_PROJECT_NAME") -or
    (docker compose -f docker-compose.yml ps -aq)) { throw 'Project already in use' }
docker compose -f docker-compose.yml up -d --build --wait --wait-timeout 180
if ($LASTEXITCODE) { throw 'Check container health' }
$env:E2E_PROJECT = $env:COMPOSE_PROJECT_NAME
$env:E2E_DB = $env:POSTGRES_DB
node frontend/e2e/day8.cjs
```

The runner selects [the Day 9 checks](frontend/e2e/day9.cjs) when `E2E_PROJECT` is set. It requires the matching local project, published UI, volume and empty fixture database. It restarts the four test containers and replaces Day 9 screenshots. For the Maven suite, clone the empty database **before starting the backend** as described above, build `docker build --target build -t "$env:COMPOSE_PROJECT_NAME-tests" backend` and run `mvn -B test` in that image on the project network with the regression JDBC URL, application credentials and test JWT key passed by environment name. The runtime image build skips tests.

After confirming fixture cleanup, run `docker compose -f docker-compose.yml down` in the same test shell to remove only the project containers and network. Leave the named volume in place. Close the dedicated shell. Never reuse a verification project for real data.
