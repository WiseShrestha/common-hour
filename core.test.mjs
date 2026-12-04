import test from 'node:test'
import assert from 'node:assert/strict'
import {rank,message} from './core.mjs'
const person=(name,zone,start,end,date='2026-12-10')=>({id:name,name,zone,date,start,end})
const london=person('Alex','Europe/London','09:00','11:00')
const seoul=person('Min','Asia/Seoul','18:00','20:00')
const full=(people,duration=60)=>rank(people,duration).filter(s=>s.count===people.length).map(s=>new Date(s.t).toISOString().slice(0,16))
test('London and Seoul share five full-hour starts',()=>assert.deepEqual(full([london,seoul]),['09:00','09:15','09:30','09:45','10:00'].map(t=>'2026-12-10T'+t)))
test('Touching windows return named partial matches',()=>{const people=[london,{...seoul,start:'20:00',end:'21:00'}];assert.deepEqual(full(people),[]);assert.deepEqual(rank(people,60)[0].missing,['Min'])})
test('Four of five and the missing name',()=>{const people=['A','B','C','D'].map(name=>({...london,name,id:name}));people.push({...london,id:'Alex',start:'15:00',end:'16:00'});assert.deepEqual(rank(people,60)[0].missing,['Alex']);assert.equal(rank(people,60)[0].count,4)})
test('Seoul overnight overlaps late London on December 10',()=>assert.deepEqual(full([person('Min','Asia/Seoul','22:00','02:00'),{...london,start:'16:00',end:'17:00'}]),['2026-12-10T16:00']))
test('Independent local dates describe the same instant',()=>assert.deepEqual(full([{...london,start:'23:00',end:'00:00'},person('Min','Asia/Seoul','08:00','09:00','2026-12-11')]),['2026-12-10T23:00']))
test('US–UK mismatch and return to five hours',()=>{for(const [date,start,end] of [['2027-03-18','13:00','14:00'],['2027-04-01','14:00','15:00']])assert.equal(full([person('NY','America/New_York','09:00','10:00',date),person('UK','Europe/London',start,end,date)]).length,1)})
test('India and Nepal align on the UTC grid',()=>assert.deepEqual(full([person('IN','Asia/Kolkata','09:00','10:00'),person('NP','Asia/Kathmandu','09:15','10:15')]),['2026-12-10T03:30']))
test('DST skips and repeats real instants',()=>{assert.deepEqual(full([person('NY','America/New_York','02:00','03:00','2027-03-14')]),[]);assert.deepEqual(full([person('NY','America/New_York','01:00','02:00','2027-11-07')]),['2027-11-07T05:00','2027-11-07T05:15','2027-11-07T05:30','2027-11-07T05:45','2027-11-07T06:00'])})
test('Both Discord styles use identical Unix seconds',()=>assert.equal(message('Catch-up',1800000000000,60),'Catch-up · <t:1800000000:F> (<t:1800000000:R>) · 60 min'))

