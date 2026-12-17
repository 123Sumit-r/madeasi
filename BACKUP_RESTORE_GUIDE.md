# Synthetic backup and restore · V1.0.0

Only use this rehearsal with the fresh project from [installation procedure B](INSTALLATION_GUIDE.md). It refuses an unexpected project name, backend JDBC URL or volume. The live Windows database is never an input. The test archive contains password hashes and synthetic appointment details. Keep it private and out of the ZIP.

## Verified sequence

The [optimized candidate rehearsal](docs/day-10/mqday10-1455392be987/restore.txt) produced a 74,612-byte custom archive in 178 ms and restored it in 199 ms. All 14 table fingerprints and schema checks matched. The [post-restore checks](docs/day-10/mqday10-1455392be987/runtime.txt) confirmed the unique slot index, 33 validated foreign keys and read grants on all tables in both databases.

The [restore script](verification/restore.cjs) creates a four-account test clinic and a waiting visit, completes a live triage request, records schema definitions and per-table checksums, and performs these operations. The shell equivalents below show the database portion only. The script also checks the archive, data, constraints and application connection and runs the [rollback rehearsal](ROLLBACK_GUIDE.md). Use a fresh project each time.

```powershell
if ($env:E2E_PROJECT -notmatch '^mqday10-([a-f0-9]{8,16})$') { throw 'Unexpected project' }
$id=$Matches[1]
$source="mq_d10_ui_$id"
if ($env:E2E_DB -ne $source) { throw 'Unexpected test database' }
$pg="$env:E2E_PROJECT-postgres-1"
$target="mq_d10_restore_$id"
$archive="/dev/shm/$target.dump"
docker exec $pg psql -X -U mq_init -d $source -Atc 'select current_database()'
docker exec $pg test ! -e $archive
if ($LASTEXITCODE) { throw 'Archive already exists' }
docker exec $pg pg_dump -U mq_init -Fc -f $archive $source
if ($LASTEXITCODE) { throw 'Dump failed' }
docker exec $pg sha256sum $archive
docker exec $pg pg_restore --list $archive
if ($LASTEXITCODE) { throw 'Unreadable archive' }
docker exec $pg createdb -U mq_init -T template0 $target
if ($LASTEXITCODE) { throw 'Use a fresh target' }
docker exec $pg pg_restore -U mq_init -d $target --exit-on-error --single-transaction $archive
if ($LASTEXITCODE) { throw 'Restore failed' }
docker exec $pg sha256sum $archive
```

Compare the two digests. Check all 14 table counts and ordered row fingerprints, column names, types, defaults, nullability, index definitions, constraints and sequence values. Require 33 validated foreign keys and the `uq_active_doctor_appointment_slot` index. A disposable application instance must start against the restored database with the runtime account, report UP, authenticate the doctor and return the waiting visit. See [measured output](docs/day-10/restore.txt).

The archive is temporary shared memory inside the test PostgreSQL container and disappears at container stop. Only the restored synthetic database remains in the disposable volume. The rehearsal uses the same isolated PostgreSQL cluster and existing roles. It does not prove disaster recovery across hosts, restore of role definitions, encryption, retention or a production recovery objective. For real operations, provision roles separately, use approved encrypted storage and obtain authorization before touching any production data.
