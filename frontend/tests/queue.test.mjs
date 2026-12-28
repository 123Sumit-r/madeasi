import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicTime, thresholds, queueLabel, waitLabel, readSettings, queueForVisit, clinicRefreshDelay } from '../src/account/queue.js'
import { canCallNext } from '../src/account/reception.js'
import { noticeText, queueAdvice, patientsAhead, servingMessage, waitRange, positionLifetime } from '../src/account/queue.js'

test('past queue messages cannot send a patient to an obsolete arrival time',()=>{
  for(const notificationType of ['QUEUE_UPDATE','QUEUE_ARRIVAL','QUEUE_CALLED','QUEUE_APPROACHING','QUEUE_SKIPPED']){
    const message=noticeText({notificationType,messageBody:'Recommended departure 10:35 IST.'})
    assert.doesNotMatch(message,/10:35/)
    assert.match(message,/My Appointments/)
  }
  assert.equal(noticeText({notificationType:'LAB_RELEASED',messageBody:'Review records'}),'Review records')
})
import { instruction, stageIndex, remainingSeconds, durationLabel, parseTravel, noticeKind, connectionLabel } from '../src/account/queue.js'

test('countdown follows server time and revised estimates and cannot run after a pause or call',()=>{
  const v={state:'VIRTUAL_WAITING',waitMin:180,waitMax:195,updated:'2026-12-27T08:00:00+05:30',estimateInstant:'2026-12-27T05:30:00Z'}
  assert.equal(durationLabel(remainingSeconds(v,1000)),'02 : 59 : 59')
  assert.equal(remainingSeconds({...v,estimateInstant:'2026-12-27T05:45:00Z'},0),11700)
  assert.equal(remainingSeconds(v,12e6),0)
  for(const state of ['SCHEDULED','SKIPPED','CANCELLED','IN_CONSULTATION','COMPLETED','CALLED'])
    assert.equal(remainingSeconds({...v,state},0),null)
  assert.equal(remainingSeconds({...v,availability:'Queue paused'},0),null)
  assert.equal(remainingSeconds({...v,consultationsStarted:false},0),null)
  assert.equal(remainingSeconds({...v,waitMax:null},0),null)
  assert.equal(remainingSeconds({...v,estimateInstant:null},0),null)
})

test('stages and guidance follow the visit state without inferring a position from tokens',()=>{
  for (const [i,state] of ['SCHEDULED','VIRTUAL_WAITING','WAITING','CALLED','COMPLETED'].entries())
    assert.equal(stageIndex(state),i)
  assert.equal(stageIndex('CANCELLED'),-1)
  assert.doesNotMatch(instruction({state:'VIRTUAL_WAITING'}),/notify/)
  for(const [state,pattern] of Object.entries({VIRTUAL_WAITING:/verify your appointment and check in/,SKIPPED:/skipped/,CALLED:/room/,WAITING:/arrival has been confirmed/,IN_CONSULTATION:/currently in progress/,COMPLETED:/has been completed/}))
    assert.match(instruction({state,guidance:'ARRIVAL'}),pattern)
  const view={state:'VIRTUAL_WAITING',serving:'T-006'}
  assert.match(queueAdvice({...view,guidance:'PREPARE'}),/may be approaching/)
  assert.match(queueAdvice({...view,guidance:'ARRIVAL'}),/recommended arrival/)
})

test('travel distinguishes missing, zero and invalid input',()=>{
  assert.equal(parseTravel(''),null)
  for(const n of [0,15,30,45,60,1440]) assert.equal(parseTravel(String(n)),n)
  for(const s of ['-1','2.5','1e2','1441',' ']) assert.throws(()=>parseTravel(s))
})

test('queue alerts handle typed and legacy notices',()=>{
  for(const [notificationType,kind] of Object.entries({QUEUE_CALLED:'action',QUEUE_CHECKED_IN:'success',
    QUEUE_SKIPPED:'urgent',QUEUE_DELAY:'action',QUEUE_MOVED:'info',QUEUE_APPROACHING:'soon'}))
    assert.equal(noticeKind({notificationType}),kind)
  assert.equal(noticeKind({notificationType:'QUEUE_UPDATE',messageBody:'Appointment cancelled.'}),'urgent')
})

