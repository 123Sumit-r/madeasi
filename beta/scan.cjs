const {project,guard,docker,service}=require('./manage.cjs')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs'),assert=require('node:assert/strict')
assert.equal(project,'madeasi-beta1')
guard()
const result={at:new Date(),tool:'Docker Scout cves, local images',images:{}}
const cli=(...args)=>execFileSync('docker',['--context','desktop-linux','scout',...args],{encoding:'utf8',stdio:'pipe',timeout:300000})
result.version=cli('version').match(/version: \S+/)?.[0]
for(const s of ['backend','ai-service','postgres','frontend']){
  const ref=project+'-'+s
  const data=JSON.parse(docker(['inspect',service(s)]))[0]
  assert.equal(data.Image,docker(['image','inspect','--format','{{.Id}}',ref]))
  const path='.verification-logs/beta-'+s+'-'+Date.now()+'.sarif'
  try{cli('cves','--format','sarif','--output',path,'local://'+ref)}
  catch{throw Error('Scan failed for '+s)}
  const run=JSON.parse(fs.readFileSync(path)).runs[0]
  const findings=(run.tool.driver.rules||[]).map(r=>({id:r.id,tags:r.properties.tags}))
  result.images[s]={id:data.Image,user:data.Config.User,ports:data.HostConfig.PortBindings,
    readOnly:data.HostConfig.ReadonlyRootfs,privileged:data.HostConfig.Privileged,drop:data.HostConfig.CapDrop,
    resultCount:(run.results||[]).length,findings}
  console.log(s,findings.length)
}
result.npm=JSON.parse(fs.readFileSync('.verification-logs/beta-npm.json','utf8').replace(/^\uFEFF/,'')).metadata
assert.ok(result.npm.vulnerabilities)
fs.writeFileSync('docs/day-11/scan.json',JSON.stringify(result,null,2)+'\n')
