(()=> {
const $=id=>document.getElementById(id);
$('year').textContent=new Date().getFullYear();
const STORE_KEY='scolivra.preview.resultPins';const SETTINGS_KEY='scolivra.preview.schoolSettings';const DEFAULT_SCHOOL={name:'Korecome Comprehensive College',slug:'korecome',motto:'Knowledge, character and service',primary:'#2457a6',secondary:'#c9a34a',logo:'',footer:'Striving for excellence'};let school={...DEFAULT_SCHOOL};try{const s=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'null');if(s&&typeof s==='object')school={...school,...s}}catch(_e){}school.name=String(school.name||DEFAULT_SCHOOL.name).slice(0,180);school.motto=String(school.motto||'').slice(0,160);school.footer=String(school.footer||'').slice(0,180);school.primary=/^#[0-9a-fA-F]{6}$/.test(school.primary)?school.primary:DEFAULT_SCHOOL.primary;school.secondary=/^#[0-9a-fA-F]{6}$/.test(school.secondary)?school.secondary:DEFAULT_SCHOOL.secondary;if(!/^data:image\/(png|jpeg|webp);base64,/.test(school.logo||''))school.logo='';const escapeHtml=v=>String(v||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));document.documentElement.style.setProperty('--school-primary',school.primary);document.documentElement.style.setProperty('--school-secondary',school.secondary);
const DEMO_RESULTS={
 'KCC/26/001':{name:'Mariam Adebayo',className:'JSS 1A',subjects:[
 ['Mathematics',32,48,80,'A'],['English Language',29,44,73,'B'],['Basic Science',30,42,72,'B'],['Social Studies',27,39,66,'C'],['Computer Studies',34,45,79,'A'],['Civic Education',31,46,77,'A']
 ],teacher:'A good performance. Maintain this level of commitment and continue to improve.',principal:'Commendable performance. Keep working towards greater achievement.'}
};
const form=$('resultForm');const schoolField=form.elements.school;schoolField.innerHTML='<option value="">Select school</option>';const schoolOption=document.createElement('option');schoolOption.value=school.slug;schoolOption.textContent=school.name+' (sample)';schoolField.appendChild(schoolOption);
form.addEventListener('submit',e=>{
 e.preventDefault();
 const v=Object.fromEntries(new FormData(form)),feedback=$('feedback');
 feedback.textContent='';
 let pins=[];
 try{pins=JSON.parse(localStorage.getItem(STORE_KEY)||'[]')}catch(_e){}
 const pin=pins.find(p=>p.schoolSlug===v.school&&p.admission===v.admission.trim().toUpperCase()&&p.code===v.pin&&p.session===v.session&&p.term===v.term);
 if(!pin){feedback.textContent='No active PIN matches this school, student and result period. Confirm the details with the school.';return;}
 if(pin.status!=='active'){feedback.textContent='This PIN has been revoked or is no longer active. Contact the school.';return;}
 if(pin.expires&&new Date(pin.expires+'T23:59:59')<new Date()){feedback.textContent='This PIN has expired. Contact the school for a new PIN.';return;}
 if(Number(pin.used)>=Number(pin.maxUses)){feedback.textContent='This PIN has reached its maximum number of successful uses. Contact the school.';return;}
 const result=DEMO_RESULTS[pin.admission];
 if(!result){feedback.textContent='A PIN was found, but no demonstration result is available for this student.';return;}
 pin.used=Number(pin.used)+1;
 try{localStorage.setItem(STORE_KEY,JSON.stringify(pins))}catch(_e){feedback.textContent='The browser could not update the demo PIN usage counter. Please enable browser storage and try again.';return;}
 const remaining=Number(pin.maxUses)-pin.used,rows=result.subjects.map(r=>'<tr><td>'+r[0]+'</td><td>'+r[1]+'</td><td>'+r[2]+'</td><td>'+r[3]+'</td><td>'+r[4]+'</td></tr>').join('');
 const average=result.subjects.reduce((n,r)=>n+r[3],0)/result.subjects.length;
 $('accessPanel').hidden=true;$('report').hidden=false;
 $('report').innerHTML='<div class="report-head"><div>'+(school.logo?'<img class="school-result-logo" src="'+school.logo+'" alt="School logo">':'')+'<p class="eyebrow">'+escapeHtml(school.name)+' · SAMPLE REPORT</p><h2>Student Academic Report</h2><p>Demonstration record — not an official school result</p></div><div style="text-align:right"><p>'+v.session+'</p><p>'+v.term+'</p></div></div><div class="report-meta"><div>STUDENT NAME<b>'+result.name+'</b></div><div>ADMISSION NUMBER<b>'+pin.admission+'</b></div><div>CLASS<b>'+result.className+'</b></div><div>TERM<b>'+v.term+'</b></div></div><table class="score-table"><thead><tr><th>SUBJECT</th><th>CA / 40</th><th>EXAM / 60</th><th>TOTAL</th><th>GRADE</th></tr></thead><tbody>'+rows+'</tbody></table><div class="summary"><div><small>SUBJECTS</small><strong>'+result.subjects.length+'</strong></div><div><small>AVERAGE</small><strong>'+average.toFixed(1)+'%</strong></div><div><small>OVERALL GRADE</small><strong>'+(average>=75?'A':average>=65?'B':average>=50?'C':average>=40?'D':'F')+'</strong></div></div><div class="remark"><b>Class teacher’s comment</b><br>'+result.teacher+'</div><div class="remark"><b>Principal’s comment</b><br>'+result.principal+'</div><p class="school-footer">'+school.footer+' · '+school.motto+'</p><p class="hint">Demo PIN uses remaining: <b>'+remaining+' of '+pin.maxUses+'</b>. PIN records and usage are shared with the administrator preview on this browser only.</p><div class="report-actions"><button id="printReport" type="button">Print / Save as PDF</button><button id="backToForm" type="button">Check another result</button></div>';
 $('printReport').addEventListener('click',()=>window.print());
 $('backToForm').addEventListener('click',()=>{$('report').hidden=true;$('accessPanel').hidden=false;form.reset();feedback.textContent=''});
});
})();