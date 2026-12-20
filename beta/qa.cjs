const {qa,origin,staff,guard,accountsMode}=require('./manage.cjs')
const evidenceDay=accountsMode?(process.argv.includes('--day12')?12:13):11
const evidenceFolder=accountsMode && process.argv.includes('--email-check')?'email-integration':'day-'+evidenceDay
const fs=require('node:fs'),assert=require('node:assert/strict')
assert.ok(qa,'QA project required')
guard()
const accounts=JSON.parse(fs.readFileSync(staff))
const future=(days=10)=>new Date(Date.now()+days*86400000).toISOString().slice(0,10)
const checks=[]
async function request(path,token,body,method=body?'POST':'GET',headers={}){
  return fetch(origin+'/api/v1/'+path,{method,headers:{...token?{Authorization:'Bearer '+token}:{},...body?{'Content-Type':'application/json'}:{},...headers},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(10000)})
}
async function api(path,token,body,code=200,method,headers){
  const r=await request(path,token,body,method,headers)
  const route=path.split('?')[0].replace(/\/\d+/g,'/:id')
  assert.equal(r.status,code,route+' expected '+code+' got '+r.status)
  checks.push((method||(body?'POST':'GET'))+' '+route+' '+code)
  const txt=await r.text()
  if(!r.ok){assert.ok(!/exception|password_hash|stacktrace|org\.springframework/i.test(txt));return}
  return txt?JSON.parse(txt):null
}
async function login(n){
  const {email:identifier,password}=accounts[n]
  return (await api('auth/login',null,{identifier,password})).accessToken
}
async function patient(){
  const x=(await import('../frontend/src/beta/config.js')).demoIdentity()
  const {email,phone,role,password,...profile}=x
  const auth=await api('auth/register',null,{email,phone,role,password},201)
  const token=auth.accessToken
  if(accountsMode && evidenceDay===13){
    const {mail}=require('./account-qa.cjs')
    const message=await mail(email,'Verify your email','verify-email')
    await api('auth/verify-email',token,{token:message.token},204)
    const patient=await api('patients/user/'+auth.user.id,token)
    return {token,id:patient.id,userId:auth.user.id}
  }
  const p=await api('patients',token,{userId:auth.user.id,...profile},201)
  return {token,id:p.id,userId:auth.user.id}
}
function save(name,report){
  fs.mkdirSync('docs/'+evidenceFolder,{recursive:true})
  fs.writeFileSync('docs/'+evidenceFolder+'/'+name+'.json',JSON.stringify({at:new Date(),origin,...report},null,2)+'\n')
}
module.exports={api,request,checks,login,patient,accounts,future,save,origin,assert,evidenceDay,evidenceFolder}
