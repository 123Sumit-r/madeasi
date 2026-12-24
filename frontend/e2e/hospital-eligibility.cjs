const assert=require('node:assert/strict')
const fs=require('node:fs')
const folder='docs/day-22.1/'

async function capture(p,section,name){
  assert.equal(process.env.DAY20_PROVIDER,'mock')
  fs.mkdirSync(folder,{recursive:true})
  await p.evaluate(()=>document.fonts.ready)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+name)
  await section.screenshot({path:folder+name+'.png',animations:'disabled',style:'header.sticky{position:static!important}'})
}

async function check({api,sql,p,path,patient,self,other,profile,run}){
  assert.equal(process.env.DAY20_PROVIDER,'mock')
  const url=path+'/hospitals'
  const select=p.locator('#hospital-choice')
  const query=select.getByLabel('Search by name or location')
  const location=select.getByRole('combobox',{name:'Location',exact:true})
  const choices=select.locator('select[name=hospitalId]')
  await location.locator('option').filter({hasText:'Delhi'}).first().waitFor({state:'attached'})
  await api(url,patient,403)
  const all=await api(url,self)
  assert.equal(all.filter(h=>h.is_demo).length,9)
  for(const city of ['Delhi','Ghaziabad','Noida']){
    const options=await api(url+'?city='+city.toUpperCase(),self)
    assert.ok(options.every(h=>h.city===city))
    const demos=options.filter(h=>h.is_demo)
    assert.equal(demos.length,3)
    assert.ok(demos.every(h=>h.address_line&&h.pincode&&h.departments.includes('Dermatology')&&!h.email&&!h.admin_user_id))
    const directory=(await api('/search/hospitals?city='+city,patient)).content
    for(const h of demos)assert.ok(directory.some(row=>row.id===h.id&&row.doctorCount>=3))
    await location.selectOption(city)
    assert.equal(await choices.locator('option').count(),options.length+1)
    await choices.selectOption(String(demos[0].id))
    await select.getByText(/Demonstration only/).waitFor()
    await capture(p,select,'selection-'+city.toLowerCase())
  }
  await query.fill('NO SUCH MEDICAL CENTRE')
  await select.getByText(/No eligible hospitals found/).waitFor()
  await capture(p,select,'empty')
  await query.fill('riverleaf')
  assert.equal(await choices.locator('option').count(),2)
  const [one]=await api(url+'?q=riverLEAF&city=noida',self)
  await choices.selectOption(String(one.id))
  await p.setViewportSize({width:390,height:844})
  await capture(p,select,'selection-mobile')
  await p.setViewportSize({width:1280,height:980})
  await location.selectOption('')
  await query.fill('')
  // Only mutate the second disposable application from this invocation.
  const id=other.id
  const owner=sql("select h.admin_user_id from hospitals h join users u on u.id=h.admin_user_id where h.id="+id+" and u.email='"+run+"5@example.test'")
  assert.match(owner,/^[0-9]+$/)
  const blocked=async hospitalId=>{
    assert.ok(!(await api(url,self)).some(h=>h.id===hospitalId))
    const attempt={...profile,registration:'ABC-'+run,site:{...profile.site,hospitalId}}
    await api(path+'/mine/draft?revision=1',self,403,attempt,'PUT')
  }
  const legacy=sql('select id from hospitals where not is_demo and application_status is null limit 1')
  if(legacy)await blocked(Number(legacy))
  await other.decide('SUSPENDED',3)
  await blocked(id)
  await other.decide('APPROVED',4)
  sql('update users set email_verified_at=null where id='+owner)
  await blocked(id)
  sql('update users set email_verified_at=now(),is_active=false where id='+owner)
  await blocked(id)
  sql("update users set is_active=true,role='PATIENT' where id="+owner)
  await blocked(id)
  sql("update users set role='HOSPITAL_ADMIN' where id="+owner)
  assert.ok((await api(url,self)).some(h=>h.id===id))
  console.log('City and name search, demo directory, responsive selection, legacy, suspended and invalid admin exclusions passed')
}
async function retained(p){
  const select=p.locator('#hospital-choice')
  const city=select.getByRole('combobox',{name:'Location',exact:true})
  await city.selectOption('Noida')
  await select.getByText('3 eligible hospitals in Noida').waitFor()
  const choices=select.locator('select[name=hospitalId]')
  assert.equal(await choices.locator('option').count(),4)
  await choices.selectOption({index:1})
  await select.getByText(/Demonstration only/).waitFor()
  await capture(p,select,'retained-noida')
  await p.setViewportSize({width:820,height:1024})
  await capture(p,select,'selection-tablet')
  await p.locator('form [name=department]').fill('General Medicine')
  await p.locator('form [name=fee]').fill('500')
  const hospital=await choices.inputValue()
  await p.getByRole('button',{name:'Save and continue'}).click()
  await p.getByText('Private documents',{exact:true}).waitFor()
  await p.reload()
  await p.getByText('Private documents',{exact:true}).waitFor()
  await p.getByRole('button',{name:'Back',exact:true}).click()
  await select.locator('article').waitFor()
  assert.equal(await choices.inputValue(),hospital)
  console.log('Retained Noida directory and persisted demonstration hospital draft passed')
}
module.exports={capture,check,retained}
