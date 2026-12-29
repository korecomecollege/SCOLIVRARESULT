(()=>{
 const token=sessionStorage.getItem('scolivra_student_token');
 if(!token){location.replace('/student-login.html');return;}
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=v=>{const n=Number(v);return Number.isFinite(n)?n.toFixed(2).replace(/\.00$/,''):'—';};
 async function load(){
  const response=await fetch('/api/student/result',{headers:{Authorization:'Bearer '+token}});
  const data=await response.json();
  if(response.status===401){sessionStorage.removeItem('scolivra_student_token');location.replace('/student-login.html');return;}
  if(!response.ok)throw Error(data.error||'Unable to load result. Please try again.');
  const s=data.student||{};
  const fullName=[s.last_name,s.first_name,s.other_names].filter(Boolean).join(' ')||'Student';
  $('studentSchool').textContent=s.school_name||'School workspace';let favicon=document.querySelector('link[rel="icon"]');if(s.logo_url){if(!favicon){favicon=document.createElement('link');favicon.rel='icon';document.head.appendChild(favicon);}favicon.removeAttribute('type');favicon.href=s.logo_url;}else if(favicon){favicon.remove();}const schoolBrand=document.querySelector('.student-wordmark');if(schoolBrand){schoolBrand.removeAttribute('href');schoolBrand.innerHTML=s.logo_url?'<img class="student-school-logo" src="'+esc(s.logo_url)+'" alt="'+esc(s.school_name||'School logo')+'"><span>'+esc(s.school_name||'')+'</span>':'<span>'+esc(s.school_name||'School workspace')+'</span>';}
  $('reportSchoolName').textContent=s.school_name||'School';const footerSchool=$('reportFooterSchool');if(footerSchool)footerSchool.textContent=s.school_name||'School';
  const logo=$('reportSchoolLogo');if(s.logo_url){logo.src=s.logo_url;logo.hidden=false;}else{logo.removeAttribute('src');logo.hidden=true;}
  $('reportSchoolContact').textContent=[s.address,s.contact_phone,s.contact_email].filter(Boolean).join(' · ');
  $('studentName').textContent=fullName;
  $('studentAdmission').textContent=s.admission_number||'—';
  $('studentClass').textContent=s.class_name||'—';
  $('studentDepartment').textContent=s.department||'—';
  $('studentTerm').textContent=[s.session_name,s.term? s.term+' term':''].filter(Boolean).join(' · ');
  if(!Array.isArray(data.results)||!data.results.length){
   $('studentMessage').textContent='Your result has not been published yet. Contact your school if you believe it should be available.';
   return;
  }
  $('studentMessage').textContent='';
  $('studentReport').hidden=false;
  $('studentResult').innerHTML='<div class="student-table-wrap"><table class="student-result-table"><thead><tr><th>SUBJECT</th><th>CONTINUOUS ASSESSMENT</th><th>EXAMINATION</th><th>TOTAL</th><th>GRADE</th></tr></thead><tbody>'+data.results.map(item=>'<tr><td>'+esc(item.subject_name)+'</td><td>'+esc(number(item.ca_score))+'</td><td>'+esc(number(item.exam_score))+'</td><td><strong>'+esc(number(item.total_score))+'</strong></td><td><strong>'+esc(item.grade||'—')+'</strong><small>'+esc(item.grade_remark||'')+'</small></td></tr>').join('')+'</tbody></table></div>';
  $('summarySubjects').textContent=String(data.results.length);
  $('summaryTotal').textContent=number(data.overall_total);
  $('summaryAverage').textContent=data.overall_average==null?'—':number(data.overall_average)+'%';
  if(data.principal_comment){$('studentPrincipalComments').hidden=false;$('studentPrincipalComment').textContent=data.principal_comment;}
  if(data.class_teacher_comment){
   $('studentComments').hidden=false;
   $('studentClassComment').textContent=data.class_teacher_comment;
  }
 }
 $('studentLogout').addEventListener('click',()=>{sessionStorage.removeItem('scolivra_student_token');location.href='/student-login.html';});
 $('studentPrint').addEventListener('click',()=>window.print());
 load().catch(error=>{$('studentMessage').textContent=error.message;});
})();