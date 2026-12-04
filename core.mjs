export const minute = 60000
const day = 86400000
const zoneAliases=new Map(Object.entries({
  'Asia/Katmandu':'Asia/Kathmandu','Asia/Calcutta':'Asia/Kolkata',
  'Asia/Saigon':'Asia/Ho_Chi_Minh','Asia/Rangoon':'Asia/Yangon',
  'Europe/Kiev':'Europe/Kyiv','America/Buenos_Aires':'America/Argentina/Buenos_Aires'
}))
export function canonicalZone(zone){return zoneAliases.get(zone)||zone}
export function zoneCity(zone){return canonicalZone(zone).split('/').at(-1).replaceAll('_',' ')}
export function friendlyZone(zone,instant=Date.now()){
  const id=canonicalZone(zone)
  const offset=new Intl.DateTimeFormat('en',{timeZone:id,timeZoneName:'shortOffset'}).formatToParts(instant).find(x=>x.type==='timeZoneName').value
  return zoneCity(id)+' ('+offset+')'
}
export function localClock(zone) {
  const fmt = new Intl.DateTimeFormat('sv-SE', {timeZone:zone, year:'numeric',month:'2-digit',day:'2-digit', hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  return instant => fmt.format(instant).replace(' ', 'T')
}
export function timelineScale(first,last,zone){
  const hour=60*minute
  const clock=localClock(zone)
  const localMinutes=t=>Number(clock(t).slice(-2))*minute
  const start=first-localMinutes(first)
  const end=last+(hour-localMinutes(last))%hour
  const step=hour*Math.max(1,Math.ceil((end-start)/(6*hour)))
  const ticks=[]
  for(let t=start;t<=end;t+=step){
    // A fractional offset change can shift the next local hour on the UTC axis.
    const tick=t+(hour-localMinutes(t))%hour
    if(tick<=end && localMinutes(tick)===0)ticks.push(tick)
  }
  return {start,end,ticks}
}
export function validDate(s) {
  return /^20\d\d-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s
}
export function entries(p) {
  // Earlier response links encoded a single window with implicit overnight hours.
  return p.windows === undefined
    ? [{date:p.date,start:p.start,end:p.end,overnight:p.overnight??(p.end<p.start)}]
    : p.windows
}
function convertWindow(p,clock) {
  if (!validDate(p.date) || ![p.start,p.end].every(x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x)) || p.start===p.end) throw Error('Enter a date and two different times.')
  const overnight=p.end<p.start
  if(overnight !== (p.overnight===true)) throw Error('For an end before the start, select “Ends the next day”.')
  const midnight=Date.parse(p.date)
  const endDate=new Date(midnight+(overnight?day:0)).toISOString().slice(0,10)
  const start=p.date+'T'+p.start, end=endDate+'T'+p.end
  const spans=[]
  // Scan instants so skipped and repeated wall-clock minutes follow the IANA rules.
  for(let t=midnight-day;t<midnight+3*day;t+=minute){
    const local=clock(t)
    if(local<start || local>=end) continue
    if(spans.at(-1)?.end===t) spans.at(-1).end+=minute
    else spans.push({start:t,end:t+minute})
  }
  return spans
}
export function windows(person) {
  const input=entries(person)
  if(!Array.isArray(input) || input.length<1 || input.length>3) throw Error('Enter one to three availability windows.')
  const clock=localClock(person.zone)
  const sorted=input.flatMap(w=>convertWindow(w,clock)).sort((a,b)=>a.start-b.start)
  const merged=[]
  for(const span of sorted){
    const last=merged.at(-1)
    if(last && last.end>=span.start) last.end=Math.max(last.end,span.end)
    else merged.push(span)
  }
  return merged
}
export function coverageMinutes(spans,start,duration){
  const end=start+duration*minute
  return spans.reduce((sum,w)=>sum+Math.max(0,Math.min(end,w.end)-Math.max(start,w.start))/minute,0)
}
export function rank(people,duration,required=[],availability=new Map(people.map(p=>[p.id,windows(p)]))) {
  const scores=new Map()
  for(const p of people) for(const span of availability.get(p.id)) {
    for(let t=Math.ceil(span.start/(15*minute))*15*minute;t+duration*minute<=span.end;t+=15*minute){
      if(!scores.has(t)) scores.set(t,new Set())
      scores.get(t).add(p.id)
    }
  }
  return Array.from(scores).filter(([,ids])=>required.every(id=>ids.has(id))).map(([t,ids])=>({t,count:ids.size,attendees:[...ids].sort(),missing:people.filter(p=>!ids.has(p.id)).map(p=>p.name)})).sort((a,b)=>b.count-a.count || a.t-b.t)
}
export function groupRanges(slots){
  const ranges=[]
  for(const slot of [...slots].sort((a,b)=>a.t-b.t)){
    const attendees=[...slot.attendees].sort()
    const last=ranges.at(-1)
    if(last && slot.t===last.to+15*minute && attendees.length===last.count && attendees.every((id,i)=>last.attendees[i]===id)){
      last.to=slot.t
    }else{
      ranges.push({...slot,from:slot.t,to:slot.t,attendees})
    }
  }
  return ranges.sort((a,b)=>b.count-a.count || a.from-b.from)
}
export function message(title,t,duration){
  const unix=Math.floor(t/1000)
  return title+' · <t:'+unix+':F> (<t:'+unix+':R>) · '+duration+' min'
}

function nameKey(name){return name.trim().normalize('NFKC').toLowerCase()}
function sameResponse(a,b){
  if(a.id!==b.id || a.name!==b.name || canonicalZone(a.zone)!==canonicalZone(b.zone))return false
  const left=entries(a), right=entries(b)
  return left.length===right.length && left.every((w,i)=>{
    const next=right[i]
    return w.date===next.date && w.start===next.start && w.end===next.end && Boolean(w.overnight)===Boolean(next.overnight)
  })
}
export function mergeResponses(meeting,replies){
  const report={added:[],updated:[],skipped:[],duplicates:[],replaced:[]}
  const people=[...meeting.people], required=new Set(meeting.required||[])
  for(const {p} of replies){
    const matches=people.filter(x=>x.id===p.id || nameKey(x.name)===nameKey(p.name))
    const timestamp=p.updatedAt??0
    const latest=Math.max(...matches.map(x=>x.updatedAt??0))
    if(timestamp<latest){report.skipped.push(p.name);continue}
    if(timestamp===latest && matches.some(x=>(x.updatedAt??0)===timestamp && sameResponse(x,p))){
      if(!report.duplicates.includes(p.name))report.duplicates.push(p.name)
      continue
    }
    // Preserve thread order for conflicting ties, including older links without timestamps.
    const outcome=!matches.length?'added':timestamp>latest?'updated':'replaced'
    report[outcome].push(p.name)
    const mustAttend=matches.some(x=>required.has(x.id))
    for(const x of matches){people.splice(people.indexOf(x),1);required.delete(x.id)}
    people.push({...p,zone:canonicalZone(p.zone)})
    if(mustAttend)required.add(p.id)
  }
  return {meeting:{...meeting,people,required:[...required]},report}
}
function base64url(bytes){
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
function bytesFrom64(text){
  return Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
}
function shortId(uuid){
  const hex=uuid.replaceAll('-','')
  return base64url(Uint8Array.from(hex.match(/../g),pair=>parseInt(pair,16)))
}
function longId(text){
  const bytes=bytesFrom64(text)
  if(bytes.length!==16)throw Error('Invalid link identifier.')
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-')
}
export function encodeLink(r){
  if(r.kind==='backup')return encodeURIComponent(JSON.stringify(r))
  const invite=r.kind==='invite',p=r.p
  const data=invite?[shortId(r.id),r.title,r.date,r.duration]:
    [shortId(r.event),shortId(p.id),p.name,p.zone,p.updatedAt,entries(p).map(w=>[w.date,w.start,w.end,...(w.overnight?[1]:[])])]
  return (invite?'i2.':'r2.')+base64url(new TextEncoder().encode(JSON.stringify(data)))
}
export function decodeLink(hash){
  if(!/^[ir]2\./.test(hash))return JSON.parse(decodeURIComponent(hash))
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytesFrom64(hash.slice(3))))
  if(hash.startsWith('i2.')){
    const [id,title,date,duration]=data
    return {kind:'invite',id:longId(id),title,date,duration}
  }
  const [event,id,name,zone,updatedAt,rows]=data
  const windows=rows.map(([date,start,end,overnight])=>({date,start,end,overnight:overnight===1}))
  return {kind:'reply',event:longId(event),p:{id:longId(id),name,zone,windows,...(updatedAt==null?{}:{updatedAt})}}
}
export function extractReplies(text,eventId,validate){
  const replies=[]
  let foreign=0
  for(const match of text.matchAll(/https?:\/\/[^\s<>#]+#(r2\.[a-z0-9_-]+|%7B[^\s<>]*%7D)(?=[\s<>.,;:!?)\]}`"']|$)/gi)){
    try{
      const r=decodeLink(match[1])
      if(r.kind!=='reply')continue
      if(r.event!==eventId){foreign++;continue}
      validate(r.p)
      replies.push(r)
    }catch{continue}
  }
  return {replies,foreign}
}

export function calendarEvent(title,start,duration,uid,now=Date.now()){
  const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
  const escape=s=>s.replaceAll('\\','\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,char=>'\\'+char)
  // RFC 5545 limits physical lines to 75 octets, including continuation spaces.
  const encoder=new TextEncoder()
  function fold(line){
    let result='',size=0
    for(const char of line){
      const bytes=encoder.encode(char).length
      if(size+bytes>75){result+='\r\n ';size=1}
      result+=char;size+=bytes
    }
    return result
  }
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Common Hour//Meeting//EN','BEGIN:VEVENT',
    'UID:'+uid+'-'+start+'@common-hour','DTSTAMP:'+stamp(now),'DTSTART:'+stamp(start),
    'DTEND:'+stamp(start+duration*minute),'SUMMARY:'+escape(title),'END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n')
}
