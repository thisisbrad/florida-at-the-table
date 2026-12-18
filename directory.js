const $ = id => document.getElementById(id);
const fields = ['query','city','stars','availability','sort','date','time'];
const state = {area:'', query:'', city:'', stars:'', availability:'', sort:'stars', date:'', time:''};
const regions = [...document.querySelectorAll('[data-area]')];
const norm = value => String(value).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const collator = new Intl.Collator('en', {sensitivity:'base'});
const fmtDate = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const day = s => fmtDate.format(new Date(s+'T12:00:00Z'));
const weekdayDate = new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
const sampleDate = s => weekdayDate.format(new Date(s+'T12:00:00Z'));
const minutes = s => {const [h,m]=s.split(':').map(Number);return h*60+m;};
const clock = s => {const [h,m]=s.split(':');return (+h%12||12)+':'+m+(+h>=12?' p.m.':' a.m.');};
const matchTimes = (row,dates,target) => dates.flatMap(date=>
  (row.recorded_start_times?.[date]||[]).filter(t=>Math.abs(minutes(t)-minutes(target))<=30).map(time=>({date,time})));
const isTimeIncomplete = (row,dates) => dates.some(date=>{
  const count=row.available_times_by_sample_date?.[date];
  return count==null || count>(row.recorded_start_times?.[date]?.length||0);
});
const plate = '<svg viewBox="0 0 180 110" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><g stroke="#f0bb8e" stroke-width="1.6"><ellipse cx="90" cy="57" rx="53" ry="42"/><ellipse cx="90" cy="57" rx="37" ry="30"/><path d="M20 21v21q0 8 7 8t7-8V21m-7 0v68M153 21v67m0-67q-12 14-12 29h12M70 65q19-34 42-29-4 34-42 29Zm4-2q14-14 36-24m-18 3-3 12m13-7 6 4M63 75q15 2 25-12"/><path d="M96 71c4-4 8-3 10 1-2 4-6 5-10-1Zm-20-29c0-4 3-6 7-6 2 5-1 8-7 6Z"/></g></svg>';
$('hero-art').innerHTML=plate;
const el=(tag,cls,txt)=>{
  const x=document.createElement(tag);
  if(cls)x.className=cls;
  if(txt!=null)x.textContent=txt;
  return x;
};
const button=(label,cls)=>{const b=el('button',cls,label);b.type='button';return b;};
function link(label,href,cls,opts={}){
  const a=el('a',cls,label);
  a.href=href;
  if(href.startsWith('https://')){a.rel='noreferrer';if(opts.newTab)a.target='_blank';}
  return a;
}
function strength(row){
  const values=Object.values(row.available_times_by_sample_date||{});
  const checked=values.filter(v=>typeof v==='number');
  const open=checked.filter(v=>v>0).length;
  return {open,n:checked.length,total:checked.reduce((acc,v)=>acc+v,0),
    status:open?'open':checked.length===values.length&&checked.length?'none':'unknown'};
}
function headline(row){
  const s=strength(row);
  if(s.open)return s.open+' of '+s.n+' checked '+(s.n===1?'date':'dates')+' showed times';
  if(s.status==='none')return 'No times returned in the sample';
  return ({not_released:'Check the next release',policy_only:'Check the booking page',
    experience_unverified:'Chef’s Counter inventory not verified',partial:'Limited sample',
    restricted:'Limited service or release dates',supplement:'Other-date availability only'})[row.booking_evidence]||'Not enough data to compare';
}
function compareAvailability(a,b){
  const A=strength(a),B=strength(b);
  const bucket=s=>s.open?4:s.status==='unknown'?2:1;
  return bucket(B)-bucket(A)||B.open-A.open||B.total-A.total||B.n-A.n||
    a.booking_rank_within_county_star_tier-b.booking_rank_within_county_star_tier||collator.compare(a.name,b.name);
}
function labelBooking(row){
  if(row.booking_provider==='Direct inquiry')return 'Reservation inquiry';
  if(row.booking_evidence==='experience_unverified')return 'Book Chef’s Counter';
  if(new URL(row.booking_url).hostname.endsWith('.opentable.com'))return 'Book on OpenTable';
  if(row.booking_url.includes('exploretock.com'))return 'Book on Tock';
  if(row.booking_url.includes('resy.com'))return 'Book on Resy';
  if(row.booking_url.includes('sevenrooms.com'))return 'Book on SevenRooms';
  if(row.booking_provider==='Disney')return 'Check Disney dining';
  return 'Restaurant reservations';
}
function media(row){
  const node=el('div','media');
  if(!row.photos.length){
    node.classList.add('placeholder');
    node.dataset.color=String([...row.city].reduce((n,i)=>n+i.charCodeAt(0),0)%4);
    node.innerHTML=plate;
    node.append(el('span','origin','Illustration'));
    return node;
  }
  const frames=el('div','gallery');
  if(row.photos.length>1){
    frames.tabIndex=0;frames.setAttribute('role','region');frames.setAttribute('aria-label',row.name+' photo gallery');
  }
  for(const item of row.photos){
    const f=el('div','frame'), i=el('img');
    i.src=item.src;i.alt=item.alt;i.loading='lazy';i.decoding='async';
    i.addEventListener('error',()=>{i.hidden=true; f.classList.add('placeholder');});
    const source=link('Photo credit',item.source_url,'origin');
    source.title=item.credit+' / Wikimedia Commons · '+item.license+' (framed to fit)';
    source.setAttribute('aria-label',source.title+'; view original image');
    f.append(i,source);frames.append(f);
  }
  node.append(frames);
  if(row.photos.length>1){
    const controls=el('div','gallery-controls');
    const prev=button('Previous'), next=button('Next');
    prev.setAttribute('aria-label','Previous photo of '+row.name);
    next.setAttribute('aria-label','Next photo of '+row.name);
    controls.append(prev,next);node.append(controls);
    let at=0;
    function sync(){at=Math.max(0,Math.min(row.photos.length-1,Math.round(frames.scrollLeft/(frames.clientWidth||1))));prev.disabled=at===0;next.disabled=at===row.photos.length-1;}
    const go = n => frames.scrollTo({left:n*frames.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    prev.onclick=()=>go(at-1);next.onclick=()=>go(at+1);frames.addEventListener('scroll',sync,{passive:true});sync();
  }
  return node;
}
function socialGallery(row){
  const posts=(row.instagram_posts||[]).filter(p=>/^https:\/\/www\.instagram\.com\/p\/[\w-]+\/$/.test(p.url));
  if(!posts.length)return null;
  const wrap=el('details','social-gallery'), holder=el('div','social-holder');
  wrap.append(el('summary',null,'Restaurant photos on Instagram ('+posts.length+')'),holder);
  const select=el('div','social-options'), frameBox=el('div','social-frame-box');
  const note=el('p',null,'Instagram loads only when you choose to show a post.');
  let current=0;
  const set=(n)=>{
    current=n;
    for(const [i,b] of [...select.children].entries()) b.setAttribute('aria-pressed',String(i===n));
    const p=posts[n];
    const load=button('Show Instagram post','action secondary');
    const direct=link('Open on Instagram',p.url,'social-direct');
    const caption=el('p','social-caption',p.caption);
    frameBox.replaceChildren(caption,...(p.restaurant_account?[load]:[]),direct);
    load.onclick=()=>{
      const frame=el('iframe');
      frame.src=p.url+'embed/';
      frame.title=p.caption+' from '+row.name+' on Instagram';
      frame.loading='lazy';frame.referrerPolicy='strict-origin-when-cross-origin';
      frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
      frameBox.replaceChildren(caption,frame,direct);
    };
  };
  for(let i=0;i<posts.length;i++){
    const b=button(String(i+1));
    b.setAttribute('aria-label','Select Instagram photo '+(i+1));
    b.onclick=()=>set(i);
    select.append(b);
  }
  if(posts.length>1)holder.append(select);
  holder.append(frameBox);if(posts.some(p=>p.restaurant_account))holder.append(note);set(current);
  return wrap;
}
function card(row,dates,matches){
  const a=el('article','card');a.id=row.id;
  const body=el('div','card-content'), meta=el('div','starline'), score=el('span','rating','★'.repeat(row.stars)+' '+row.stars+' '+(row.stars===1?'star':'stars'));
  score.setAttribute('aria-label',row.stars+' Michelin '+(row.stars===1?'star':'stars'));
  meta.append(score,el('span','cuisine',row.cuisine));
  const title=el('h3','',row.name);title.id='title-'+row.id;a.setAttribute('aria-labelledby',title.id);
  const addr=el('p','address',[row.street,row.location_note||row.city].filter(Boolean).join(' · '));
  const ex=el('div','evidence');ex.dataset.state=strength(row).status;
  ex.append(el('strong',null,headline(row)),el('p',null,row.booking_note));
  if(matches.length){
    const group=el('div','time-match');
    group.append(el('strong',null,'Matching sampled times'));
    for(const {date,time} of matches)group.append(el('p',null,sampleDate(date)+' · '+clock(time)+' ET'));
    ex.prepend(group);
  }
  const exDays=el('details'), list=el('ul');exDays.append(el('summary',null,'Sample dates'));
  for(const d of dates){
    const li=el('li'),v=row.available_times_by_sample_date?.[d];
    li.append(el('span',null,day(d)),el('span',null,v==null?'Not verified':v===0?'No times returned':v+' '+(v===1?'time':'times')));
    list.append(li);
  }
  exDays.append(list);ex.append(exDays);
  const actions=el('div','actions');
  const book=link(labelBooking(row),row.booking_url,'action booking');
  book.target='_self';
  book.setAttribute('aria-label',labelBooking(row)+' for '+row.name);
  actions.append(book);
  if(row.phone){
    const a=link('Call','tel:'+row.phone,'action secondary');
    a.setAttribute('aria-label','Call '+row.name+' at '+row.phone);
    if(row.call_note)a.title=row.call_note;
    actions.append(a);
  }
  const more=el('div','more');
  more.append(link(row.photos.length?'More photos':'See real photos',row.gallery_url));
  const share=button('Copy booking link','inline-btn'), copied=el('span','copy-status');
  copied.setAttribute('role','status');
  share.setAttribute('aria-label','Copy booking link for '+row.name);
  const fallback=el('label','copy-fallback', 'Booking address');
  fallback.hidden=true;
  const address=el('input');
  address.readOnly=true;address.type='url';address.value=row.booking_url;
  fallback.append(address);
  share.onclick=async()=>{
    try{await navigator.clipboard.writeText(row.booking_url);copied.textContent='Link copied';}
    catch{fallback.hidden=false;address.focus();address.select();}
  };
  more.append(share,copied);
  if(row.booking_info_url)more.append(link('Booking info',row.booking_info_url));
  if(row.yelp_photos_url)more.append(link('Yelp photos',row.yelp_photos_url));
  else if(row.yelp_url)more.append(link('Yelp listing and photos',row.yelp_url));
  else if(row.yelp_search_url)more.append(link('Find photos on Yelp',row.yelp_search_url));
  if(row.instagram_profile)more.append(link('Instagram',row.instagram_profile));
  body.append(meta,title,addr,ex,actions,more,fallback);
  const social=socialGallery(row);
  if(social&&!row.photos.length&&row.instagram_posts.some(p=>p.restaurant_account)){
    social.classList.add('card-social');a.append(social,body);
  }else{
    if(social)body.append(social);a.append(media(row),body);
  }
  return a;
}
async function setup(){
  const response=await fetch('./restaurants.json?v=2');
  if(!response.ok)throw new Error('Could not load restaurant details.');
  const data=await response.json();
  const records=data.restaurants;
  const allCities=[...new Set(records.map(r=>r.city))].sort(collator.compare);
  $('total').textContent=records.length;$('cities').textContent=allCities.length;
  for(const city of allCities)$('city').add(new Option(city,city));
  const {dates,party_size,earliest_time,latest_time}=data.reservation_sample;
  for(const date of dates)$('date').add(new Option(sampleDate(date),date));
  for(let i=minutes(earliest_time);i<=minutes(latest_time);i+=30){
    const t=String(Math.floor(i/60)).padStart(2,'0')+':'+String(i%60).padStart(2,'0');
    $('time').add(new Option(clock(t),t));
  }
  $('method-text').textContent='Snapshot checked '+day(data.checked_on)+', '+data.checked_on.slice(0,4)+'. We looked for dinner for '+party_size+' between 5 and 10 p.m. Eastern on '+dates.map(day).join(', ')+', '+dates[0].slice(0,4)+'. Results are not live inventory; use the booking link to check today.';
  const fromUrl=new URL(location.href).searchParams;
  for(const key of fields){
    const value=fromUrl.get(key);if(value===null)continue;
    if($(key).tagName==='SELECT'&&![...$(key).options].some(o=>o.value===value))continue;
    state[key]=value;$(key).value=value;
  }
  if(regions.some(b=>b.dataset.area===fromUrl.get('area')))state.area=fromUrl.get('area');
  function draw(){
    const q=norm(state.query.trim());
    const candidates=records.filter(r=>(!q||norm([r.name,r.city,r.county,r.location_note||'',r.cuisine].join(' ')).includes(q))
      && (!state.area||state.area.split(',').includes(r.county))&&(!state.city||state.city===r.city)
      && (!state.stars||+state.stars===r.stars)&&(!state.availability||state.availability===strength(r).status));
    const checkedDates=state.date?[state.date]:dates;
    const matched=new Map();
    const show=candidates.filter(row=>{
      if(state.time){
        matched.set(row.id,matchTimes(row,checkedDates,state.time));
        return matched.get(row.id).length>0;
      }
      return !state.date || row.available_times_by_sample_date?.[state.date]>0;
    });
    let unknown=0;
    if(state.time)unknown=candidates.filter(row=>!matched.get(row.id).length&&isTimeIncomplete(row,checkedDates)).length;
    else if(state.date)unknown=candidates.filter(row=>row.available_times_by_sample_date?.[state.date]==null).length;
    const groups=new Map();
    for(const row of show){if(!groups.has(row.city))groups.set(row.city,[]);groups.get(row.city).push(row);}
    $('status').textContent=show.length+' '+(show.length===1?'restaurant':'restaurants')+' in '+groups.size+' '+(groups.size===1?'city':'cities')+(unknown?' · '+unknown+' without enough sample data':'');
    const fragment=document.createDocumentFragment();
    if(!show.length){fragment.append(el('p','empty',state.time||state.date?'No matching times in the snapshot. This doesn’t mean restaurants are sold out. Try widening your search or check with the restaurant.':'No restaurants match these filters. Try clearing a filter or picking another city.'));}
    for(const city of [...groups.keys()].sort(collator.compare)){
      const rs=groups.get(city);
      rs.sort(state.sort==='name'?(a,b)=>collator.compare(a.name,b.name):state.sort==='availability'?compareAvailability:(a,b)=>b.stars-a.stars||compareAvailability(a,b));
      const section=el('section','city-group'), head=el('div','spread city-head'), grid=el('div','grid');
      head.append(el('h2',null,city),el('p',null,rs[0].county+' County · '+rs.length));
      for(const row of rs)grid.append(card(row,checkedDates,matched.get(row.id)||[]));
      section.append(head,grid);fragment.append(section);
    }
    $('directory').replaceChildren(fragment);
    for(const b of regions)b.setAttribute('aria-pressed',String(b.dataset.area===state.area));
    const url=new URL(location.href);
    for(const key of [...fields,'area']){
      if(state[key]&&(key!=='sort'||state[key]!=='stars'))url.searchParams.set(key,state[key]);else url.searchParams.delete(key);
    }
    if(location.href!==url.href)history.replaceState(null,'',url);
  }
  $('filters').addEventListener('submit',e=>e.preventDefault());
  for(const key of fields)$(key).addEventListener(key==='query'?'input':'change',e=>{
    state[key]=e.target.value;
    if(key==='city'&&state.city&&state.area&&!records.some(r=>r.city===state.city&&state.area.split(',').includes(r.county)))state.area='';
    draw();
  });
  for(const b of regions)b.onclick=()=>{state.area=b.dataset.area;state.city='';$('city').value='';draw();};
  $('reset').onclick=()=>{for(const key of fields){state[key]=key==='sort'?'stars':'';$(key).value=state[key];}state.area='';draw();};
  document.querySelector('footer a[href="#method"]').addEventListener('click',()=>{$('method').open=true;});
  draw();
}
setup().catch(()=>{$('status').textContent='The restaurant list couldn’t load.';$('directory').append(link('Download the restaurant JSON','./restaurants.json'));});
