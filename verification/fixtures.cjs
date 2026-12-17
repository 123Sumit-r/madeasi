const assert=require('node:assert/strict')
const local=require('./local.cjs')
local.attach()
const {fixtures,api,origin,date,email,password,cleanup,sql}=require('../frontend/e2e/day8.cjs')
const {measure}=require('../frontend/e2e/day9.cjs')(local.project,local.db)
async function run(test){
  try {
    const {admin,doctor,manager,hospital,profile}=await fixtures()
    const user=await api('auth/register',{email:email('patient'),phone:'+919000000004',role:'PATIENT',password})
    const token=user.accessToken
    const patient=await api('patients',{userId:user.user.id,madeasiHealthId:'MQ-'+local.id,
      fullName:'Synthetic Patient',dateOfBirth:'1990-01-01',gender:'OTHER'},token)
    const ids={hospitalId:hospital.id,doctorId:profile.id,patientId:patient.id}
    const book=(time,day=date)=>api('appointments',{...ids,appointmentDate:day,slotTime:time,
      appointmentType:'REGULAR_OPD',chiefComplaint:'Synthetic check'},token)
    const queue='appointments/queue?hospitalId='+hospital.id+'&doctorId='+profile.id+'&date='+date
    const triage=()=>api('ai-triage/assess',{patientId:patient.id,symptoms:'Mild headache',
      ageGroup:'ADULT',durationDays:1,severitySelfRating:2},token)
    const login=role=>api('auth/login',{identifier:email(role),password},null,200)
    const read=(path,auth=token)=>api(path,null,auth,200)
    const visit=await book('09:00')
    const check=async()=>{
      assert.equal((await read('appointments/'+visit.id)).status,'WAITING')
      assert.equal((await read(queue,doctor.accessToken))[0].id,visit.id)
      assert.ok((await read('ai-triage/patient/'+patient.id)).content.length)
      assert.ok((await login('patient')).user.id===user.user.id)
    }
    assert.equal((await triage()).fallbackUsed,false)
    await test({...local,api,origin,date,email,password,measure,admin,doctor,manager,hospital,profile,
      user,patient,token,ids,book,queue,triage,login,read,visit,check,sql})
  }finally{cleanup()}
}
module.exports=fn=>run(fn).catch(e=>{
  console.error('Verification failed',e.name,e.message.split('\n')[0].slice(0,110),
    e.stack.split('\n').filter(x=>x.includes('.cjs:')).slice(0,3))
  process.exitCode=1
})
