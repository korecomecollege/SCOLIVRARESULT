(()=>{
const root=document.getElementById('tenantState');
const slug=decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g,'')).toLowerCase();
const escapeHtml=v=>String(v||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function renderUnavailable(title,detail){root.innerHTML='<p class="eyebrow">SCOLIVRA SCHOOL PORTAL</p><h1>'+escapeHtml(title)+'</h1><p>'+escapeHtml(detail)+'</p><a class="primary" href="/">Return to SCOLIVRA</a>'}
function renderSchool(s,logo,motto,primary,secondary){document.documentElement.style.setProperty('--tenant-primary',/^#[0-9a-fA-F]{6}$/.test(primary||'')?primary:'#172f70');document.documentElement.style.setProperty('--tenant-secondary',/^#[0-9a-fA-F]{6}$/.test(secondary||'')?secondary:'#c9a34a');root.innerHTML='<p class="eyebrow">INDEPENDENT SCHOOL WORKSPACE</p>'+(logo?'<img class="tenant-logo" src="'+logo+'" alt="School logo">':'')+'<h1>'+escapeHtml(s.name)+'</h1>'+(motto?'<p class="tenant-motto">'+escapeHtml(motto)+'</p>':'')+'<p class="tenant-description">Your school’s academic workspace is ready. Sign in with an approved school administrator or teacher account to continue.</p><div class="tenant-actions"><a class="primary" href="/login.html?school='+encodeURIComponent(s.slug)+'">School sign in</a><a class="secondary" href="/">SCOLIVRA home</a></div><p class="tenant-foot">Secure, school-scoped access · SCOLIVRA</p>';document.title=s.name+' | SCOLIVRA'}
function previewSchool(){let schools=[];try{schools=JSON.parse(localStorage.getItem('scolivra.preview.schools')||'[]');const apps=JSON.parse(localStorage.getItem('scolivra.preview.schoolApplications')||'[]');if(Array.isArray(apps))schools=schools.concat(apps)}catch(_e){}return Array.isArray(schools)?schools.find(s=>s.slug===slug):null}
fetch('/api/health').then(r=>r.json()).then(health=>{
 if(health.database==='not connected'){
  const demo=previewSchool();
  if(!demo)return renderUnavailable('School portal unavailable','No matching school is present in this browser preview.');
  if(demo.status==='pending')return renderUnavailable('Application under review','This school has submitted an application but has not yet been approved by the SCOLIVRA platform owner.');
  if(demo.status==='suspended'||demo.subscriptionStatus==='suspended')return renderUnavailable('Portal access suspended','This school portal is currently suspended. Contact the SCOLIVRA platform team.');
  if(demo.status!=='approved')return renderUnavailable('Portal unavailable','This school has not been approved.');
  if(demo.subscriptionStatus!=='active')return renderUnavailable('Subscription activation required','The school has been approved. Portal access will begin after subscription activation.');
  let profile={};try{profile=JSON.parse(localStorage.getItem('scolivra.preview.schoolSettings')||'{}')}catch(_e){}
  return renderSchool(demo,profile.slug===slug?profile.logo:'',profile.slug===slug?profile.motto:'',profile.slug===slug?profile.primary:'',profile.slug===slug?profile.secondary:'');
 }
 return fetch('/api/platform/public/schools/'+encodeURIComponent(slug)).then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error||'This school portal is not active.');renderSchool(data.school,'','','','')});
}).catch(error=>renderUnavailable('School portal unavailable',error.message||'The school may still be awaiting approval or subscription activation.'));
})();