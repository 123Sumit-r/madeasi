import test from 'node:test'
import assert from 'node:assert/strict'
import { bookingTarget, searchPath, filterChoices, locationOptions } from '../src/account/discovery.js'

const today = '2026-12-31'

test('only supported search filters and values are available', () => {
  const options = { doctorCities:['East'], visits:['TELECONSULT'], languages:['Urdu'],
    hospitals:[{city:'East',type:'CLINIC',locality:'Park',pin:'012345'},{city:'East',type:'CLINIC'}] }
  const doctors = filterChoices(options,true)
  assert.deepEqual(doctors.map(c=>c.name),['city','availability','language','visit'])
  assert.deepEqual(doctors.at(-1).values,['TELECONSULT'])
  assert.deepEqual(doctors[2].values,['Urdu'])
  assert.deepEqual(filterChoices(options,false).map(c=>c.name),['location','type'])
  assert.deepEqual(locationOptions(options.hospitals),['East','Park','012345'])
  assert.deepEqual(filterChoices({},true)[2].values,[])
})

test('both hospital search criteria survive encoding and pagination', () => {
  const path = searchPath('hospitals',{location:'Sector 4',q:'Clinic & Care',type:'PRIVATE'},1)
  assert.deepEqual(Object.fromEntries(new URLSearchParams(path.split('?')[1])),
    {page:'1',size:'6',location:'Sector 4',q:'Clinic & Care',type:'PRIVATE'})
})
const doctor = { id:3, hospitalId:4, hospital:'Test', city:'Delhi', next:'2027-01-03T09:00:00' }

test('search keeps zero fees, encodes terms and excludes inactive dates', () => {
  const params = new URLSearchParams(searchPath('doctors', {
    minFee:0, q:' A & B ', date:today, sort:'FEE_DESC', hospitalId:4,
  },2,today).split('?')[1])
  assert.deepEqual(Object.fromEntries(params), {page:'2',size:'6',minFee:'0',q:'A & B',sort:'FEE_DESC',hospitalId:'4'})
})
test('availability dates use the same day for filtering and booking', () => {
  for (const [availability,expected] of [['today',today],['tomorrow','2027-01-01'],['custom','2027-01-08']]) {
    const filters={availability,date:'2027-01-08',visit:'FOLLOW_UP'}
    assert.ok(searchPath('doctors',filters,0,today).includes('date='+expected))
    const state=bookingTarget(doctor,filters,true,today).discovery
    assert.equal(state.date,expected)
    assert.equal(state.visit,'FOLLOW_UP')
  }
})
test('unfiltered profile starts today and booking starts on next available day', () => {
  assert.equal(bookingTarget(doctor,{},false,today).discovery.date,today)
  assert.equal(bookingTarget(doctor,{},true,today).discovery.date,'2027-01-03')
})
