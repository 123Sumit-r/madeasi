// Mount timing headers only on an isolated test stack. Never expose them in the app image.
const {project, docker, names, attach, sql} = require('./local.cjs')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const path = require('node:path')
const root = path.resolve('.verification-logs', project)
const config = path.join(root, 'timed.conf')
const override = path.join(root, 'diagnostic.json')
const compose = (...args) => docker(['compose','-p',project,'-f','docker-compose.yml','-f',override,...args])
const original = require('../docs/day-10/images.json')
assert.match(project, /^mqday10-[a-f0-9]{8,16}$/)
if (process.argv[2] === 'baseline') {
  for (const type of ['volume','network']) assert.equal(docker([type,'ls','-q','--filter','name='+project]),'')
  assert.equal(docker(['ps','-aq','--filter','label=com.docker.compose.project='+project]),'')
  fs.mkdirSync(root,{recursive:true})
  const services = {}
  for (const [service,id] of Object.entries(original.imageIdSHA256)) {
    const image = original.project+'-'+service
    assert.equal(docker(['image','inspect','-f','{{.Id}}',image]),'sha256:'+id)
    services[service] = {image, pull_policy:'never'}
  }
  services.postgres.command = ['postgres','-c','shared_preload_libraries=pg_stat_statements']
  services.frontend.volumes = [{type:'bind',source:config,target:'/etc/nginx/nginx.conf',read_only:true}]
  const originalConfig = docker(['run','--rm','--network','none',services.frontend.image,'cat','/etc/nginx/nginx.conf'])
  const instrumented = originalConfig.replace('server_tokens off;', 'server_tokens off;\n        add_header X-QA-Time $request_time always;\n        add_header X-QA-Upstream $upstream_header_time always;')
  assert.notEqual(originalConfig, instrumented)
  fs.writeFileSync(config, instrumented+'\n')
  fs.writeFileSync(override, JSON.stringify({services}))
  compose('config','--quiet')
  compose('up','-d','--wait','--no-build','--wait-timeout','180')
  attach()
  sql('create extension pg_stat_statements;')
  console.log('Original four images healthy, query statistics enabled')
} else if (process.argv[2] === 'candidate') {
  attach()
  const services = JSON.parse(fs.readFileSync(override)).services
  const image = process.env.CANDIDATE_IMAGE
  assert.match(image, /^sha256:[0-9a-f]{64}$/)
  assert.equal(docker(['image','inspect','-f','{{.Id}}',image]),image)
  services.backend.image = image
  fs.writeFileSync(override, JSON.stringify({services}))
  // Use the existing project passwords and signing key from attach().
  compose('up','-d','--no-deps','--no-build','--wait','backend')
  docker(['restart',names[3]])
  console.log('Candidate backend ready. Wait for frontend health before testing.')
} else throw Error('Expected baseline or candidate')
