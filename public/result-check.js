(()=>{
const $=id=>document.getElementById(id);
$('year').textContent=new Date().getFullYear();
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const safeColor=(v,fallback)=>/^#[0-9a-fA-F]{6}$/.test(v||'')?v:fallback;
const safeLogo=v=>{try{const u=new URL(v);return u.protocol==='https:'?u.href:''}catch(_e){return ''}};
const form=$('resultForm'),feedback=$('feedback'),button=form.querySelector('button');
function render(data){
 const p=data.report||{},student=data.student||{},results=Array.isArray(data.results)?data.results:[];
 const primary=safeColor(p.primary_color,'#17366f'),secondary=safeColor(p.secondary_color,'#c2a15a'),logo=safeLogo(p.logo_url);
 document.documentElement.style.setProperty('--school-primary',primary);
 document.documentElement.style.setProperty('--school-secondary',secondary);
 const name=[student.last_name,student.first_name,student.other_names].filter(Boolean).join(' ');
 const subjects=Array.isArray(data.registeredSubjects)?data.registeredSubjects:[];
 const subjectList=subjects.length?subjects.map(x=>'<li>'+esc(x.subject_name||x.name||'')+'</li>').join(''):'<li>No subject list has been configured for this class.</li>';
 const rows=results.map(r=>'<tr><td>'+esc(r.subject_name)+'</td><td>'+esc(r.ca_score??'—')+'</td><td>'+esc(r.exam_score??'—')+'</td><td>'+esc(r.total_score??'—')+'</td></tr>').join('');
 $('accessPanel').hidden=true;$('report').hidden=false;
 $('report').innerHTML=
  '<div class="report-head"><div>'+(logo?'<img class="school-result-logo" src="'+esc(logo)+'" alt="School logo">':'')+'<p class="eyebrow">'+esc(data.school?.name||'School')+'</p><h2>Student academic record</h2></div><div class="report-session"><b>'+esc(data.session?.name||'')+'</b><span>'+esc(data.term||'')+' Term</span></div></div>'+
  '<section class="student-profile"><h3>Student details</h3><div class="report-meta"><div>STUDENT NAME<b>'+esc(name)+'</b></div><div>ADMISSION NUMBER<b>'+esc(student.admission_number||'')+'</b></div><div>CLASS<b>'+esc(student.class_name||'—')+'</b></div><div>ACADEMIC SESSION<b>'+esc(data.session?.name||'')+'</b></div></div></section>'+
  '<section class="registered-subjects"><h3>Registered subjects</h3><ul>'+subjectList+'</ul></section>'+
  '<section class="published-results"><h3>Published results</h3><table class="score-table"><thead><tr><th>SUBJECT</th><th>CA</th><th>EXAM</th><th>TOTAL</th></tr></thead><tbody>'+rows+'</tbody></table></section>'+
  '<div class="summary"><div><small>SUBJECTS WITH RESULTS</small><strong>'+results.length+'</strong></div><div><small>AVERAGE</small><strong>'+esc(data.average)+'%</strong></div><div><small>OVERALL GRADE</small><strong>'+esc(data.grade?.grade_label||'—')+'</strong></div></div>'+
  '<div class="remark"><b>Overall remark</b><p>'+esc(data.grade?.remark||'—')+'</p></div>'+
  '<div class="remark"><b>Class teacher’s comment</b><p>'+esc(data.comments?.class_teacher_comment||'—')+'</p></div>'+
  '<div class="remark"><b>Principal’s comment</b><p>'+esc(data.comments?.principal_comment||'—')+'</p></div>'+
  '<p class="school-footer">'+esc(p.footer_text||'')+' · '+esc(p.motto||'')+'</p>'+
  '<p class="hint">Remaining successful PIN uses: <b>'+esc(data.remainingUses)+'</b>. Keep your PIN private.</p>'+
  '<div class="report-actions"><button id="printReport" type="button">Print / Save as PDF</button><button id="backToForm" type="button">Back</button></div>';
 $('printReport').addEventListener('click',()=>window.print());
 $('backToForm').addEventListener('click',()=>{$('report').hidden=true;$('accessPanel').hidden=false;form.reset();feedback.textContent='';});
}
form.addEventListener('submit',async e=>{
 e.preventDefault();feedback.textContent='';button.disabled=true;button.textContent='Verifying…';
 const values=Object.fromEntries(new FormData(form));values.schoolSlug=String(values.schoolSlug||'').trim().toLowerCase();values.admissionNumber=String(values.admission||values.admissionNumber||'').trim().toUpperCase();delete values.admission;
 try{
  const response=await fetch('/api/platform/public/result-check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(values)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Unable to verify result access.');
  render(data);
 }catch(error){feedback.textContent=error.message||'Unable to verify result access. Contact the school.';}
 finally{button.disabled=false;button.textContent='View published result';}
});
})();