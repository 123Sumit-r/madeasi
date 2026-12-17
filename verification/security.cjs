const assert=require('node:assert/strict')
require('./fixtures.cjs')(async({api,origin,token,user,patient,admin,doctor,manager,hospital,profile,password,email,queue,visit,sql,db,read,ids,date})=>{
  const a=admin.accessToken,d=doctor.accessToken,h=manager.accessToken
  const deny=(path,t)=>api(path,null,t,403)
  const allow=(path,t)=>api(path,null,t,200)
  const patch=async(path,body,t,code)=>{
    const res=await fetch(origin+'/api/v1/'+path,{method:'PATCH',redirect:'error',body:JSON.stringify(body),
      headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'}})
    assert.equal(res.status,code,path+' '+res.status)
  }
  const other={email:email('other'),phone:'+919000000012',role:'PATIENT',password}
  const second={email:email('second'),phone:'+919000000013',role:'HOSPITAL_ADMIN',password}
  try{
    await api('auth/me',null,'invalid',401)
    await api('auth/me',null,null,401)
    await api('auth/login',{identifier:email('patient'),password:password+'x'},null,401)
    for(const role of ['SYSTEM_ADMIN','HOSPITAL_ADMIN','DOCTOR','LAB_STAFF']){
      const body={...other,role}
      await api('auth/register',body,null,400)
      await api('users',body,token,403)
    }
    for(const t of [token,h,d]){
      await deny('audit-logs/action/VIEW',t)
      await deny('users?role=PATIENT',t)
      await patch('users/'+doctor.user.id+'/status',{value:false},t,403)
      await patch('users/'+doctor.user.id+'/verification',{value:true},t,403)
      await deny('patients/search?name=Synthetic',t)
      await deny('ai-triage/urgency/MODERATE',t)
    }
    await allow('audit-logs/action/VIEW',a)
    await allow('users?role=PATIENT',a)
    await allow('users?role=DOCTOR',h)
    await allow('audit-logs/actor/'+manager.user.id,h)
    await deny('audit-logs/actor/'+admin.user.id,h)
    await deny(queue,token)
    for(const t of [d,h,a])await allow(queue,t)
    const count=queue.replace('queue?', 'queue/count?')+'&status=WAITING'
    await allow(count,d)
    await deny(count,token)
    for(const route of [queue,count]){
      await deny(route.replace('hospitalId='+hospital.id,'hospitalId=0'),d)
      await deny(route.replace('doctorId='+profile.id,'doctorId=0'),d)
    }
    const slots=queue.replace('queue?', 'availability?')
    await api(slots,null,null,401)
    await allow(slots,token)
    await allow('patients/'+patient.id,d)
    await deny('health-records/patient/'+patient.id,d)
    await deny('diagnostic-reports/patient/'+patient.id,d)
    await deny('patients/'+patient.id,h)
    console.log('PASS staff denial, administrative writes, four-role queue and restricted audit matrix')
    const peer=await api('auth/register',other)
    const wrong=peer.accessToken
    for(const path of ['users/'+user.user.id,'patients/'+patient.id,'appointments/'+visit.id,
      'ai-triage/patient/'+patient.id,'health-records/patient/'+patient.id,'patient-consents/patient/'+patient.id,
      'payments/patient/'+patient.id,'diagnostic-reports/patient/'+patient.id])await deny(path,wrong)
    await patch('appointments/'+visit.id+'/cancel',{},wrong,403)
    await api('users',second,a)
    const remote=(await api('auth/login',{identifier:second.email,password},null,200)).accessToken
    await deny(queue,remote)
    await deny('appointments/hospital/'+hospital.id+'?date='+date,remote)
    await patch('hospitals/'+hospital.id+'/beds',{totalBeds:10,availableIcuBeds:2,emergencyAvailable:true},remote,403)
    await api('doctors',{userId:user.user.id,hospitalId:hospital.id,medicalLicenseNo:'QA-MISMATCH',fullName:'Synthetic',
      specialization:'General Medicine',department:'OPD',qualification:'MBBS',experienceYears:3,
      consultationFee:500,emergencyPriorityFee:750,avgConsultationMins:15},h,400)
    await api('appointments',{...ids,appointmentDate:date,slotTime:'09:00:00.500'},token,400)
    await patch('appointments/'+visit.id+'/reschedule',{appointmentDate:date,slotTime:'09:00:00.500'},token,400)
    assert.equal((await read('appointments/'+visit.id)).status,'WAITING')
    assert.equal(sql("select count(*) from users where password_hash like '$2%'"),'6')
    assert.ok(!('passwordHash' in (await read('auth/me'))))
    console.log('PASS cross-patient, unrelated hospital admin, role linkage, password storage and fractional slot checks')
    for(const [from,code] of [[origin,200],['https://untrusted.invalid',403]]){
      const r=await fetch(origin+'/api/v1/auth/me',{method:'OPTIONS',headers:{Origin:from,
        'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization'}})
      assert.equal(r.status,code)
      assert.equal(r.headers.get('access-control-allow-origin'),code===200?origin:null)
    }
    const page=await fetch(origin+'/login')
    for(const k of ['x-content-type-options','x-frame-options','referrer-policy','content-security-policy'])assert.ok(page.headers.has(k))
    console.log('PASS origin preflight and four headers')
  }finally{
    assert.equal(sql('select current_database()'),db)
    sql("delete from users where email in ('"+other.email+"','"+second.email+"')")
  }
})
