# Local rollback rehearsal · V1.0.0

The rollback target is a separate, restored test database. The primary application stays on the candidate. No Git reset, database downgrade, production traffic switch, data deletion or tag operation is involved.

## Preconditions and commands

Use [installation procedure B](INSTALLATION_GUIDE.md). A second distinct image is necessary to prove a version change. On the verification workstation the earlier Day 10 build is available locally. On another machine supply the full image ID of a retained, compatible previous build from a trusted source. Do not pull an arbitrary rollback image. The rehearsal uses the prior build for isolated comparison only.

```powershell
$env:ROLLBACK_IMAGE='sha256:010c18a289356f58313019da84249c36da9b40a10c653a9ff113c4275629f696'
docker image inspect $env:ROLLBACK_IMAGE --format '{{.Id}}'
if ($LASTEXITCODE) { throw 'Trusted rollback image is missing' }
node verification/restore.cjs
if ($LASTEXITCODE) { throw 'Do not accept the restore or rollback' }
```

1. Create the [verified restore](BACKUP_RESTORE_GUIDE.md). Check the archive and all row fingerprints before allowing any writes on the copy.
2. Start the current backend by image ID on the private project network with the restored JDBC database, a new signing key and a 5,000 ms test token lifetime. Publish no ports. Probe health, doctor login, queue and expiration after six seconds.
3. Stop only the temporary instance. Start the earlier application image with the previous 86,400,000 ms lifetime and an isolated key. Confirm reported lifetime, database validation, authenticated queue and health.
4. Start the candidate again with the normal lifetime. Verify the original application still serves the original test queue. The script automatically removes its temporary application instances. Do not reuse the rehearsal keys or send users to a test endpoint.

[Timing and immutable IDs](docs/day-10/mqday10-1455392be987/restore.txt) distinguish process startup from end-to-end probes. The candidate reached the end of its short-token checks in 14.072 s, the earlier image in 11.763 s and the returned candidate in 11.690 s. The [earlier rehearsal](docs/day-10/restore.txt) is preserved. Retain a reviewed rollback target with the release in an approved store before a real rollout. The source ZIP deliberately excludes Docker image binaries.

## Limits

Rollback was rehearsed for the backend image and configuration on a compatible schema. No breaking migration, reverse SQL, multi-host failover, ingress cutover or return of writes from a production outage was tested. Keep the uniqueness migration during rollback. If a later version changes the schema incompatibly, isolate writes, preserve the source, restore a verified compatible backup into another database, reconcile data and require operator approval before switching traffic.
