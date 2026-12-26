(()=>{
const root=document.getElementById('tenantState');
const slug=decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g,'')).toLowerCase();
const escapeHtml=v=>String(v||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function renderUnavailable(title,detail){
 root.innerHTML='<p class="eyebrow">SCOLIVRA SCHOOL PORTAL</p><h1>'+escapeHtml(title)+'</h1><p>'+escapeHtml(detail)+'</p><a class="primary" href="/">Return to SCOLIVRA</a>';
}
function renderSchool(s,logo,motto,primary,secondary){
 document.documentElement.style.setProperty('--tenant-primary',/^#[0-9a-fA-F]{6}$/.test(primary||'')?primary:'#172f70');
 document.documentElement.style.setProperty('--tenant-secondary',/^#[0-9a-fA-F]{6}$/.test(secondary||'')?secondary:'#c9a34a');
 root.innerHTML='<p class="eyebrow">SCHOOL PORTAL</p>'+
  (logo?'<img class="tenant-logo" src="'+escapeHtml(logo)+'" alt="School logo">':'')+
  '<h1>'+escapeHtml(s.name)+'</h1>'+
  (motto?'<p class="tenant-motto">'+escapeHtml(motto)+'</p>':'')+
  '<p class="tenant-description">Sign in with the account details provided by your school.</p>'+
  '<div class="tenant-actions"><a class="primary" href="/login.html?school='+encodeURIComponent(s.slug)+'">School sign in</a><a class="secondary" href="/result-check.html">Student result access</a></div>'+
  '<p class="tenant-foot">Secure school workspace · SCOLIVRA</p>';
 document.title=s.name+' | SCOLIVRA';
}
async function loadSchool(){
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw new Error('This school portal address is not valid.');
 const healthResponse=await fetch('/api/health');
 const health=await healthResponse.json().catch(()=>({}));
 if(!healthResponse.ok||health.database!=='connected')throw new Error('The school portal is temporarily unavailable. Please try again shortly.');
 const response=await fetch('/api/platform/public/schools/'+encodeURIComponent(slug));
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||'This school portal is not active. It may still be awaiting approval or subscription activation.');
 const school=data.school;
 if(!school)throw new Error('School portal details could not be loaded.');
 renderSchool(school,school.logo_url,school.motto,school.primary_color,school.secondary_color);
}
loadSchool().catch(error=>renderUnavailable('School portal unavailable',error.message||'The school may still be awaiting approval or subscription activation.'));
})();
