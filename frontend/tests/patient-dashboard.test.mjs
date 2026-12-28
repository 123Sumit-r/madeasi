import { test } from 'node:test'
import assert from 'node:assert/strict'
import { displayName, clinicDay, clockLabel, visitLabel, needsAttention, groupVisits, hospitalFilters } from '../src/account/patientDashboard.js'

const today='2026-12-27'
const visit=(id, status='CONFIRMED', appointmentDate=today, slotTime='09:00')=>({id,status,appointmentDate,slotTime})

test('dashboard presentation preserves names, initials and source values',()=>{
  assert.equal(displayName('  anita   roy-khan '),'Anita Roy-Khan')
  assert.equal(displayName('A. McKay'),'A. McKay')
  assert.equal(displayName(''),'Patient')
})

test('clinic midnight, year rollover and noon use IST independently of browser timezone',()=>{
  assert.equal(clinicDay('2026-12-27T18:29:59Z'),today)
  assert.equal(clinicDay('2026-12-27T18:30:00Z'),'2026-12-28')
  assert.equal(visitLabel(today,'11:30',today),'Today · 11:30 AM')
  assert.equal(visitLabel('2027-01-01','09:30:00','2026-12-31'),'Tomorrow, 1 Jan 2027 · 9:30 AM')
  assert.equal(visitLabel('2027-01-04','13:00',today),'Monday, 4 Jan 2027 · 1:00 PM')
  assert.equal(clockLabel('00:00'),'12:00 AM')
  assert.equal(clockLabel('12:15'),'12:15 PM')
})

test('same-day priority follows operational state and never uses token subtraction',()=>{
  const upcoming=[visit(1),visit(2),visit(3,'CHECKED_IN'),visit(4,'CALLED')]
  const groups=groupVisits({upcoming,positions:[{appointment:2,approaching:true}]},today)
  assert.deepEqual(groups.sameDay.map(a=>a.id),[4,3,2,1])
  assert.deepEqual(upcoming.map(a=>a.id),[1,2,3,4])
})

test('future visits are chronological, final states leave the active list and skip remains actionable',()=>{
  const upcoming=[visit(1,'CONFIRMED','2027-01-02'),visit(2,'CONFIRMED','2026-12-28','11:00'),
    visit(3,'CONFIRMED','2026-12-28'),visit(4,'CONSULTATION_COMPLETED'),visit(5,'CANCELLED'),visit(6,'NO_SHOW'),visit(7,'SKIPPED'),
    visit(8,'EMERGENCY_LEAVE','2026-12-20')]
  const groups=groupVisits({upcoming},today)
  assert.deepEqual(groups.future.map(a=>a.id),[3,2,1])
  assert.deepEqual(groups.history.map(a=>a.id),[4,5,6])
  assert.equal(groups.sameDay[0].id,7)
  assert.equal(groups.unresolved[0].id,8)
  assert.equal(groupVisits({upcoming},'2026-12-28').sameDay[0].id,3)
})

test('approach, check-in, skip, call, delay and emergency leave override a collapsed presentation',()=>{
  assert.equal(needsAttention(visit(1),{state:'SCHEDULED'}),false)
  for(const view of [{approaching:true},{expectedSoon:true},{delayed:true},{guidance:'ARRIVAL'},
    {state:'WAITING'},{state:'CALLED'},{state:'SKIPPED'}]) assert.ok(needsAttention(visit(1),view))
  assert.ok(needsAttention(visit(1,'EMERGENCY_LEAVE')))
})

test('existing directory filters accept partial city, locality, PIN, hospital name and blank searches',()=>{
  const choices=[{name:'Lake Clinic',city:'Hilltown',locality:'Lake Park',pin:'012345'}]
  for(const value of ['hill','  Hilltown ','Park','0123']) assert.deepEqual(hospitalFilters(value,choices),{location:value.trim()})
  assert.deepEqual(hospitalFilters('Lake Clinic',choices),{q:'Lake Clinic'})
  assert.deepEqual(hospitalFilters('Clini',choices),{q:'Clini'})
  assert.deepEqual(hospitalFilters('Unlisted',[]),{q:'Unlisted'})
  assert.deepEqual(hospitalFilters(' ',choices),{})
})
