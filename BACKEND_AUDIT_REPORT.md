# MADEASI — Backend Audit Report

**Audit Date:** 2026-12-14  
**Backend Path:** `C:\mediqueue\backend`  
**Stack:** Spring Boot `4.2.0` | Java `25` | Spring Security `7.2.0` | Hibernate / JPA | PostgreSQL Driver | JJWT `0.12.6`

---

## 1. Component Inventory (`com.mediqueue`)

| Package | File Count (excl. `package-info.java`) | Verified Status |
| :--- | :---: | :--- |
| `entity` | `14` | Matches 14 PostgreSQL tables in `database/schema/01_madeasi_core_schema.sql` |
| `entity.enums` | `18` | All domain enums and JPA converters compiled and verified |
| `repository` | `14` | All 14 Spring Data JPA repositories compiled and verified |
| `service` | `15` | `14` domain service interfaces + `AuthService` |
| `service.impl` | `15` | `14` `@Service` `@Transactional` domain implementations + `AuthServiceImpl` |
| `dto` | `42` | `39` domain DTO records + `RegisterRequest`, `LoginRequest`, `AuthResponse` |
| `controller` | `15` | `14` domain REST controllers + `AuthController` (with `@PreAuthorize` checks) |
| `exception` | `5` | `ResourceNotFoundException`, `DuplicateResourceException`, `InvalidOperationException`, `UnauthorizedException`, `GlobalExceptionHandler` |
| `security` | `5` | `SecurityConfig`, `JwtService`, `CustomUserDetailsService`, `JwtAuthenticationFilter`, `AccessControlService` (`@authz`) |
| `config` | `1` | `PasswordConfig` (`BCryptPasswordEncoder`) |
| **Test Suite** (`src/test/java`) | `25` classes | `15` `*ControllerTest`, `5` security/service unit & RBAC WebMvc suites, `4` PostgreSQL integration/context suites + `AuthAndRbacIntegrationTest` |

---

## 2. Security, RBAC & Ownership Audit

### Authentication & Token Security
- **Password Storage:** Enforced BCrypt hashing via `BCryptPasswordEncoder` in both `AuthServiceImpl.register` and `UserServiceImpl.createUser` (raw passwords rejected or hashed before persistence; DTOs never expose `passwordHash`).
- **JWT Pipeline:** `JwtService` signs HS256 tokens with `${app.jwt.secret:}` (falling back cleanly to a runtime ephemeral 256-bit key in dev/test when unset, and fixing `DecodingException` handling on non-Base64 UTF-8 secrets). `JwtAuthenticationFilter` parses Bearer tokens, rejects expired/tampered tokens, and loads active `UserDetails`.
- **Error Consistency:** `SecurityConfig` delegates both `AuthenticationEntryPoint` (`401`) and `AccessDeniedHandler` (`403`) through `HandlerExceptionResolver` to `GlobalExceptionHandler` for uniform `ApiErrorResponse` JSON.

### Fine-Grained Authorization (`AccessControlService` `@authz`)
- Annotated `@Transactional(readOnly = true)` so lazy JPA relationships (`patient.getUser().getEmail()`, `hospital.getAdminUser().getEmail()`, etc.) never throw `LazyInitializationException` under `spring.jpa.open-in-view=false`.
- **Patient Ownership:** `PATIENT` role restricted to own `patientId`, `userId`, `madeasiHealthId`, payments, consents (including `revoke`), appointments, notifications, and health records (`403 Forbidden` on manipulated IDs).
- **Doctor Permissions:** `DOCTOR` role restricted to own doctor profile/queue/reports, and cross-hospital patient access requires active `ConsentStatus.GRANTED` consent for the doctor's hospital.
- **Hospital Admin Isolation:** `HOSPITAL_ADMIN` restricted to hospitals where `hospital.adminUser` matches the authenticated principal (`PATCH /beds`, `POST /doctors`, hospital appointments, hospital payments, hospital consents, and hospital services).
- **Audit Logs:** Strictly protected at URL layer (`/api/v1/audit-logs/**`) and `@PreAuthorize("hasAnyRole('SYSTEM_ADMIN', 'HOSPITAL_ADMIN')")`, with `/actor/{actorUserId}` scoped to `SYSTEM_ADMIN` or self.

---

## 3. PostgreSQL Environment Findings

- `postgresql-x64-17` Windows service is **Running** and `localhost:5432` accepts TCP connections (`TcpTestSucceeded = True`).
- **Blocker:** `DB_PASSWORD` env var is unset in this non-interactive environment and `backend/.env` does not exist; therefore, the 5 DB-dependent test classes cannot open JDBC connections during automated runs here.
