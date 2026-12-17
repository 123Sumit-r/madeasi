# V1.0.0 local release checklist

Feature freeze began on 17 December 2026. Keep the existing patient, doctor, hospital administrator and system administrator workflows, backend APIs, PostgreSQL, AI service and Compose stack. Only verified defects, security controls, test infrastructure and release materials may change. No additional product features.

- [x] 1–3 Review reports, inventory scope and freeze
- [x] 4–7 [Backend, web, AI and consolidated regression](TEST_REPORT.md)
- [x] 8–10 [Isolated installation, networking, migrations and recovery](DOCKER_VERIFICATION_REPORT.md)
- [x] 11–13 [Baseline, sustained workload and diagnosis](PERFORMANCE_TEST_REPORT.md)
- [x] 14–17 [Local access, provisioning, dependency comparison and privacy](SECURITY_VERIFICATION_REPORT.md)
- [x] 18–20 [Backup, restore and rollback](docs/day-10/mqday10-1455392be987/restore.txt)
- [x] 21–22 [Four dashboards, usability and screenshots](docs/screenshots/mqday10-1455392be987/)
- [x] 23–25 [Documentation, local package and verdicts](DAY_10_COMPLETION_REPORT.md)

The checks cover local engineering preparation. [Owner acceptance and external release](REMAINING_TASKS.md) remain open.
