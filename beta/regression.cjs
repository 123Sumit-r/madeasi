const {qa,sql,pg,docker,project,file,accountsMode}=require('./manage.cjs')
const fs=require('node:fs'), assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
assert.ok(qa,'Use --qa')
const db='reg_'+randomBytes(6).toString('hex')
const keys=Object.fromEntries(fs.readFileSync(file,'utf8').trim().split(/\r?\n/).map(line=>line.split('=')))
const image=docker(['build','--target','build','-q','backend'])
docker(['exec',pg,'createdb','-U','beta_init','-T','template0',db])
sql(fs.readFileSync('database/schema/01_madeasi_core_schema.sql','utf8')+
  '\ngrant usage on schema public to beta_app; grant select,insert,update,delete on all tables in schema public to beta_app; grant usage,select on all sequences in schema public to beta_app;',db)
const vars={DB_URL:'jdbc:postgresql://postgres:5432/'+db,DB_USERNAME:'beta_app',DB_PASSWORD:keys.BETA_DB_PASSWORD,
  JWT_SECRET:randomBytes(48).toString('hex'),AI_SERVICE_URL:'http://ai-service:8000'}
const runner=docker(['create','--rm','--network',project+'_private',...Object.keys(vars).flatMap(k=>['-e',k]),image,'mvn','-B','test'],undefined,vars)
docker(['network','connect',project+'_edge',runner])
const result=docker(['start','-a',runner])
const summary=result.split('\n').filter(l=>/Tests run:|BUILD SUCCESS|Total time:/.test(l))
const out=accountsMode?(process.argv.includes('--day12')?'docs/day-12':'docs/day-13'):'docs/day-11'
fs.mkdirSync(out,{recursive:true})
fs.writeFileSync(out+'/maven.txt',summary.join('\n')+'\n')
console.log(summary.slice(-3))
const counts=summary.at(-3).match(/Tests run: (\d+), Failures: 0, Errors: 0, Skipped: 0/)
assert.ok(counts&&Number(counts[1])>=107)