import {windows,extractReplies,mergeResponses} from './core.mjs'
const availability=(date,start,end,overnight=false)=>({date,start,end,overnight})
const bounds=(zone,...ranges)=>windows({zone,windows:ranges}).map(s=>[s.start,s.end].map(t=>new Date(t).toISOString().slice(0,16)))
test('Explicit Seoul overnight produces one continuous four-hour span',()=>{
  assert.deepEqual(bounds('Asia/Seoul',availability('2027-03-13','22:00','02:00',true)),[['2027-03-13T13:00','2027-03-13T17:00']])
  assert.throws(()=>bounds('Asia/Seoul',availability('2027-03-13','22:00','02:00')),/next day/)
})
test('New York spring transition uses March 14 offsets on both sides',()=>{
  assert.deepEqual(bounds('America/New_York',availability('2027-03-14','01:30','03:30')),[['2027-03-14T06:30','2027-03-14T07:30']])
})
test('London spring transition uses March 28 offsets on both sides',()=>{
  assert.deepEqual(bounds('Europe/London',availability('2027-03-28','00:30','02:30')),[['2027-03-28T00:30','2027-03-28T01:30']])
})
test('Seoul and Los Angeles each select their own local Saturday',()=>{
  const saturday=availability('2027-01-09','00:00','01:00')
  assert.deepEqual(bounds('Asia/Seoul',saturday),[['2027-01-08T15:00','2027-01-08T16:00']])
  assert.deepEqual(bounds('America/Los_Angeles',saturday),[['2027-01-09T08:00','2027-01-09T09:00']])
})
test('Adjacent windows combine, duplicates count once, gaps stay unavailable',()=>{
  const w=(start,end)=>availability(london.date,start,end)
  const p={...london,windows:[w('10:00','10:30'),w('09:30','10:00'),w('11:00','11:30')]}
  assert.deepEqual(full([p]),['2026-12-10T09:30'])
  assert.equal(rank([p],90).length,0)
  assert.equal(rank([{...p,windows:[p.windows[0],p.windows[0]]}],30)[0].count,1)
  assert.throws(()=>windows({...p,windows:[...p.windows,p.windows[0]]}),/three/)
})
test('Required participants filter before ranking',()=>{
  const later={...london,id:'Sam',name:'Sam',start:'13:00',end:'14:00'}
  assert.deepEqual(rank([london,seoul,later],60,['Sam']).map(s=>s.count),[1])
  assert.deepEqual(rank([london,later],60,['Sam',london.id]),[])
})
test('Discord paste accepts mixed links and newest named reply in any order',()=>{
  const r=(event,id,name,updatedAt)=>({kind:'reply',event,p:{...london,id,name,updatedAt}})
  const link=r=>'https://example.org/#'+encodeURIComponent(JSON.stringify(r))
  const old=r('poll','1','Alex',20),next=r('poll','2',' alex ',30)
  const text='Hi <'+link(next)+'>, '+link(r('other','3','Sam',40))+'\n'+link(old)+'. https://example.org/blog'
  const {replies,foreign}=extractReplies(text,'poll',()=>{})
  assert.equal(foreign,1)
  assert.equal(replies.length,2)
  const {meeting:m,report}=mergeResponses({people:[old.p],required:['1']},replies)
  assert.deepEqual(report,{added:[],updated:[next.p.name],skipped:[old.p.name],duplicates:[],replaced:[]});assert.deepEqual(m.people,[next.p]);assert.deepEqual(m.required,['2'])
})

