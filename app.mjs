import {calendarEvent,encodeLink,decodeLink,canonicalZone,friendlyZone,zoneCity,localClock,timelineScale,rank,coverageMinutes,groupRanges,message,validDate,windows,entries,mergeResponses,extractReplies} from './core.mjs'
const app=document.querySelector('#app'), status=document.querySelector('#status'), fallback=document.querySelector('#fallback')
const zone=canonicalZone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
const today=localClock(zone)(Date.now()).slice(0,10)
const $=id=>document.getElementById(id)
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pack=obj=>location.href.split('#')[0]+'#'+encodeLink(obj)
const unpack=url=>decodeLink(new URL(url).hash.slice(1))
const save=m=>localStorage.setItem('common-hour:'+m.id,JSON.stringify(m))
const meeting=id=>JSON.parse(localStorage.getItem('common-hour:'+id)||'null')
const invite=m=>({kind:'invite',id:m.id,title:m.title,date:m.date,duration:m.duration})
const uuid=s=>typeof s==='string' && /^[0-9a-f-]{36}$/i.test(s)
function checkEvent(m){
  if(!uuid(m.id)||typeof m.title!=='string'||!m.title.trim()||m.title.length>80||!validDate(m.date)||![15,30,45,60,90,120].includes(m.duration)) throw Error('Invalid meeting link.')
}
function checkReply(p){
  if(!p || !uuid(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>60||typeof p.zone!=='string') throw Error('Invalid response.')
  if(p.updatedAt!==undefined && (!Number.isSafeInteger(p.updatedAt)||p.updatedAt<0)) throw Error('Invalid response timestamp.')
  windows(p)
}
async function copy(text,feedback){
  fallback.hidden=true
  try{await navigator.clipboard.writeText(text);status.textContent=feedback;return true}
  catch{fallback.hidden=false;fallback.value=text;fallback.select();status.textContent='Select and copy the text below.';return false}
}
function lengthOptions(current=60){
  const lengths=new Map([[30,'30 min'],[60,'1 h'],[90,'1.5 h'],[120,'2 h']])
  if(!lengths.has(current))lengths.set(current,current+' min')
  return [...lengths].map(([n,label])=>'<option value="'+n+'" '+(current===n?'selected':'')+'>'+label+'</option>').join('')
}
function deleteMeeting(id){
  const m=meeting(id)
  if(!m || !confirm('Delete “'+m.title+'” from this browser?'))return
  localStorage.removeItem('common-hour:'+id)
  localStorage.removeItem('common-reply:'+id)
  if(location.hash)location.hash=''
  else launch()
}
const steps=active=>'<ol class="steps">'+[
  ['Share one link','Create a meeting and post the invite in your Discord channel.'],
  ['Everyone adds their hours','Each person enters when they’re free in their own time zone and sends back a reply link.'],
  ['Pick the common hour','Paste the replies in. Common Hour lines everyone up and writes a Discord timestamp that shows in each person’s local time.']
].map(([title,text],i)=>'<li'+(active===i+1?' class="active" aria-current="step"':'')+'><b>'+title+'</b><span>'+text+'</span></li>').join('')+'</ol>'
const stepTag=(n,text)=>'<span class="step-tag">Step '+n+' of 3</span> '+text
const samplePeople=[
  ['Alex','Europe/London','12:00','15:00'],
  ['Min','Asia/Seoul','20:00','23:00'],
  ['Nisha','Asia/Kathmandu','17:45','20:45'],
  ['Sam','America/New_York','09:00','12:00']
]
// Copies the sample into a real meeting in this browser, then opens the invite form so a visitor can add themselves.
function trySample(){
  const m={id:crypto.randomUUID(),title:'Community catch-up (sample)',date:'2027-03-18',duration:60,required:[],
    people:samplePeople.map(([name,zone,start,end])=>({id:crypto.randomUUID(),name,zone,windows:[{date:'2027-03-18',start,end,overnight:false}],updatedAt:0}))}
  save(m)
  // Pre-fill a window around the sample's common hour (13:00–14:00 UTC), shown in the visitor's own time zone.
  const clock=localClock(zone), from=clock(Date.UTC(2027,2,18,12)), to=clock(Date.UTC(2027,2,18,15))
  localStorage.setItem('common-reply:'+m.id,JSON.stringify({zone,windows:[{date:from.slice(0,10),start:from.slice(11),end:to.slice(11),overnight:to.slice(0,10)!==from.slice(0,10)}]}))
  sessionStorage.setItem('common-hour:sample-hint','1')
  location.hash=encodeLink(invite(m))
}
function launch(){
  app.innerHTML='<div class="hero"><div><h1>Find a common hour.</h1><p>Scheduling a Discord call across time zones? Everyone enters their free hours in their own time. Common Hour finds the overlap and gives you one message to post.</p><p class="hero-actions"><a class="button" href="#demo">See a finished example</a><button type="button" class="alt" id="try-sample">Try it with your own hours</button></p></div><a class="sample" href="#demo" aria-label="Sample meeting: Community catch-up, fits 4 of 4"><span class="sample-head">Community catch-up <b class="fit">Fits 4 of 4</b></span><span class="mini-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="sample-zones">London · Seoul · Kathmandu · New York</span><strong>Open the sample meeting →</strong></a></div><h2 class="steps-title">How it works</h2>'+steps()+'<section><h2>Create a meeting</h2><form id="new"><label>Meeting name<input id="title" required maxlength="80" placeholder="Community catch-up"></label><div class="row"><label>Suggested local date<input id="date" type="date" required></label><label>Meeting length<select id="duration">'+lengthOptions()+'</select></label></div><button>Create meeting</button></form></section>'
  const saved=Object.keys(localStorage).filter(key=>key.startsWith('common-hour:')).flatMap(key=>{
    try {const m=JSON.parse(localStorage.getItem(key));checkEvent(m);return [m]} catch {return []}
  })
  if(saved.length){
    saved.sort((a,b)=>b.date.localeCompare(a.date))
    app.insertAdjacentHTML('beforeend','<section><h2>Your meetings</h2>'+saved.map(m=>'<a class="saved" href="#manage='+m.id+'"><strong>'+esc(m.title)+'</strong><span>'+esc(m.date)+' · '+m.people.length+' responses →</span></a><button class="link" data-delete="'+m.id+'">Delete meeting</button>').join('')+'</section>')
  }
  app.querySelectorAll('[data-delete]').forEach(btn=>btn.onclick=()=>deleteMeeting(btn.dataset.delete))
  $('try-sample').onclick=trySample
  $('date').value=today
  $('new').onsubmit=e=>{e.preventDefault();const m={id:crypto.randomUUID(),title:$('title').value.trim(),date:$('date').value,duration:Number($('duration').value),people:[]};try{checkEvent(m);save(m);location.hash='manage='+m.id}catch(err){status.textContent=err.message}}
}
function respond(m){
  const key='common-reply:'+m.id
  const prior=JSON.parse(localStorage.getItem(key)||'null')
  const organizer=meeting(m.id)
  const zones=Array.from(new Set(['UTC',zone,prior?.zone,...(Intl.supportedValuesOf?.('timeZone')||[])].filter(Boolean).map(canonicalZone))).sort()
  const others=organizer?.people.filter(p=>p.id!==prior?.id).length||0
  const intro=organizer
    ?(others?'Add yourself next to the '+others+' '+(others===1?'person':'people')+' already in this meeting. ':'')+'Enter when you’re free in your own time. Your hours are added straight to the meeting.'
    :'You’ve been invited to a '+m.duration+'-minute call. Enter when you’re free in your own time zone; Common Hour converts it for everyone. Then send your reply link back to the organizer.'
  const hint=sessionStorage.getItem('common-hour:sample-hint')?'<p class="explain">We filled in a window around the sample’s best hour, in your time zone. Change it to see how the result moves.</p>':''
  sessionStorage.removeItem('common-hour:sample-hint')
  app.innerHTML=`<p class="eyebrow">${stepTag(2,'Add your hours')}</p><h1>${esc(m.title)}</h1><p class="lede">${esc(intro)}</p>${hint}
    <section><h2>When are you free?</h2><p class="meta">Add up to three time windows.</p><form id="form">
    <p><strong id="zone-label"></strong> · <button class="link" type="button" id="change-zone" aria-expanded="false">Change</button></p>
    <label id="zone-editor" hidden>Search IANA time zones<input id="zone" list="zones" autocomplete="off"></label>
    <datalist id="zones">${zones.map(z=>'<option value="'+esc(z)+'"></option>').join('')}</datalist>
    <label>Your name<input id="name" maxlength="60" required placeholder="As the group knows you"></label><div id="windows"></div>
    <button type="button" class="alt" id="add">+ Add another time</button>
    <button>${organizer?'Save my hours and see the result':'Copy my reply link'}</button></form>
    <p class="meta">${organizer?'Your hours stay in this browser.':'Paste the copied link in the Discord thread or send it to the organizer. Anyone with the link can read your hours.'}</p>
    <div id="sent" class="next" hidden role="status"><strong>Reply link copied.</strong> Now paste it in the Discord thread (or DM it to the organizer). You can come back and change your hours any time.</div></section>`
  $('zone').value=canonicalZone(prior?.zone||zone)
  $('name').value=prior?.name||''
  function updateZone(){
    const selected=$('zone').value.trim()
    try{
      if(!selected || /^[+-]/.test(selected))throw Error()
      
      const field=$('windows').firstElementChild
      const value=k=>field.querySelector('[name='+k+']').value
      let instant
      if(field){
        const w={date:value('date'),start:value('start'),end:value('end'),overnight:field.querySelector('[name=overnight]').checked}
        try{instant=windows({zone:selected,windows:[w]})[0]?.start}catch{/* A window can be incomplete while editing. */}
      }
      $('zone-label').textContent='Your time zone: '+friendlyZone(selected,instant)
      $('zone').setCustomValidity('')
    }catch{
      $('zone-label').textContent='Choose a valid time zone'
      $('zone').setCustomValidity('Choose a valid IANA time zone.')
    }
  }
  $('change-zone').onclick=()=>{
    const editor=$('zone-editor')
    if(!editor.hidden && !$('zone').reportValidity())return
    editor.hidden=!editor.hidden
    $('change-zone').setAttribute('aria-expanded',String(!editor.hidden))
    if(!editor.hidden){$('zone').focus();$('zone').select()}
  }
  $('zone').oninput=updateZone
  const list=$('windows')
  function updateFields(){
    const fields=[...list.children]
    fields.forEach((el,i)=>{
      el.querySelector('legend').textContent='Availability '+(i+1)
      el.querySelector('button').hidden=fields.length===1
    })
    $('add').disabled=fields.length>=3
    updateZone()
  }
  function add(w){
    const field=document.createElement('fieldset')
    field.innerHTML='<legend></legend><div class="row"><label>Local start date<input type="date" name="date" required></label><label>From<input type="time" name="start" required></label><label>Until<input type="time" name="end" required></label></div><label class="check"><input type="checkbox" name="overnight"> Ends the next day</label><small>For midnight, enter 00:00 and select “Ends the next day”.</small><button type="button" class="link">Remove window</button>'
    for(const k of ['date','start','end'])field.querySelector('[name='+k+']').value=w[k]
    field.querySelector('[name=overnight]').checked=!!w.overnight
    field.querySelector('button').onclick=()=>{field.remove();updateFields()}
    list.append(field);updateFields()
    return field
  }
  const blank=()=>({date:m.date,start:'09:00',end:'17:00'})
  for(const w of prior?entries(prior):[blank()])add(w)
  list.onchange=updateZone
  $('add').onclick=()=>add(blank()).querySelector('input').focus()
  $('form').onsubmit=e=>{
    e.preventDefault()
    try{
      const availability=[...list.children].map(field=>{
        const read=k=>field.querySelector('[name='+k+']')
        return {date:read('date').value,start:read('start').value,end:read('end').value,overnight:read('overnight').checked}
      })
      const p={name:$('name').value.trim(),zone:canonicalZone($('zone').value.trim()),windows:availability,id:prior?.id||JSON.parse(localStorage.getItem(key)||'null')?.id||crypto.randomUUID(),updatedAt:Date.now()}
      checkReply(p);localStorage.setItem(key,JSON.stringify(p))
      const reply={kind:'reply',event:m.id,p}
      if(organizer){merge(m,[reply]);sessionStorage.setItem('common-hour:show-result','1');location.hash='manage='+m.id}
      else copy(pack(reply),'Reply link copied. Paste it in Discord.').then(ok=>{$('sent').hidden=!ok})
    }catch(err){status.textContent=err.message}
  }
}
function merge(m,replies){
  const updated=mergeResponses(meeting(m.id)||m,replies)
  save(updated.meeting)
  return updated
}
function importMessages({added,updated,skipped,duplicates,replaced}){
  const lines=[]
  if(added.length)lines.push('Added: '+added.join(', '))
  if(updated.length)lines.push('Updated: '+updated.join(', ')+' (newer reply)')
  if(skipped.length)lines.push('Skipped: older reply from '+skipped.join(', '))
  if(duplicates.length)lines.push('Already have: '+duplicates.join(', '))
  if(replaced.length)lines.push('Replaced: '+replaced.join(', ')+' (same timestamp)')
  return lines
}
function restore(m){
  checkEvent(m)
  if(!Array.isArray(m.people)||!Array.isArray(m.required??[]))throw Error('Invalid meeting backup.')
  m.people.forEach(checkReply)
  if((m.required||[]).some(id=>!m.people.some(p=>p.id===id)))throw Error('Invalid required list.')
  app.innerHTML='<h1>Restore meeting</h1><section><h2>'+esc(m.title)+'</h2><p>'+m.people.length+' responses · '+m.duration+' minutes</p><button id="restore">Restore to this browser</button></section>'
  $('restore').onclick=()=>{
    if(meeting(m.id)&&!confirm('Replace this browser’s copy with the backup?'))return
    save(m);location.replace('#manage='+m.id)
  }
}
function manage(m){
  const n=m.people.length
  app.innerHTML=`<p class="eyebrow">Organizer view</p><h1>${esc(m.title)}</h1><p class="lede">Suggested date (your time) · ${new Intl.DateTimeFormat(undefined,{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"}).format(Date.parse(m.date))} · ${n} ${n===1?'reply':'replies'} so far</p>
    <section><h2>${stepTag(1,'Share the invite')}</h2><p>Post this link in your Discord channel. Each person opens it, enters their hours and replies with a link of their own.</p>
    <button id="share">Copy invite link</button> <a href="${esc(pack(invite(m)))}">Add my own hours</a></section>
    <section><h2>${stepTag(2,'Collect replies')}</h2><label>Paste the Discord conversation (or just the reply links)<textarea id="links" rows="3" placeholder="You can paste the whole thread. Common Hour picks out the reply links for this meeting."></textarea></label>
    <button class="alt" id="merge">Add replies</button>
    <h3>Who has replied (${n})</h3><p class="meta">Tick “Required” for anyone the meeting can’t happen without.</p><div id="roster"></div></section>
    <section id="result"><h2>${stepTag(3,'Pick a time')}</h2><label>Meeting length<select id="length">${lengthOptions(m.duration)}</select></label><div id="options"></div></section>
    <details class="settings"><summary>Backup or delete this meeting</summary><p class="meta">This meeting is saved only in this browser. A backup link lets you open it on another device.</p><button id="backup" class="alt">Copy backup link</button><button id="delete" class="link">Delete meeting</button></details>`
  $('share').onclick=()=>copy(pack(invite(m)),'Invite link copied.')
  $('backup').onclick=()=>copy(pack({kind:'backup',meeting:meeting(m.id)}),'Backup link copied. Anyone with it can read and restore the meeting.')
  $('delete').onclick=()=>deleteMeeting(m.id)
  $('merge').onclick=()=>{
    const {replies,foreign}=extractReplies($('links').value,m.id,checkReply)
    const notices=[]
    if(replies.length){
      const {meeting:updated,report}=merge(m,replies)
      manage(updated)
      notices.push(...importMessages(report))
    }
    if(foreign)notices.push('That link is for a different meeting.')
    status.textContent=notices.join(' · ')||'No response links found.'
  }
  function change(settings){
    const draft=$('links').value
    const next={...meeting(m.id),...settings}
    save(next);manage(next);$('links').value=draft
  }
  $('length').onchange=()=>change({duration:Number($('length').value)})
  $('roster').innerHTML=m.people.length?m.people.map(p=>`<div class="saved"><strong>${esc(p.name)}</strong><label class="check"><input type="checkbox" value="${esc(p.id)}" aria-label="${esc(p.name)} required" ${m.required?.includes(p.id)?'checked':''}> Required</label><button class="link" data-remove="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">Remove</button></div>`).join(''):'No replies yet. Share the invite in step 1, or add your own hours to see how it works.'
  $('roster').onclick=e=>{const id=e.target.dataset.remove;if(id)change({people:m.people.filter(p=>p.id!==id),required:(m.required||[]).filter(x=>x!==id)})}
  $('roster').onchange=()=>change({required:[...$('roster').querySelectorAll(':checked')].map(el=>el.value)})
  showOptions(m)
  // After someone adds their own hours, take them straight to the result they just changed.
  if(sessionStorage.getItem('common-hour:show-result')){
    sessionStorage.removeItem('common-hour:show-result')
    status.textContent='Your hours were added. Here is the updated result.'
    $('result').scrollIntoView()
  }
}
function demo(){
  const people=samplePeople.map(([name,zone,start,end])=>({id:name,name,zone,date:'2027-03-18',start,end}))
  app.innerHTML='<p class="eyebrow">Sample meeting</p><h1>Community catch-up</h1>'+
    '<div class="explain"><p><strong>What you’re looking at:</strong> four friends in London, Seoul, Kathmandu and New York want a 60-minute call on March 18, 2027. Each of them entered when they’re free <em>in their own time zone</em>. Common Hour lined them up and found the hour that works for everyone.</p>'+
    '<p class="hero-actions"><button type="button" id="try-sample">Add your own hours to this sample</button><a href="#">Start a new meeting</a></p></div>'+
    '<section><h2>'+stepTag(2,'What each person sent')+'</h2><p class="meta">Everyone typed their hours in their own local time.</p>'+people.map(p=>'<div class="saved submitted"><strong>'+esc(p.name)+'</strong><span class="submitted-details"><span>'+p.start+'–'+p.end+'</span><small>'+esc(friendlyZone(p.zone,Date.parse(p.date)))+'</small></span></div>').join('')+'</section>'+
    '<section><h2>'+stepTag(3,'The result')+'</h2><div id="options"></div></section>'
  $('try-sample').onclick=trySample
  showOptions({title:'Community catch-up',people,duration:60})
}
function timeline(people,availability,best,duration){
  const spans=[...availability.values()].flat()
  if(!spans.length)return ''
  const {start,end,ticks}=timelineScale(Math.min(...spans.map(w=>w.start)),Math.max(...spans.map(w=>w.end)),zone)
  const position=t=>100*(t-start)/(end-start)
  const label=new Intl.DateTimeFormat(undefined,{timeZone:zone,month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'shortOffset'})
  const tickLabel=new Intl.DateTimeFormat(undefined,{timeZone:zone,hour:'numeric'})
  const grid=ticks.map(t=>'<i class="gridline" style="left:'+position(t)+'%"></i>').join('')
  const band=best?'<i class="band" style="left:'+position(best.from)+'%;width:'+(position(best.from+duration*60000)-position(best.from))+'%"></i>':''
  const rows=people.map(p=>{
    const ranges=availability.get(p.id)
    const description=ranges.map(w=>label.format(w.start)+' to '+label.format(w.end)).join(', ')||'no available minutes'
    const bars=ranges.map(w=>'<i class="bar" style="left:'+position(w.start)+'%;width:'+(position(w.end)-position(w.start))+'%"></i>').join('')
    return '<div class="time-row"><b>'+esc(p.name)+'</b><div class="track" role="img" aria-label="'+esc(p.name+': '+description+' your time')+'">'+grid+band+bars+'</div></div>'
  }).join('')
  const middle=Math.floor((ticks.length-1)/2)
  const labels=ticks.map((t,i)=>`<span class="${i===middle?'axis-middle':''}" style="--at:${position(t)}%">${esc(tickLabel.format(t))}</span>`).join('')
  const audience=best?.count===people.length?'everyone':'the most people'
  const period=duration===60?'hour':duration+'-minute slot'
  const highlight=best?'<small>Highlighted: the '+period+' that works for '+audience+'.</small>':''
  return '<figure><figcaption>Availability · '+esc(friendlyZone(zone,start))+'</figcaption><div class="time-row"><span></span><div class="axis">'+labels+'</div></div>'+rows+highlight+'</figure>'
}
function answer(m,best){
  if(!best)return ''
  const n=m.people.length, everyone=best.count===n
  const when=new Intl.DateTimeFormat(undefined,{timeZone:zone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(best.from)
  const missing=m.people.filter(p=>!best.attendees.includes(p.id)).map(p=>esc(p.name))
  return '<div class="answer'+(everyone?'':' partial')+'"><span class="answer-label">Best time</span><strong>'+esc(when)+'</strong><span>'+esc(friendlyZone(zone,best.from))+' · your time</span><span class="fit">'+(everyone?'Works for all '+n:'Works for '+best.count+' of '+n+' · missing '+missing.join(', '))+'</span><span class="answer-hint">Use <b>Copy for Discord</b> below to post it. Discord shows the time in each reader’s own time zone.</span></div>'
}
function showOptions(m){
  const panel=$('options'), availability=new Map(m.people.map(p=>[p.id,windows(p)]))
  const slots=groupRanges(rank(m.people,m.duration,m.required,availability))
  panel.innerHTML=answer(m,slots[0])+timeline(m.people,availability,slots[0],m.duration)
  if(!slots.length){
    panel.append(m.required?.length?'No full-length option includes every required participant. Adjust the length or required people.':m.people.length?'No response covers the whole call. Ask someone to extend their window.':'Options appear after the first response.')
    return
  }
  const timeFormat=new Intl.DateTimeFormat(undefined,{timeZone:zone,hour:'numeric',minute:'2-digit'})
  const dateFormat=new Intl.DateTimeFormat(undefined,{timeZone:zone,weekday:'short',month:'short',day:'numeric',year:'numeric'})
  const dateTimeFormat=new Intl.DateTimeFormat(undefined,{timeZone:zone,month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
  const dayOf=t=>dateFormat.format(t)
  const viewerClock=localClock(zone)
  const localTimesByZone=new Map(m.people.map(({zone})=>[zone,{
    clock:localClock(zone),
    time:new Intl.DateTimeFormat(undefined,{timeZone:zone,hour:'numeric',minute:'2-digit'})
  }]))
  const full=slots.filter(s=>s.count===m.people.length)
  const bestPartial=slots.find(s=>s.count<m.people.length)?.count
  const partial=slots.filter(s=>s.count===bestPartial)
  panel.insertAdjacentHTML('beforeend','<p class="meta">Local times and invites use the earliest start.</p>')
  const visibleRanges=[...full,...partial]
  const firstDay=dayOf(visibleRanges[0].from)
  const sameDay=visibleRanges.every(s=>dayOf(s.from)===firstDay && dayOf(s.to)===firstDay)
  if(sameDay)panel.insertAdjacentHTML('beforeend','<p class="option-date">'+esc(firstDay)+'</p>')
  for(const [label,rows] of [['Works for everyone',full],['Best partial matches',partial]]){
    if(!rows.length)continue
    const group=document.createElement('div')
    group.innerHTML='<h3>'+label+' <small>('+rows.length+')</small></h3>'
    panel.append(group)
    let shown=0, currentDay
    const more=document.createElement('button')
    more.className='alt'
    function appendPage(){
      more.remove()
      for(const s of rows.slice(shown,shown+5)){
        const day=dayOf(s.from)
        if(!sameDay && day!==currentDay){
          group.insertAdjacentHTML('beforeend','<h4 class="option-date">'+esc(day)+'</h4>')
          currentDay=day
        }
        const earliest=timeFormat.format(s.from)
        const heading=s.from===s.to?earliest:'Any start '+(day===dayOf(s.to)?timeFormat:dateTimeFormat).formatRange(s.from,s.to)
        const missing=m.people.filter(p=>!s.attendees.includes(p.id))
        const missingText=missing.map(p=>{
          const mins=coverageMinutes(availability.get(p.id),s.from,m.duration)
          return esc(p.name)+(mins?' (free '+mins+' of '+m.duration+' min if you start at '+esc(earliest)+')':'')
        }).join(', ')
        const viewerDate=viewerClock(s.from).slice(0,10)
        const localTimes=m.people.map(p=>{
          const busy=!s.attendees.includes(p.id)
          const {clock,time}=localTimesByZone.get(p.zone)
          const localDate=clock(s.from).slice(0,10)
          const dayShift=(Date.parse(localDate)-Date.parse(viewerDate))/86400000
          let dayNote=''
          if(dayShift===1)dayNote=' (next day)'
          else if(dayShift===-1)dayNote=' (previous day)'
          else if(dayShift)dayNote=' ('+Math.abs(dayShift)+' days '+(dayShift>0?'later':'earlier')+')'
          return '<span'+(busy?' class="busy"':'')+'><b>'+esc(p.name)+'</b> '+esc(time.format(s.from)+' '+zoneCity(p.zone)+dayNote)+(busy?' <small>busy</small>':'')+'</span>'
        }).join(' · ')
        const card=document.createElement('article')
        card.className='slot'
        card.innerHTML='<div class="slot-head"><strong>'+esc(heading)+'</strong><span class="fit">Fits '+s.count+' of '+m.people.length+'</span></div>'+
          (missingText?'<p>Missing: '+missingText+'</p>':'')+'<p class="locals">'+localTimes+'</p>'
        const btn=document.createElement('button')
        btn.className='alt';btn.textContent='Copy for Discord'
        btn.onclick=()=>copy(message(m.title,s.t,m.duration),'Discord message copied.')
        const preview=document.createElement('p')
        preview.className='preview';preview.dataset.instant=s.t
        const stamp=new Intl.DateTimeFormat(undefined,{dateStyle:'full',timeStyle:'short',timeZone:zone}).format(s.t)
        preview.append('Discord preview · '+m.title+' · '+stamp+' (',document.createElement('time'),') · '+m.duration+' min')
        refreshPreview(preview)
        const calendar=document.createElement('button')
        calendar.className='link';calendar.textContent='Add to calendar (.ics)'
        calendar.onclick=()=>{
          const file=new Blob([calendarEvent(m.title,s.from,m.duration,m.id||'demo')],{type:'text/calendar;charset=utf-8'})
          const link=document.createElement('a')
          link.href=URL.createObjectURL(file);link.download='common-hour.ics';link.click()
          setTimeout(()=>URL.revokeObjectURL(link.href),1000)
        }
        card.append(btn,calendar,preview);group.append(card)
      }
      shown=Math.min(rows.length,shown+5)
      if(shown<rows.length){more.textContent='Show '+Math.min(5,rows.length-shown)+' more ('+(rows.length-shown)+' remaining)';group.append(more)}
    }
    more.onclick=appendPage
    appendPage()
  }
}
const relative=new Intl.RelativeTimeFormat(undefined,{numeric:'always'})
function refreshPreview(el){
  const seconds=(Number(el.dataset.instant)-Date.now())/1000
  const [unit,scale]=[['day',86400],['hour',3600],['minute',60],['second',1]].find(([,size])=>Math.abs(seconds)>=size)||['second',1]
  el.querySelector('time').textContent=relative.format(Math.round(seconds/scale),unit)
}
setInterval(()=>document.querySelectorAll('.preview').forEach(refreshPreview),1000)
function route(){
  status.textContent='';fallback.hidden=true
  try{const hash=location.hash.slice(1);if(!hash)return launch()
    if(hash==='demo')return demo()
    if(hash==='about'){
      app.innerHTML='<h1>How it works</h1>'+steps()+'<section><h2>Why links instead of accounts?</h2><p>There is no server and no sign-up. The organizer’s meeting stays in their browser, and each person’s hours travel inside their reply link. That makes it free to run and quick to try, but anyone who has a reply link can read the hours in it.</p><p>A backup link holds the whole meeting, so the organizer can open it on another device.</p><p class="hero-actions"><a class="button" href="#demo">See a finished example</a><a href="#">Create a meeting</a></p></section>'
      return
    }
    if(hash.startsWith('manage=')){const m=JSON.parse(localStorage.getItem('common-hour:'+hash.slice(7)));if(!m)throw Error('Open the organizer link in the browser where you created this meeting.');return manage(m)}
    const r=unpack(location.href)
    if(r.kind==='backup')return restore(r.meeting)
    if(r.kind==='invite'){checkEvent(r);return respond(r)}
    if(r.kind==='reply'){const m=JSON.parse(localStorage.getItem('common-hour:'+r.event));if(!m)throw Error('Send this response link to the meeting organizer.');checkReply(r.p);merge(m,[r]);location.replace('#manage='+m.id);return}
    throw Error('Unrecognized link.')
  }catch(err){app.innerHTML='<h1>Meeting link</h1><a href="#">Create a meeting</a>';status.textContent=err.message}
}
window.addEventListener('hashchange',route);route()

window.addEventListener('storage',e=>{if(location.hash.startsWith('#manage=') && e.key==='common-hour:'+location.hash.slice(8)){const draft=$('links')?.value;route();if(draft && $('links'))$('links').value=draft}})
