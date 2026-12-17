# Security verification · MADEASI V1.0

**17 December 2026 · Local functional controls passed within the tested scope**

The tests used synthetic records in a fresh Compose project. [The browser suite](frontend/e2e/day8.cjs) signed in through the rendered forms. Its [Docker checks](frontend/e2e/day9.cjs) used the same loopback Nginx origin. The fixture setup created one BCrypt-protected system administrator and one audit row in an empty database, then proved the API served that database by logging in. Public registration rules stayed enabled.

| Control | Observed result |
| --- | --- |
| Identity | Anonymous and malformed bearer identity requests returned 401. An incorrect password returned 401. The patient identity response omitted password and password hash. |
| Role enforcement | Patients and doctors received 403 from the audit action API. A patient received 403 on the doctor queue. Each of the four roles saw a restricted page for another role and returned to its own dashboard. |
| Privileged registration | Public signup returned 400 for doctor, hospital administrator, lab staff and system administrator. System administrator provisioning of the two demonstration staff accounts succeeded. |
| Access boundaries | The [access suite](verification/security.cjs) verified denials for a second patient, an unrelated hospital administrator and unauthorized administrative writes. Only the system administrator could filter audit logs by action. A hospital administrator could read their own actor history. |
| Disabled account | After deactivation, both the doctor's existing token and a new login returned 401. The administrator reactivated the doctor. |
| Sessions | Reload retained the patient session. Sign-out followed by a protected route redirected to login for each role. |
| CORS | Preflight for the configured 127.0.0.1 UI origin returned 200 and the exact origin. A disallowed Origin header returned 403 with no allow-origin header. |
| Storage | All four password fields matched the BCrypt prefix. Spring used the separate `mq_runtime` role without superuser, database creation or role creation privileges. |
| Exposure | Only the loopback UI and API ports were published. Anonymous actuator health returned 200 and actuator environment access returned 401. Java and FastAPI ran as UID 10001. |
| Browser protections | Login HTML included `nosniff`, frame denial, `no-referrer` and a policy restricting frame ancestors, base URI and objects. The Nginx response hid its version. |

## Day 10 review

The [privacy check](docs/day-10/mqday10-1455392be987/privacy.txt) inspected 507 items and found zero flags. It excluded 2,573 tracked Maven cache entries. The [runtime check](docs/day-10/mqday10-1455392be987/runtime.txt) verified all four non-root service users, loopback-only publishing, protected identity and actuator routes, the restricted database role and grants on the restored copy. The [package script](verification/package.ps1) separately checks selected text for credential patterns before adding it to the ZIP.

The [current access checks](docs/day-10/mqday10-1455392be987/security.txt) ran through Nginx. The [test cases](verification/security.cjs) cover denial on both queue and count endpoints for a different doctor or hospital, patient denial, anonymous availability denial and authenticated availability. The shared service checks doctor role and ownership together. Account deactivation still takes effect through the current database lookup. JWT claims live only for the request. The filter checks signature, subject, expiration and enabled status before creating the security context.

The earlier [image inventory](docs/day-10/images.json) records Docker Scout 1.28.0 and the sequence of filtered findings. The saved release SARIF files for [Spring](docs/day-10/scout-backend.sarif), [Nginx](docs/day-10/scout-frontend.sarif), [FastAPI](docs/day-10/scout-ai-service.sarif), [PostgreSQL](docs/day-10/scout-postgres.sarif) and [npm](docs/day-10/scout-npm.sarif) each contain zero results. The saved files do not establish complete coverage or current advisory status. The release still requires current independent scanning before external use.

The [offline comparison](verification/compare-runtime.ps1) matched every filesystem layer for the frontend (4/4), AI service (9/9) and PostgreSQL (1/1). The first two backend layers matched. The application JAR layer changed. [All 89 nested Java libraries](docs/day-10/mqday10-1455392be987/libraries.txt) matched the previous build by filename and SHA-256. See the [image IDs and counts](docs/day-10/mqday10-1455392be987/images.json), [Python versions](docs/day-10/python-final.txt) and [npm lockfile](frontend/package-lock.json). No new advisory lookup was performed for this comparison.

The code review identified boundaries for the demonstration. Lab staff permissions in [AccessControlService](backend/src/main/java/com/mediqueue/security/AccessControlService.java) and the [report controller](backend/src/main/java/com/mediqueue/controller/DiagnosticReportController.java) lack a per-lab assignment check on some operations. Keep lab users outside the demonstration. The application database account has broad table DML including audit rows. The seeded audit event proves retrieval only. Establish least privilege and tamper-resistant retention before real use. The first privileged account also needs a reviewed provisioning process. No privileged credentials are distributed with the demo.

## Changes and limitations

- Build contexts now allow only required project inputs. The frontend previously copied the entire working directory, including any local dependencies and environment files. API access logging at Nginx is disabled to keep search terms and record IDs out of the default access log. Production needs structured, redacted operational logging.
- The example now leaves secrets empty and uses separate initialization and application accounts. The new role script grants table DML and sequence access on a fresh volume. Existing volumes never run these scripts automatically. Using the same role for both settings retains the old elevated model and emits a warning. Check effective privileges before reuse.
- A check of the first recovered stack's four service logs found zero literal matches for the configured database and signing secrets and no matching bearer or BCrypt patterns. This limited check cannot certify the absence of sensitive data in every log. Docker administrators can inspect environment variables. Keep rendered configurations, container inspection output and raw test logs private.
- The Day 9 replay ran the [local privacy check](verification/privacy.cjs) on 479 items with zero flags. This heuristic covers selected text files, image metadata, logs and the served build. It skips screenshots and cannot prove that all sensitive data is absent.
- Public registration now creates patients only. A system administrator must provision staff. A newly provisioned doctor could sign in before the separate verification flag was set. Review approval requirements, tenant boundaries, log integrity, consent expiry and access after a completed visit before using real records.
- The browser keeps bearer tokens in session storage. Logout cleared the browser session. Server-side revocation on logout, behavior of old tokens after reactivation, rate limiting and sustained abuse resistance were outside this test. No external scans or provider calls were made.
- HTTP was limited to the local machine. TLS, managed key rotation, image and dependency vulnerability assessment, privacy and clinical review, and independent security testing remain release work. See the [Day 10 checklist](REMAINING_TASKS.md).