import {groupRanges,minute} from './core.mjs'
const sampleSlot=(n,attendees)=>({t:n*minute,count:attendees.length,attendees,missing:[]})
test('Adjacent starts merge regardless of attendee ordering',()=>{
  const [r]=groupRanges([sampleSlot(15,['a','b']),sampleSlot(0,['b','a'])])
  assert.deepEqual([r.from,r.to],[0,15*minute])
})
test('Different attendees split a range',()=>assert.equal(groupRanges([sampleSlot(0,['a']),sampleSlot(15,['b'])]).length,2))
test('A missing quarter-hour splits a range',()=>assert.equal(groupRanges([sampleSlot(0,['a']),sampleSlot(30,['a'])]).length,2))
import {coverageMinutes} from './core.mjs'
test('Near misses count only available minutes inside the chosen call',()=>{
  const spans=[{start:-minute,end:30*minute},{start:31*minute,end:70*minute}]
  assert.equal(coverageMinutes(spans,0,60),59)
  assert.equal(coverageMinutes(spans,80*minute,60),0)
})
test('Explicit midnight closes at the next local day',()=>{
  assert.deepEqual(bounds('Asia/Seoul',availability('2027-03-18','23:00','00:00',true)),[['2027-03-18T14:00','2027-03-18T15:00']])
})
import {canonicalZone,friendlyZone} from './core.mjs'
test('Legacy IANA spellings normalize on import and in timezone labels',()=>{
  assert.equal(canonicalZone('Europe/Kiev'),'Europe/Kyiv')
  assert.equal(friendlyZone('Asia/Katmandu',0).split(' (')[0],'Kathmandu')
  assert.equal(friendlyZone('Asia/Katmandu',Date.UTC(2027,2,18)),'Kathmandu (GMT+5:45)')
  assert.equal(mergeResponses({people:[]},[{p:{...london,zone:'Asia/Calcutta'}}]).meeting.people[0].zone,'Asia/Kolkata')
})
import {encodeLink,decodeLink} from './core.mjs'
const event='28718188-539b-46ca-97c6-debe0f1223be'
const personId='88640827-9549-46dd-aa0e-29042d03a754'
test('Compact invite and reply round-trip Unicode and overnight windows',()=>{
  const invite={kind:'invite',id:event,title:'한밤 · Café',date:'2027-03-18',duration:60}
  const reply={kind:'reply',event,p:{id:personId,name:'민',zone:'Asia/Seoul',updatedAt:123,windows:[availability(invite.date,'22:00','02:00',true)]}}
  for(const r of [invite,reply]){
    assert.deepEqual(decodeLink(encodeLink(r)),r)
    assert.ok(encodeLink(r).length<encodeURIComponent(JSON.stringify(r)).length*.65)
  }
  assert.deepEqual(extractReplies('Sam: <https://example.org/#'+encodeLink(reply)+'>.',event,()=>{}).replies,[reply])
})
test('Old percent-encoded invites and single-window replies still open and import',()=>{
  const old={kind:'reply',event,p:{...london,id:personId}}
  const fragment=encodeURIComponent(JSON.stringify(old))
  assert.deepEqual(decodeLink(fragment),old)
  assert.deepEqual(extractReplies('https://example.org/#'+fragment,event,()=>{}).replies,[old])
  const invite={kind:'invite',id:event,title:'Call',date:london.date,duration:60}
  assert.deepEqual(decodeLink(encodeURIComponent(JSON.stringify(invite))),invite)
})
import {calendarEvent} from './core.mjs'
test('Calendar export uses UTC, escapes titles and folds Unicode on byte boundaries',()=>{
  const text=calendarEvent('Café, '+ '민'.repeat(50),0,60,'demo',0)
  assert.match(text,/DTEND:19700101T010000Z/)
  assert.ok(text.replaceAll('\r\n ','').includes('SUMMARY:Café\\, '+'민'.repeat(50)))
  assert.ok(text.split('\r\n').every(line=>Buffer.byteLength(line)<=75))
})

test('Pasting the same reply twice reports a duplicate, including legacy links',()=>{
  for(const updatedAt of [123,undefined]){
    const p={...london,id:personId,name:'Sam',updatedAt}
    const meeting={people:[],required:[]}
    const merged=mergeResponses(meeting,[{p},{p:structuredClone(p)}])
    assert.deepEqual(merged.meeting.people,[p])
    assert.deepEqual(merged.report,{added:['Sam'],updated:[],skipped:[],duplicates:['Sam'],replaced:[]})
    const sameWindows={...p,windows:[availability(p.date,p.start,p.end)]}
    assert.deepEqual(mergeResponses(merged.meeting,[{p:sameWindows}]).report.duplicates,['Sam'])
  }
})
test('Only strictly newer timestamps report updates',()=>{
  const p={...london,updatedAt:123}
  const sameTime={...p,end:'12:00'}
  const tie=mergeResponses({people:[p]},[{p:sameTime}])
  assert.deepEqual(tie.report.updated,[])
  assert.deepEqual(tie.report.replaced,[p.name])
  assert.deepEqual(tie.meeting.people,[sameTime])
  const newer=mergeResponses(tie.meeting,[{p:{...sameTime,updatedAt:124}}])
  assert.deepEqual(newer.report.updated,[p.name])
})

import {timelineScale,localClock} from './core.mjs'
test('Timeline ticks are equally spaced on local hours with a fractional UTC offset',()=>{
  const zone='Asia/Kathmandu'
  const {start,end,ticks}=timelineScale(Date.parse('2027-03-18T10:30Z'),Date.parse('2027-03-18T14:30Z'),zone)
  const clock=localClock(zone)
  assert.equal(clock(start),'2027-03-18T16:00')
  assert.equal(clock(end),'2027-03-18T21:00')
  assert.deepEqual(ticks.map(t=>clock(t).slice(-5)),['16:00','17:00','18:00','19:00','20:00','21:00'])
  assert.ok(ticks.slice(1).every((t,i)=>t-ticks[i]===60*minute))
})
