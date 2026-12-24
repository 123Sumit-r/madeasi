import { control, todayIST } from './doctor'

export function IdentityFields() {
  return <fieldset className="grid gap-3">
    <label>Patient’s full name<input className={control} name="patientName" minLength={2} maxLength={150} required/></label>
    <label>Date of birth<input className={control} name="dob" type="date" max={todayIST()} required/></label>
    <label>Gender<select className={control} name="gender" required defaultValue="">
      <option value="">Choose gender</option><option value="FEMALE">Female</option><option value="MALE">Male</option>
      <option value="OTHER">Other</option><option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
    </select></label>
  </fieldset>
}
