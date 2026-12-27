(()=>{
 const token=sessionStorage.getItem('scolivra_student_token');if(!token){location.replace('/student-login.html');return;}
 const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 async function load(){
  const r=await fetch('/api/student/result',{headers:{Authorization:'Bearer '+token}}),d=await r.json();
  if(r.status===401){sessionStorage.removeItem('scolivra_student_token');location.replace('/student-login.html');return;}
  if(!r.ok)throw Error(d.error||'Unable to load result');
  const s=d.student,name=[s.last_name,s.first_name,s.other_names].filter(Boolean).join(' ');
  $('studentName').textContent=name;$('studentSchool').textContent=s.school_name;
  $('studentDetails').textContent=[s.admission_number,s.class_name,s.department].filter(Boolean).join(' · ');
  $('studentTerm').textContent=s.session_name+' · '+s.term+' term';
  if(!d.results.length){$('studentMessage').textContent='Your result has not been published yet. Contact your school if you believe it should be available.';$('studentResult').innerHTML='<p class="student-empty">No published subject results are available for this card yet.</p>';return;}
  $('studentMessage').textContent='Official published result';
  $('studentResult').innerHTML='<div class="student-table-wrap"><table class="student-result-table"><thead><tr><th>Subject</th><th>CA</th><th>Exam</th><th>Total</th></tr></thead><tbody>'+d.results.map(x=>'<tr><td>'+esc(x.subject_name)+'</td><td>'+esc(x.ca_score)+'</td><td>'+esc(x.exam_score)+'</td><td>'+esc(x.total_score)+'</td></tr>').join('')+'</tbody></table></div><section class="student-summary"><div><small>SUBJECTS PUBLISHED</small><strong>'+d.results.length+'</strong></div><div><small>TOTAL SCORE</small><strong>'+esc(d.overall_total)+'</strong></div><div><small>AVERAGE</small><strong>'+esc(d.overall_average)+'%</strong></div></section>';
  if(d.class_teacher_comment){$('studentComments').hidden=false;$('studentClassComment').textContent=d.class_teacher_comment;}
 }
 $('studentLogout').addEventListener('click',()=>{sessionStorage.removeItem('scolivra_student_token');location.href='/student-login.html';});
 $('studentPrint').addEventListener('click',()=>window.print());
 load().catch(e=>{$('studentMessage').textContent=e.message;});
})();
