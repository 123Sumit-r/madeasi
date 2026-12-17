// Read-only verification for the standard, isolated Day 10 stack after fixture cleanup.
const assert = require('node:assert/strict')
const {attach, project, docker, names, sql, restored} = require('./local.cjs')

async function main() {
  assert.match(project, /^mqday10-/)
  attach()
  const services = JSON.parse(docker(['inspect', ...names]))
  for (const [index, container] of services.entries()) {
    assert.equal(container.State.Health.Status, 'healthy')
    const mappings = Object.values(container.NetworkSettings.Ports).flat().filter(Boolean)
    const expected = [null, null, '8080', '5173'][index]
    assert.deepEqual(mappings, expected ? [{HostIp:'127.0.0.1', HostPort:expected}] : [])
    const uid = docker(['exec',container.Id,'id','-u'])
    assert.match(uid, /^[1-9][0-9]*$/)
    console.log(container.Name.slice(1), 'healthy, UID', uid, 'loopback port', expected || 'none')
  }
  for (const [url,code] of [
    ['http://127.0.0.1:8080/actuator/health', 200],
    ['http://127.0.0.1:8080/actuator/env', 401],
    ['http://127.0.0.1:5173/dashboard/doctor', 200],
    ['http://127.0.0.1:5173/api/v1/auth/me', 401]
  ]) {
    const response = await fetch(url, {redirect:'error',signal:AbortSignal.timeout(5000)})
    assert.equal(response.status, code)
    assert.ok(!response.headers.has('x-qa-time') && !response.headers.has('x-qa-upstream'))
    if (url.endsWith('/health')) assert.equal((await response.json()).status, 'UP')
    console.log(new URL(url).pathname, code)
  }
  assert.equal(sql("select rolsuper,rolcreatedb,rolcreaterole from pg_roles where rolname='mq_runtime'"),'f|f|f')
  for (const database of [process.env.E2E_DB,restored]) {
    assert.equal(sql("select indisvalid,indisunique from pg_index where indexrelid='uq_active_doctor_appointment_slot'::regclass",database),'t|t')
    assert.equal(sql("select count(*) from pg_constraint where contype='f' and connamespace='public'::regnamespace and convalidated",database),'33')
    assert.equal(sql("select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and has_table_privilege('mq_runtime',oid,'SELECT')",database),'14')
    console.log(database, 'valid unique slot index, 33 validated foreign keys, 14 readable tables')
  }
  console.log('Runtime role has no superuser, database creation or role creation permissions')
}
main().catch(error => {
  console.error('Release check failed', error.name, error.stack.split('\n').find(s=>s.includes('release-check.cjs:')))
  process.exitCode=1
})
