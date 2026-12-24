export const instructions={
  laboratory:'Recommended laboratory tests',diagnostics:'Recommended diagnostic tests',
  lifestyle:'Lifestyle recommendations',precautions:'Additional precautions',instructions:'Doctor instructions',
}
export const medicineFields={
  name:['Medicine name',150],strength:['Strength',80],form:['Medicine form',60],
  dose:['Dosage',100],frequency:['Frequency',100],morning:['Morning',100],
  afternoon:['Afternoon',100],evening:['Evening',100],instructions:['Additional instructions',500],
}
export const doseFields=['name','strength','form','dose','frequency','duration','unit']
export const adviceFields={diagnosis:'Diagnosis summary',advice:'General medical advice',...instructions}

export function readPlan(form) {
  if(!form.has('rx-enabled'))return null
  const get=key=>form.get('rx-'+key)?.trim()||null
  const plan={medicines:[]}
  for(const key of [...Object.keys(adviceFields),'followUpDate'])plan[key]=get(key)
  for(const index of form.getAll('rx-row')){
    const m={}
    for(const key of [...Object.keys(medicineFields),'unit','food'])m[key]=get(index+'-'+key)
    m.duration=Number(get(index+'-duration'))||null
    plan.medicines.push(m)
  }
  return plan
}

export function previewPlan(plan,note={}){
  const result={...plan}
  for(const key of ['advice','diagnosis','followUpDate'])result[key]??=note[key]||null
  if(!result.diagnosis)throw Error('Provide a diagnosis summary before review.')
  if(result.medicines.some(m=>doseFields.some(k=>!m[k])))
    throw Error('Complete the required fields in each medicine or remove incomplete entries.')
  if(!result.medicines.length && !result.advice && !Object.keys(instructions).some(k=>result[k]))
    throw Error('Add instructions or remove the empty prescription.')
  return result
}

export function prescriptionList(records,filters={}){
  return records.flatMap(record=>(record.prescriptions||[]).map(rx=>({rx,record})))
    .filter(({rx})=>{
      const {visit,plan}=rx.document
      const day=new Date(Date.parse(rx.issued)+19800000).toISOString().slice(0,10)
      return (!filters.doctor||filters.doctor===visit.doctor)&&(!filters.hospital||filters.hospital===visit.hospital)
        &&(!filters.from||filters.from<=day)&&(!filters.to||filters.to>=day)
        &&[visit.doctor,visit.hospital,plan.diagnosis,'RX-'+visit.appointment,...plan.medicines.map(m=>m.name)]
          .join(' ').toLowerCase().includes(filters.q?.trim().toLowerCase()||'')
    }).sort((a,b)=>Date.parse(b.rx.issued)-Date.parse(a.rx.issued)||b.rx.id-a.rx.id)
}