test('live label requires a new successful snapshot after reconnect',()=>{
  const a={phase:'connected',revision:2},b={phase:'lost',revision:3},c={phase:'connected',revision:5}
  assert.equal(connectionLabel(a,a),'Live Updates Connected')
  assert.equal(connectionLabel(b,a),'Connection Lost')
  assert.equal(connectionLabel(b,b),'Updating Through Fallback')
  assert.equal(connectionLabel(c,b),'Reconnecting')
  assert.equal(connectionLabel(c,c,true),'Connection Lost')
})

test('future cards use authorized plans by visit even with repeated daily token labels',()=>{
  const visit={id:8,queueToken:'T-001',status:'CONFIRMED'}
  const snapshot={scheduled:[{appointment:8,travel:0},{appointment:9,travel:34}],
    positions:[{appointment:7,state:'VIRTUAL_WAITING',ahead:2,serving:'T-002'}]}
  const planned=queueForVisit(snapshot,visit)
  assert.equal(queueLabel(planned.state),'Scheduled')
  assert.equal(planned.travel,0)
  assert.equal(planned.arrival,'Not Checked In')
  assert.equal(waitLabel(planned),'Waiting for queue information')
  for(const name of ['serving','ahead','waitMin','estimated','arriveBy','leaveBy']) assert.equal(planned[name],undefined)
  assert.equal(queueForVisit(snapshot,{...visit,id:9}).travel,34)
  assert.equal(queueForVisit(snapshot,{...visit,id:10}),null)
  for(const status of ['CANCELLED','NO_SHOW','EMERGENCY_LEAVE','COMPLETED'])
    assert.equal(queueForVisit(snapshot,{...visit,status}),null)
})

test('a new live snapshot supersedes the schedule for the same appointment',()=>{
  const visit={id:10,queueToken:'T-003',status:'CONFIRMED'}
  const scheduled=[{appointment:10,travel:23}]
  assert.equal(queueForVisit({scheduled},visit).state,'SCHEDULED')
  const live={appointment:10,state:'VIRTUAL_WAITING',travel:23,ahead:0,waitMin:5,waitMax:8}
  assert.equal(queueForVisit({scheduled,positions:[live]},visit),live)
  assert.equal(waitLabel(live),'Your turn is expected in approximately 5–8 minutes.')
})

test('midnight refresh uses the clinic offset independent of the device clock',()=>{
  const nextClinicDay='2026-12-28T00:00:00+05:30'
  assert.equal(clinicRefreshDelay({nextClinicDay,serverTime:'2026-12-27T18:29:58Z'}),2250)
  assert.equal(clinicRefreshDelay({nextClinicDay,serverTime:'2026-12-27T23:59:59.750+05:30'}),500)
  assert.equal(clinicRefreshDelay({}),null)
})

test('hospital policy keeps unset, zero, and explicit disablement distinct',()=>{
  const form=new FormData()
  const empty=readSettings(form)
  assert.equal(empty.checkInGrace,null)
  assert.equal(empty.allowSkip,null)
  assert.equal(empty.ahead,null)
  form.set('checkInGrace','0')
  form.set('allowSkip','false')
  form.set('ahead','2,5,2')
  form.set('walkIns','ONLINE_FIRST')
  const saved=readSettings(form)
  assert.equal(saved.checkInGrace,0)
  assert.equal(saved.allowSkip,false)
  assert.deepEqual(saved.ahead,[5,2])
  assert.equal(saved.walkIns,'ONLINE_FIRST')
})

