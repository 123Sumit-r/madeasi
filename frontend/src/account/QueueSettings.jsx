import { control } from './doctor'
import { queueFields as fields } from './queue'
const options=[
  ['allowSkip','Temporary skip',[['true','Allow review'],['false','Disabled']]],
  ['reinsertion','Late patient order',[['ORIGINAL_SLOT','Original slot'],['AFTER_WAITING','After waiting patients']]],
  ['walkIns','Walk-in scheduling',[['AVAILABLE_SLOTS','Available slots'],['ONLINE_FIRST','Online patients first'],['CLOSED','Closed']]],
]

export function QueueSettings({ value={} }) {
  return <>
    <h3 className="font-bold text-[#123B70] sm:col-span-2">Virtual queue and reminders</h3>
    <p className="sm:col-span-2">Times are in minutes. The default duration applies to doctors without a schedule. Blank thresholds turn off those alerts.</p>
    {fields.map(([name,label,min,max])=><label key={name}>{label}<input className={control} type="number" name={name}
      min={min} max={max} defaultValue={value[name]??''} placeholder="Unset"/></label>)}
    {options.map(([name,label,choices])=><label key={name}>{label}<select name={name} className={control} defaultValue={value[name]??''}>
      <option value="">Unset</option>{choices.map(([v,text])=><option key={v} value={v}>{text}</option>)}</select></label>)}
    <label>Patients ahead<input className={control} name="ahead" defaultValue={value.ahead?.join(', ')} placeholder="e.g. 10, 5, 2"/></label>
    <label>Minutes before consultation<input className={control} name="minutes" defaultValue={value.minutes?.join(', ')} placeholder="e.g. 30, 15"/></label>
    <label className="sm:col-span-2"><input name="email" type="checkbox" defaultChecked={value.email}/> Also request email alerts when available</label>
  </>
}
