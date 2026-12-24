// Only synthetic input inside the existing mock-only doctor and consultation harness.
const fs=require('node:fs')
const assert=require('node:assert/strict')
const folder=process.env.DAY22_PICTURES||'docs/day-22/'
const synthetic='Synthetic item'
const row={name:synthetic+' A',strength:'Test strength',form:'Tablet',dose:'Test dose',frequency:'Test schedule',
  morning:'Test A',afternoon:'Test B',evening:'Test C',duration:3,unit:'days',food:'After food',instructions:'Synthetic only'}
const replacement={medicines:[row],diagnosis:'Synthetic replacement'}
const reason='Synthetic revision'
const route=id=>'/consultations/'+id+'/prescription'
const download=id=>'/consultations/prescriptions/'+id+'/pdf'
const mine='/consultations/mine'

module.exports=({api,p,patient,outsider,self,doctor,admin,owner,button,stage,date,sql})=>{
  assert.equal(process.env.DAY20_PROVIDER,'mock')
  fs.mkdirSync(folder,{recursive:true})
  async function screenshot(page,target,name){
    await page.evaluate(()=>document.fonts.ready)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+name)
    await target.screenshot({path:folder+name+'.png',animations:'disabled',style:'header.sticky{position:static!important}'})
  }
  const field=key=>p.locator('#rx-form [name=rx-'+key+']')
  async function fillMedicine(index,med){
    await button('Add medicine')
    for(const [key,value] of Object.entries(med)){
      const input=field(index+'-'+key)
      if(['unit','food'].includes(key))await input.selectOption(value)
      else await input.fill(String(value))
    }
  }
  async function compose(path,note){
    stage('prescription draft')
    for(const who of [patient,outsider,admin,owner,doctor]){
      await api(path+'/draft?revision=0',who,403,{...note,prescription:replacement},'PUT')
      await api(path+'/complete?revision=0',who,403,null,'POST')
    }
    for(const medicine of [{...row,duration:-1},{...row,name:'<script>test</script>'},{...row,unit:'unknown'}])
      await api(path+'/draft?revision=0',self,400,{...note,prescription:{medicines:[medicine]}},'PUT')
    await button('Create prescription')
    await fillMedicine(0,{...row,name:'Temporary'})
    await field('0-name').fill(row.name)
    await fillMedicine(1,{...row,name:synthetic+' B',form:'Capsule',food:'Before food'})
    await button('Add medicine')
    await p.getByRole('button',{name:'Remove medicine'}).last().click()
    assert.equal(await p.locator('[name=rx-row]').count(),2)
    for(const key of ['laboratory','diagnostics','lifestyle','precautions','instructions'])
      await field(key).fill('Synthetic '+key)
    await screenshot(p,p.locator('#rx-form'),'prescription-editor')
  }
  async function resume(){
    assert.equal(await field('0-name').inputValue(),row.name)
    assert.equal(await field('1-form').inputValue(),'Capsule')
    await screenshot(p,p.locator('#rx-form'),'editor-mobile')
  }
  async function preview(){
    await p.getByText('Prescription preview',{exact:true}).waitFor()
    await screenshot(p,p.locator('#visit-editor article'),'preview')
  }
  async function issued(v,visit,timeline){
    stage('issued prescription, download and privacy')
    const path=route(visit.id)
    const prescriptions=v.locator('#prescriptions')
    const [rx]=timeline.records[0].prescriptions
    assert.equal(rx.status,'ISSUED')
    assert.equal(rx.version,1)
    assert.equal(rx.document.plan.medicines.length,2)
    assert.equal(rx.document.plan.followUpDate,date(7))
    assert.equal(rx.document.visit.appointment,visit.id)
    assert.equal(rx.document.visit.healthId,timeline.profile.madeasi_health_id)
    assert.equal(rx.document.visit.hospital,timeline.records[0].hospital)
    assert.equal(rx.document.visit.doctor,timeline.records[0].doctor)
    assert.equal(sql('select count(*) from prescription_versions where appointment_id='+visit.id),'1')
    assert.ok(!JSON.stringify(rx).includes('private observation'))
    await api(download(rx.id),null,401)
    for(const who of [outsider,doctor,self,admin,owner])await api(download(rx.id),who,403)
    for(const who of [patient,outsider,doctor,admin,owner]){
      await api(path+'-status',who,403)
      await api(path+'/revise?version=1',who,403,{reason,replacement})
      await api(path+'/cancel?version=1',who,403,{reason})
    }
    await api(path+'/revise?version=1',self,400,{reason,replacement:{medicines:[{}],diagnosis:'Synthetic'}})
    await api(path+'/cancel?version=1',self,400,{reason:' '})
    assert.equal((await api(path+'-status',self)).status,'ISSUED')
    await prescriptions.locator('summary').first().click()
    const receive=v.waitForEvent('download',{timeout:30000})
    await prescriptions.getByRole('button',{name:'Download PDF'}).click()
    await (await receive).saveAs(folder+'synthetic-prescription.pdf')
    assert.equal(fs.readFileSync(folder+'synthetic-prescription.pdf').subarray(0,5).toString(),'%PDF-')
    const print=v.waitForResponse(r=>r.url().endsWith('/pdf')&&r.status()===200)
    const printTab=v.waitForEvent('popup')
    await prescriptions.getByRole('button',{name:'Print prescription'}).click()
    assert.match((await print).headers()['cache-control'],/no-store/)
    const viewer=await printTab
    await viewer.waitForURL(/^blob:/)
    await viewer.close()
    await prescriptions.getByText('Associated consultation').click()
    await prescriptions.getByText('Synthetic shared note').waitFor()
    await prescriptions.getByText('Associated consultation').click()
    await screenshot(v,prescriptions,'patient-prescriptions')
    await v.setViewportSize({width:390,height:844})
    await screenshot(v,prescriptions,'patient-mobile')
    await v.setViewportSize({width:820,height:1024})
    await screenshot(v,prescriptions,'patient-tablet')
    await v.setViewportSize({width:1280,height:980})
    await prescriptions.locator('[name=prescription-q]').fill('no match')
    await prescriptions.getByText('No prescriptions match these filters.').waitFor()
    await prescriptions.locator('[name=prescription-q]').fill('item A')
    for(const name of ['hospital','doctor'])
      await prescriptions.locator('[name=prescription-'+name+']').selectOption({index:1})
    await prescriptions.locator('[name=prescription-from]').fill(date(0))
    await prescriptions.locator('[name=prescription-to]').fill(date(0))
    await prescriptions.getByText('1 version · Latest first').waitFor()
    await prescriptions.getByRole('button',{name:'Clear prescription filters'}).click()
    stage('replacement and retirement')
    await p.getByText('Manage prescription',{exact:true}).first().click()
    await button('Revise prescription')
    await fillMedicine(0,{...row,name:'Synthetic replacement item'})
    await field('diagnosis').fill(replacement.diagnosis)
    await p.locator('[name=rx-reason]').fill(reason)
    await button('Review change')
    await button('Issue replacement')
    await p.getByText('Replacement issued.',{exact:true}).waitFor()
    await p.getByText(/Version 2 · ISSUED/).waitFor()
    await api(path+'/revise?version=1',self,400,{reason,replacement})
    const long={...replacement,medicines:Array.from({length:24},(_,i)=>({...row,name:'Synthetic item '+(i+1)}))}
    await api(path+'/revise?version=2',self,200,{reason,replacement:long})
    const versions=(await api(mine,patient)).records[0].prescriptions
    assert.deepEqual(versions.map(r=>r.status),['ISSUED','SUPERSEDED','SUPERSEDED'])
    assert.deepEqual(versions[2].document,rx.document)
    const pdf=await api(download(versions[0].id),patient)
    const bytes=Buffer.from(await pdf.arrayBuffer())
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-')
    fs.writeFileSync(folder+'synthetic-multipage.pdf',bytes)
    await p.getByText('Manage prescription',{exact:true}).first().click()
    await p.getByText('Manage prescription',{exact:true}).first().click()
    await p.getByText(/Version 3 · ISSUED/).waitFor()
    await button('Cancel prescription')
    await p.locator('[name=rx-reason]').fill('Synthetic cancellation')
    await button('Review change')
    await button('Confirm cancellation')
    await p.getByText('Prescription cancelled.',{exact:true}).waitFor()
    await api(path+'/cancel?version=3',self,400,{reason})
    await api(path+'/revise?version=3',self,400,{reason,replacement})
    await prescriptions.getByText('CANCELLED · Do not use',{exact:true}).first().waitFor()
    const first=prescriptions.locator('details').first()
    if(!await first.evaluate(element=>element.open))await first.locator('summary').first().click()
    await first.locator('summary').first().click()
    for(const elem of await prescriptions.locator('details[open]').all())await elem.locator('summary').first().click()
    await screenshot(v,prescriptions,'versions')
    const alerts=(await api('/notifications/user/'+(await api('/auth/me',patient)).id,patient)).content
    for(const kind of ['RX_ISSUED','RX_REVISED','RX_CANCELLED'])assert.ok(alerts.some(a=>a.notificationType===kind))
    assert.ok(!JSON.stringify(alerts).includes(synthetic))
    assert.equal((await api(mine,outsider)).records.length,0)
    console.log('Prescription issue, download, print request, privacy, revision, cancellation and notifications passed')
  }
  async function suspended(path){
    await api(path+'/complete?revision=2',self,403,null,'POST')
    await api(path+'/prescription/revise?version=3',self,403,{reason,replacement})
  }
  return {compose,resume,preview,issued,suspended}
}