test('queue settings allow unset thresholds, remove duplicates and reject invalid lists',()=>{
  assert.equal(thresholds('  '),null)
  assert.deepEqual(thresholds('2, 5, 10, 2'),[10,5,2])
  for(const value of ['-5','a','1,,2','2.5','1,2,3,4,5,6,7']) assert.throws(()=>thresholds(value))
})
test('first visit, before hours, active token, gap and clinic close are distinct',()=>{
  const view={state:'VIRTUAL_WAITING',consultationsStarted:false,availability:'Open',waitMin:2,waitMax:17}
  assert.match(servingMessage(view),/hasn't started/)
  assert.match(queueAdvice(view),/Keep this page open/)
  assert.match(waitLabel(view),/once consultations begin/)
  assert.match(servingMessage({...view,availability:'Before clinic hours'}),/will start soon/)
  assert.equal(servingMessage({...view,serving:'T-012'}),'Doctor is attending token')
  assert.match(servingMessage({...view,consultationsStarted:true}),/between consultations/)
  assert.match(servingMessage({...view,consultationsStarted:true,availability:'Clinic closed'}),/consultations are completed/)
  assert.doesNotMatch(servingMessage({availability:'Open'}),/hasn't started/)
})
test('positions expire individually based on server age and invalid times are never fresh',()=>{
  const now='2026-12-28T09:00:00+05:30'
  assert.equal(positionLifetime(now,now),90000)
  assert.equal(positionLifetime(now,'2026-12-28T08:59:00+05:30'),30000)
  assert.equal(positionLifetime(now,'2026-12-28T08:58:30+05:30'),0)
  assert.equal(positionLifetime(now,undefined),0)
})
test('paused, closed and unavailable queues never promise a time or display an active token',()=>{
  for(const availability of ['Queue paused','Doctor on break','Doctor unavailable','Clinic closed']){
    const view={state:'WAITING',availability,serving:availability==='Clinic closed'?null:'T-006',waitMin:2,waitMax:17}
    assert.equal(waitLabel(view),'Your waiting time is not available yet.')
    assert.doesNotMatch(servingMessage(view),/T-006/)
  }
})
test('ahead only reflects backend counts, including a real zero without inventing a wait',()=>{
  for(const count of [undefined,null,-1,1.5,'0']) assert.equal(patientsAhead(count),null)
  assert.equal(patientsAhead(0),'No patients are currently ahead of you. Please wait for your consultation call.')
  assert.equal(patientsAhead(4),'Patients waiting before you: 4')
  assert.equal(waitLabel({state:'WAITING',ahead:0}),'Your waiting time is not available yet.')
})
test('real ranges, updating and expired forecasts use different wording',()=>{
  const view={state:'WAITING',serving:'T-001',waitMin:0,waitMax:15}
  assert.equal(waitLabel(view),'Your turn is expected in approximately 0–15 minutes.')
  assert.equal(waitRange({...view,waitMin:2,waitMax:17}),'2–17 minutes')
  for(const pair of [[0,0],[null,5],[-1,7],[2,1],[1,null]]) {
    assert.equal(waitRange({...view,waitMin:pair[0],waitMax:pair[1]}),null)
  }
  assert.match(waitLabel(view,true),/updating your estimated waiting time/)
  assert.match(waitLabel({...view,waitMin:null,estimateInstant:'2026-12-27T05:30:00Z'}),/calculating/)
})
test('queue card preserves clinic wall time and accessible state labels',()=>{
  assert.equal(clinicTime('2026-12-10T09:03:17.526'),'09:03')
  assert.equal(queueLabel('VIRTUAL_WAITING'),'Virtual waiting')
  assert.equal(queueLabel('SKIPPED'),'Temporarily skipped')
  assert.equal(queueLabel('IN_CONSULTATION'),'In consultation')
})
test('a virtual token or an unavailable clinic cannot enable Call Next',()=>{
  const v={status:'WAITING',queue_token:'T-016',queue:{eligible:false}}
  assert.equal(canCallNext({},[v]),false)
  assert.equal(canCallNext({},[{...v,checked_in_at:'10:00'}]),false)
  assert.equal(canCallNext({},[{...v,checked_in_at:'10:00',queue:{eligible:true}}]),true)
})
