(()=>{
const $=id=>document.getElementById(id);
$('year').textContent=new Date().getFullYear();
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const safeColor=(v,fallback)=>/^#[0-9a-fA-F]{6}$/.test(v||'')?v:fallback;
const safeLogo=v=>{try{const u=new URL(v);return u.protocol==='https:'?u.href:''}catch(_e){return ''}};
const form=$('resultForm'),feedback=$('feedback'),button=form.querySelector('button');
function render(data){
 const p=data.report||{},student=data.student||{},results=Array.isArray(data.results)?data.results:[];
 const primary=safeColor(p.primary_color,'#174A8B'),secondary=safeColor(p.secondary_color,'#D4AF37'),logo=safeLogo(p.logo_url);
 document.documentElement.style.setProperty('--school-primary',primary);
 document.documentElement.style.setProperty('--school-secondary',secondary);
 const rows=results.map(r=>'<tr><td>'+esc(r.subject_name)+'</td><td>'+esc(r.ca_score??'—')+'</td><td>'+esc(r.exam_score??'—')+'</td><td>'+esc(r.total_score??'—')+'</td></tr>').join('');
 const name=[student.last_name,student.first_name,student.other_names].filter(Boolean).join(' ');
 $('accessPanel').hidden=true;$('report').hidden=false;
 $('report').innerHTML='<div class="report-head"><div>'+(logo?'<img class="school-result-logo" src="'+esc(logo)+'" alt="School logo">':'')+'<p class="eyebrow">'+esc(data.school?.name||'School')+'</p><h2>Student Academic Report</h2></div><div style="text-align:right"><p>'+esc(data.session?.name||'')+'</p><p>'+esc(data.term||'')+' Term</p></div></div><div class="report-meta"><div>STUDENT NAME<b>'+esc(name)+'</b></div><div>ADMISSION NUMBER<b>'+esc(student.admission_number||'')+'</b></div><div>CLASS<b>'+esc(student.class_name||'—')+'</b></div><div>TERM<b>'+esc(data.term||'')+'</b></div></div><table class="score-table"><thead><tr><th>SUBJECT</th><th>CA</th><th>EXAM</th><th>TOTAL</th></tr></thead><tbody>'+rows+'</tbody></table><div class="summary"><div><small>SUBJECTS</small><strong>'+results.length+'</strong></div><div><small>AVERAGE</small><strong>'+esc(data.average)+'%</strong></div><div><small>GRADE</small><strong>'+esc(data.grade?.grade_label||'—')+'</strong></div></div><div class="remark"><b>Grade remark</b><br>'+esc(data.grade?.remark||'—')+'</div><div class="remark"><b>Class teacher’s comment</b><br>'+esc(data.comments?.class_teacher_comment||'—')+'</div><div class="remark"><b>Principal’s comment</b><br>'+esc(data.comments?.principal_comment||'—')+'</div><p class="school-footer">'+esc(p.footer_text||'')+' · '+esc(p.motto||'')+'</p><p class="hint">Remaining successful PIN uses: <b>'+esc(data.remainingUses)+'</b>. Keep your PIN private.</p><div class="report-actions"><button id="printReport" type="button">Print / Save as PDF</button><button id="backToForm" type="button">Check another result</button></div>';
 $('printReport').addEventListener('click',()=>window.print());
 $('backToForm').addEventListener('click',()=>{$('report').hidden=true;$('accessPanel').hidden=false;form.reset();feedback.textContent='';});
}
form.addEventListener('submit',async e=>{
 e.preventDefault();feedback.textContent='';button.disabled=true;button.textContent='Verifying…';
 const values=Object.fromEntries(new FormData(form));values.schoolSlug=String(values.schoolSlug||'').trim().toLowerCase();values.admissionNumber=String(values.admissionNumber||'').trim().toUpperCase();
 try{
  const response=await fetch('/api/platform/public/result-check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(values)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Unable to verify result access.');
  render(data);
 }catch(error){feedback.textContent=error.message||'Unable to verify result access. Contact the school.';}
 finally{button.disabled=false;button.textContent='View published result';}
});
})();