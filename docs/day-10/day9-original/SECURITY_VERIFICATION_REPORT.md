# Security verification · MADEASI V1.0

**17 December 2026 · Local functional controls passed within the tested scope**

The tests used synthetic records in a fresh Compose project. [The browser suite](frontend/e2e/day8.cjs) signed in through the rendered forms. Its [Docker checks](frontend/e2e/day9.cjs) used the same loopback Nginx origin. The fixture setup created one BCrypt-protected system administrator and one audit row in an empty database, then proved the API served that database by logging in. Public registration rules stayed enabled.

| Control | Observed result |
| --- | --- |
| Identity | Anonymous and malformed bearer identity requests returned 401. An incorrect password returned 401. The patient identity response omitted password and password hash. |
| Role enforcement | Patients and doctors received 403 from the audit action API. A patient received 403 on the doctor queue. Each of the four roles saw a restricted page for another role and returned to its own dashboard. |
| Privileged registration | A request to register a system administrator returned 400. |
| Disabled account | After deactivation, both the doctor's existing token and a new login returned 401. The administrator reactivated the doctor. |
| Sessions | Reload retained the patient session. Sign-out followed by a protected route redirected to login for each role. |
| CORS | Preflight for the configured 127.0.0.1 UI origin returned 200 and the exact origin. A disallowed Origin header returned 403 with no allow-origin header. |
| Storage | All four password fields matched the BCrypt prefix. Spring used the separate `mq_runtime` role without superuser, database creation or role creation privileges. |
| Exposure | Only the loopback UI and API ports were published. Anonymous actuator health returned 200 and actuator environment access returned 401. Java and FastAPI ran as UID 10001. |
| Browser protections | Login HTML included `nosniff`, frame denial, `no-referrer` and a policy restricting frame ancestors, base URI and objects. The Nginx response hid its version. |

## Changes and limitations

- Build contexts now allow only required project inputs. The frontend previously copied the entire working directory, including any local dependencies and environment files. API access logging at Nginx is disabled to keep search terms and record IDs out of the default access log. Production needs structured, redacted operational logging.
- The example now leaves secrets empty and uses separate initialization and application accounts. The new role script grants table DML and sequence access on a fresh volume. Existing volumes never run these scripts automatically. Using the same role for both settings retains the old elevated model and emits a warning. Check effective privileges before reuse.
- A check of the first recovered stack's four service logs found zero literal matches for the configured database and signing secrets and no matching bearer or BCrypt patterns. This limited check cannot certify the absence of sensitive data in every log. Docker administrators can inspect environment variables. Keep rendered configurations, container inspection output and raw test logs private.
- Staff registration and verification policy needs a release decision. Doctor and hospital administrator registration currently works before independent verification. Several audit queries are available to both administrator roles. Review tenant boundaries, log integrity, consent expiry and access after a completed visit before using real records.
- The browser keeps bearer tokens in session storage. Logout cleared the browser session. Server-side revocation on logout, behavior of old tokens after reactivation, rate limiting and sustained abuse resistance were outside this test. No external scans or provider calls were made.
- HTTP was limited to the local machine. TLS, managed key rotation, image and dependency vulnerability assessment, privacy and clinical review, and independent security testing remain release work. See the [Day 10 checklist](REMAINING_TASKS.md).
