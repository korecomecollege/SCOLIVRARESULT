(()=>{
let token=sessionStorage.getItem('scolivra_token');if(!token){location.replace('/login.html');return;}
const $=id=>document.getElementById(id);let activeView='overview';const state={user:null,school:null,sessions:[],classes:[],subjects:[],students:[],teachers:[],assignments:[],results:[],schools:[],subscriptions:[],configuration:null,myClass:{classes:[],students:[]},progressionCandidates:[],progressionSourceSessionId:null,progressionTargetSessionId:null,progressionHistory:null,resultPins:[]};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=async(path,opts={})=>{const r=await fetch('/api/'+path,{...opts,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(opts.headers||{})}});const d=await r.json().catch(()=>({}));if(r.status===401){sessionStorage.removeItem('scolivra_token');location.replace('/login.html');throw Error('Session expired. Sign in again.');}if(!r.ok)throw Error(d.error||'Request failed');return d;};
const notice=(msg,error=false)=>{$('notice').textContent=msg;$('notice').className='notice show'+(error?' error':'');};
const form=(title,fields,submit,label='Save')=>'<div class="tile"><h3>'+title+'</h3><form class="form-grid" data-action="'+submit+'">'+fields.map(f=>'<label>'+f.label+(f.options?'<select name="'+f.name+'" '+(f.required?'required':'')+'><option value="">Select…</option>'+f.options.map(o=>'<option value="'+esc(o.value)+'">'+esc(o.label)+'</option>').join('')+'</select>':'<input name="'+f.name+'" type="'+(f.type||'text')+'" '+(f.required?'required':'')+' '+(f.min?'min="'+f.min+'"':'')+' '+(f.max?'max="'+f.max+'"':'')+' '+(f.step?'step="'+f.step+'"':'')+' placeholder="'+esc(f.placeholder||'')+'">')+'</label>').join('')+'<div class="form-actions"><button class="primary">'+label+'</button></div></form></div>';
const table=(heads,rows)=>rows.length?'<table class="data-table"><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>':'<p class="empty">No records available yet.</p>';
const pill=s=>'<span class="pill '+esc(s)+'">'+esc(s)+'</span>';
async function boot(){
 try{
  const d=await api('platform/me');state.user=d.user;
  const role=state.user.role;
  $('identity').textContent=state.user.full_name+' · '+role.replace('_',' ');
  $('roleText').textContent=role==='platform_owner'?'Platform administration':role==='school_admin'?'School administration':'Teacher workspace';
  if(role==='platform_owner')await loadOwner();else await loadSchool();
  configureNavigation();
  showView(activeView);
 }catch(e){notice(e.message,true);}
}
async function loadOwner(){
 const [a,b,c]=await Promise.all([api('platform/owner/schools'),api('platform/owner/subscriptions'),api('platform/owner/audit')]);
 state.schools=a.schools;state.subscriptions=b.subscriptions;state.audit=c.events||[];
 const activeSubs=b.subscriptions.filter(x=>x.status==='active'&&new Date(x.ends_at)>new Date()).length;
 $('stats').innerHTML=[
  ['Schools',a.schools.length],
  ['Awaiting approval',a.schools.filter(x=>x.status==='pending').length],
  ['Active subscriptions',activeSubs],
  ['Suspended',a.schools.filter(x=>x.status==='suspended').length]
 ].map(x=>'<div class="stat"><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>').join('');
 $('overviewContent').innerHTML=
  '<div class="tile"><h2>Platform at a glance</h2><p>Manage school applications, subscriptions and access from one place.</p><div class="quick-links"><button class="action-btn" data-open-view="schools">Review school applications</button><button class="action-btn" data-open-view="subscriptions">Manage subscriptions</button></div></div>'+
  '<div class="tile"><h3>Recent school applications</h3>'+table(['School','Portal','Status','Subscription'],a.schools.slice(0,6).map(s=>'<tr><td>'+esc(s.name)+'</td><td>/'+esc(s.slug)+'</td><td>'+pill(s.status)+'</td><td>'+pill(s.subscription_status)+'</td></tr>'))+'</div>';
 $('schoolsContent').innerHTML='<div class="tile"><h2>School applications</h2><p>Approve eligible schools or suspend access when necessary. School records are retained.</p>'+table(['School','Portal','Contact','Students','Teachers','School status','Subscription','Expires','Action'],a.schools.map(s=>'<tr><td>'+esc(s.name)+'</td><td>/'+esc(s.slug)+'</td><td>'+esc(s.contact_email)+'</td><td>'+Number(s.student_count||0).toLocaleString()+'</td><td>'+Number(s.teacher_count||0).toLocaleString()+'</td><td>'+pill(s.status)+'</td><td>'+pill(s.subscription_status)+'</td><td>'+(s.subscription_ends_at?new Date(s.subscription_ends_at).toLocaleDateString():'—')+'</td><td>'+(s.status==='pending'?'<button class="action-btn" data-approve="'+s.id+'">Approve</button> <button class="action-btn" data-reject="'+s.id+'">Reject</button>':s.status==='approved'?'<button class="action-btn" data-suspend="'+s.id+'">Suspend</button>':s.status==='suspended'?'<button class="action-btn" data-reactivate="'+s.id+'">Reactivate</button>':'—')+'</td></tr>'))+'</div>';
 const approved=a.schools.filter(s=>s.status==='approved');
 $('subscriptionsContent').innerHTML=form('Record a verified bank-transfer payment',[
  {name:'schoolId',label:'Approved school',required:true,options:approved.map(s=>({value:s.id,label:s.name+' ('+s.slug+')'}))},
  {name:'planName',label:'Plan name',required:true,placeholder:'Standard'},
  {name:'billingCycle',label:'Billing cycle',required:true,options:[{value:'termly',label:'Termly (4 months)'},{value:'annually',label:'Annually (12 months)'}]},
  {name:'amountMinor',label:'Amount in kobo',type:'number',min:'1',required:true,placeholder:'5000000'},
  {name:'paymentDate',label:'Bank transfer payment date',type:'date',required:true},
  {name:'paymentReference',label:'Verified bank transfer reference',required:true,placeholder:'Verified transfer reference'}
 ],'activate','Activate subscription')+
 '<p class="muted">Activate only after independently confirming the transfer in the school bank account.</p>'+
 '<div class="tile"><h3>Subscription history</h3>'+table(['School','Plan','Cycle','Amount','Payment date','Reference','Recorded','Expires','Status'],b.subscriptions.map(s=>'<tr><td>'+esc(s.school_name)+'</td><td>'+esc(s.plan_name)+'</td><td>'+esc(s.billing_cycle)+'</td><td>₦'+(Number(s.amount_minor)/100).toLocaleString()+'</td><td>'+new Date(s.payment_date).toLocaleDateString()+'</td><td>'+esc(s.payment_reference||'—')+'</td><td>'+new Date(s.created_at).toLocaleDateString()+'</td><td>'+new Date(s.ends_at).toLocaleDateString()+'</td><td>'+pill(s.status)+'</td></tr>'))+'</div>';
 $('activityContent').innerHTML='<div class="tile"><h2>Platform activity</h2><p>Recent approvals, subscription changes and administrative actions.</p>'+table(['Date','User','Action','School','Record'],state.audit.map(e=>'<tr><td>'+new Date(e.created_at).toLocaleString()+'</td><td>'+esc(e.actor||'System')+'</td><td>'+esc(e.action)+'</td><td>'+esc(e.school_name||'Platform')+'</td><td>'+esc(e.entity_type)+' #'+esc(e.entity_id||'—')+'</td></tr>'))+'</div>';
 $('settingsContent').innerHTML=renderSecurity();
 $('resultsContent').innerHTML='<p class="empty">Student scores remain inside each school workspace. Platform-owner access does not expose school result records.</p>';
}

const navigation={
 platform_owner:[['overview','Overview'],['schools','Schools'],['subscriptions','Subscriptions'],['activity','Activity'],['settings','Account settings']],
 school_admin:[['overview','Overview'],['students','Students'],['teachers','Teachers'],['subjects','Subjects'],['sessions','Academic sessions'],['results','Results'],['monitoring','Submission monitoring'],['settings','Settings']],
 teacher:[['overview','Overview'],['assignments','My classes'],['result-entry','Enter results'],['submissions','Result status'],['settings','Account settings']]
};
const viewHeadings={
 overview:'Dashboard overview',schools:'School applications',subscriptions:'Subscriptions and payments',activity:'Platform activity',
 students:'Student records',teachers:'Teachers and assignments',subjects:'Subjects and classes',sessions:'Academic sessions',
 results:'Results and publication',monitoring:'Submission monitoring',assignments:'My classes and subjects',
 'result-entry':'Enter student results',submissions:'My result status',settings:'Settings'
};
function closeSidebar(){
 const sidebar=$('appSidebar'),backdrop=$('sidebarBackdrop'),toggle=$('sidebarToggle');
 sidebar?.classList.remove('open');backdrop?.classList.remove('show');
 toggle?.setAttribute('aria-expanded','false');
}
let sidebarBound=false;
function configureNavigation(){
 const items=navigation[state.user.role]||navigation.school_admin;
 $('navLinks').innerHTML=items.map(([id,label])=>'<button type="button" class="nav-item" data-view="'+id+'">'+label+'</button>').join('');
 $('navLinks').onclick=e=>{const button=e.target.closest('[data-view]');if(button){showView(button.dataset.view);closeSidebar();}};
 if(!sidebarBound){
  const toggle=$('sidebarToggle'),sidebar=$('appSidebar'),backdrop=$('sidebarBackdrop');
  toggle?.addEventListener('click',()=>{const open=!sidebar.classList.contains('open');sidebar.classList.toggle('open',open);backdrop.classList.toggle('show',open);toggle.setAttribute('aria-expanded',String(open));});
  backdrop?.addEventListener('click',closeSidebar);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSidebar();});
  sidebarBound=true;
 }
}
function showView(id){
 const available=(navigation[state.user?.role]||navigation.school_admin).map(x=>x[0]);
 activeView=available.includes(id)?id:'overview';
 document.querySelectorAll('[data-view-panel]').forEach(panel=>{panel.hidden=panel.dataset.viewPanel!==activeView;});
 document.querySelectorAll('#navLinks [data-view]').forEach(button=>button.classList.toggle('active',button.dataset.view===activeView));
 $('welcome').textContent=viewHeadings[activeView]||'Dashboard';
 const label=state.user?.role==='platform_owner'?'SCOLIVRA PLATFORM':state.school?.name||'SCHOOL WORKSPACE';
 $('workspaceLabel').textContent=label.toUpperCase();
 closeSidebar();
}
async function loadSchool(){const [me,se,cl,su,st]=await Promise.all([api('school/me'),api('school/sessions'),api('school/classes'),api('school/subjects'),api('school/students')]);state.school=me.user;state.sessions=se.sessions;state.classes=cl.classes;state.subjects=su.subjects;state.students=st.students;
if(state.user.role==='school_admin'){const [t,r,audit,assignments,configuration,resultPins]=await Promise.all([api('school/teachers'),api('school/results'),api('school/audit'),api('school/assignments'),api('school/configuration'),api('school/result-pins')]);state.resultPins=resultPins.pins;state.teachers=t.teachers;state.results=r.results;state.audit=audit.events;state.assignments=assignments.assignments;state.configuration=configuration;}else{const [a,r,myClass,assessment]=await Promise.all([api('school/my-assignments'),api('school/results'),api('school/my-class'),api('school/assessment')]);state.assignments=a.assignments;state.results=r.results;state.myClass=myClass;state.configuration={assessment:assessment.assessment};}
$('stats').innerHTML=[['Students',state.students.length],['Classes',state.classes.length],['Subjects',state.subjects.length],['Results in view',state.results.length]].map(x=>'<div class="stat"><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>').join('');
if(state.user.role==='school_admin')renderAdmin();else renderTeacher();
renderResults();
}

function parseCsv(text){const rows=[];let row=[],field='',quoted=false;for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'&&text[i+1]==='"'){field+='"';i++;}else if(ch==='"')quoted=false;else field+=ch;}else if(ch==='"')quoted=true;else if(ch===','){row.push(field);field='';}else if(ch==='\\n'||ch==='\\r'){if(ch==='\\r'&&text[i+1]==='\\n')i++;row.push(field);if(row.some(v=>v.trim()))rows.push(row);row=[];field='';}else field+=ch;}row.push(field);if(row.some(v=>v.trim()))rows.push(row);return rows;}
function renderAssignmentDirectory(){return '<div class="tile"><h3>Teaching allocations</h3>'+table(['Teacher','Class','Subject','Actions'],state.assignments.map(a=>'<tr><td>'+esc(a.teacher_name)+'</td><td>'+esc(a.class_name)+'</td><td>'+esc(a.subject_name)+'</td><td><button class="action-btn" data-assignment-edit="'+a.id+'">Reassign</button> <button class="action-btn" data-assignment-remove="'+a.id+'">Remove</button></td></tr>'))+'</div>';}
function renderTeacherDirectory(){return '<div class="tile"><h3>Teacher accounts</h3>'+table(['Teacher','Email','Status','Actions'],state.teachers.map(t=>'<tr><td>'+esc(t.full_name)+'</td><td>'+esc(t.email)+'</td><td>'+pill(t.status)+'</td><td><button class="action-btn" data-teacher-toggle="'+t.id+'" data-status="'+(t.status==='active'?'disabled':'active')+'">'+(t.status==='active'?'Disable':'Activate')+'</button> <button class="action-btn" data-teacher-reset="'+t.id+'">Reset password</button></td></tr>'))+'</div>';}
function renderStudentDirectory(){return '<div class="tile"><h3>Student register</h3>'+table(['Admission no.','Student','Class','Status','Action'],state.students.map(st=>'<tr><td>'+esc(st.admission_number)+'</td><td>'+esc(st.last_name+' '+st.first_name+' '+(st.other_names||''))+'</td><td>'+esc(st.class_name||'Unassigned')+'</td><td>'+pill(st.status)+'</td><td><button class="action-btn" data-student-edit="'+st.id+'">Edit / transfer</button> <button class="action-btn" data-progression-history="'+st.id+'">History</button></td></tr>'))+'</div>';}

function renderResultPinManager(){const today=new Date().toISOString().slice(0,10),defaultExpiry=new Date(Date.now()+30*86400000).toISOString().slice(0,10);return '<div class="tile"><h3>Parent result access PINs</h3><p>Issue a one-time displayed six-digit PIN for a student and published result period. PINs are hashed in the database, limited to three successful uses maximum, and can be revoked at any time. Parents use the <a href="/result-check.html" target="_blank" rel="noopener">secure result-check page</a>.</p><form class="form-grid" data-action="resultPin"><label>Student<select name="studentId" required><option value="">Select student…</option>'+state.students.filter(x=>x.status!=='inactive').map(x=>'<option value="'+x.id+'">'+esc(x.admission_number+' — '+x.last_name+' '+x.first_name)+'</option>').join('')+'</select></label><label>Academic session<select name="sessionId" required><option value="">Select session…</option>'+state.sessions.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('')+'</select></label><label>Term<select name="term" required><option value="first">First term</option><option value="second">Second term</option><option value="third">Third term</option></select></label><label>Expiry date<input name="expiresOn" type="date" min="'+today+'" value="'+defaultExpiry+'" required></label><label>Maximum successful uses<select name="maxUses" required><option value="3" selected>3 uses</option><option value="2">2 uses</option><option value="1">1 use</option></select></label><div class="form-actions"><button class="primary">Issue parent PIN</button></div></form>'+table(['Student','Session','Term','Usage','Expires','Status','Action'],state.resultPins.map(p=>{const expired=new Date(p.expires_at)<=new Date(),revoked=!!p.revoked_at,used=Number(p.used_count)>=Number(p.max_uses),status=revoked?'revoked':expired?'expired':used?'exhausted':'active';return '<tr><td>'+esc(p.admission_number+' — '+p.last_name+' '+p.first_name)+'</td><td>'+esc(p.session_name)+'</td><td>'+esc(p.term)+'</td><td>'+p.used_count+'/'+p.max_uses+'</td><td>'+new Date(p.expires_at).toLocaleDateString()+'</td><td>'+pill(status)+'</td><td>'+(status==='active'?'<button class="action-btn" data-pin-revoke="'+p.id+'">Revoke</button>':'—')+'</td></tr>';}))+'</div>';}
function renderAcademicConfiguration(){
 const c=state.configuration||{},a=c.assessment||{ca_max:40,exam_max:60},report=c.report||{};
 const gradeDefaults=[{label:'A',min:75,remark:'Excellent'},{label:'B',min:65,remark:'Very Good'},{label:'C',min:50,remark:'Good'},{label:'D',min:40,remark:'Pass'},{label:'F',min:0,remark:'Needs Improvement'}];
 const grades=c.grades?.length?c.grades:gradeDefaults.map(g=>({...g,min_score:g.min,grade_label:g.label}));
 return '<div class="tile"><h3>Assessment structure</h3><p class="muted">Set the maximum score for each component. Both must add up to 100.</p><form class="form-grid" data-action="assessment"><label>Continuous assessment maximum<input name="caMax" type="number" min="0" max="100" step="0.01" value="'+esc(a.ca_max)+'" required></label><label>Examination maximum<input name="examMax" type="number" min="0" max="100" step="0.01" value="'+esc(a.exam_max)+'" required></label><div class="form-actions"><button class="primary">Save assessment structure</button></div></form></div>'+
 '<div class="tile"><h3>Grading scale</h3><p class="muted">Enter the minimum score and remark for each grade. The lowest band must start at zero.</p><form class="form-grid" data-action="grades">'+grades.map((g,i)=>'<label>Grade '+(i+1)+' label<input name="label'+i+'" value="'+esc(g.grade_label||g.label)+'" maxlength="8" required></label><label>Minimum score<input name="min'+i+'" type="number" min="0" max="100" step="0.01" value="'+esc(g.min_score??g.min)+'" required></label><label>Remark<input name="remark'+i+'" value="'+esc(g.remark)+'" maxlength="120" required></label>').join('')+'<div class="form-actions"><button class="primary">Save grading scale</button></div></form></div>'+
 '<div class="tile"><h3>Report-sheet details</h3><form class="form-grid" data-action="report"><label>School logo HTTPS URL<input name="logoUrl" type="url" value="'+esc(report.logo_url||'')+'" placeholder="https://…"></label><label>School motto<input name="motto" maxlength="240" value="'+esc(report.motto||'')+'"></label><label>Primary colour<input name="primaryColor" value="'+esc(report.primary_color||'#174A8B')+'" pattern="#[0-9A-Fa-f]{6}" required></label><label>Secondary colour<input name="secondaryColor" value="'+esc(report.secondary_color||'#D4AF37')+'" pattern="#[0-9A-Fa-f]{6}" required></label><label>Principal name<input name="principalName" maxlength="160" value="'+esc(report.principal_name||'')+'"></label><label>Report footer<input name="footerText" maxlength="300" value="'+esc(report.footer_text||'')+'"></label><div class="form-actions"><button class="primary">Save report details</button></div></form></div>'+
 '<div class="tile"><h3>Student report comments</h3><form class="form-grid" data-action="comments"><label>Student<select name="studentId" required><option value="">Select student…</option>'+state.students.map(x=>'<option value="'+x.id+'">'+esc(x.admission_number+' — '+x.last_name+' '+x.first_name)+'</option>').join('')+'</select></label><label>Academic session<select name="sessionId" required><option value="">Select session…</option>'+state.sessions.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('')+'</select></label><label>Term<select name="term" required><option value="first">First term</option><option value="second">Second term</option><option value="third">Third term</option></select></label><label>Class teacher comment<input name="classTeacherComment" maxlength="500"></label><label>Principal comment<input name="principalComment" maxlength="500"></label><div class="form-actions"><button class="primary">Save report comments</button></div></form></div>';
}
function renderSubjectRules(){
 const c=state.configuration||{};
 return '<div class="tile"><h3>Compulsory and elective subjects</h3><p class="muted">Set whether a subject is required for a class.</p>'+
 form('Set subject requirement',[{name:'classId',label:'Class',required:true,options:state.classes.map(x=>({value:x.id,label:x.name}))},{name:'subjectId',label:'Subject',required:true,options:state.subjects.map(x=>({value:x.id,label:x.name}))},{name:'isCompulsory',label:'Requirement',required:true,options:[{value:'true',label:'Compulsory'},{value:'false',label:'Elective'}]}],'subjectRule')+
 table(['Class','Subject','Requirement'],(c.subjectRules||[]).map(x=>'<tr><td>'+esc(x.class_name)+'</td><td>'+esc(x.subject_name)+'</td><td>'+pill(x.is_compulsory?'Compulsory':'Elective')+'</td></tr>'))+'</div>';
}
function renderClassTeacherAssignment(){
 const c=state.configuration||{};
 return '<div class="tile"><h3>Class teacher assignment</h3><p class="muted">Assign one class teacher to each class.</p>'+
 form('Assign class teacher',[{name:'classId',label:'Class',required:true,options:state.classes.map(x=>({value:x.id,label:x.name}))},{name:'teacherId',label:'Teacher',required:true,options:state.teachers.filter(x=>x.status==='active').map(x=>({value:x.id,label:x.full_name}))}],'classTeacher')+
 table(['Class','Class teacher'],(c.classTeachers||[]).map(x=>'<tr><td>'+esc(x.class_name)+'</td><td>'+esc(x.teacher_name)+'</td></tr>'))+'</div>';
}
function renderProgressionPanel(){const sessions=state.sessions.slice().sort((a,b)=>String(a.name).localeCompare(String(b.name)));const candidateRows=state.progressionCandidates.map(st=>'<tr><td><input type="checkbox" name="include_'+st.id+'" value="yes" aria-label="Include '+esc(st.admission_number)+'"></td><td>'+esc(st.admission_number)+'</td><td>'+esc(st.last_name+' '+st.first_name+' '+(st.other_names||''))+'</td><td>'+esc(st.class_name||'—')+'</td><td><select name="decision_'+st.id+'"><option value="promoted">Promote</option><option value="repeated">Repeat class</option><option value="graduated">Graduate</option></select></td><td><select name="targetClass_'+st.id+'">'+state.classes.map(cl=>'<option value="'+cl.id+'" '+(String(cl.id)===String(st.class_id)?'selected':'')+'>'+esc(cl.name)+'</option>').join('')+'</select></td><td><input name="note_'+st.id+'" maxlength="500" placeholder="Optional note"></td></tr>').join('');return '<div class="tile"><h3>Student promotion and academic progression</h3><p>Load students from a completed academic session, then explicitly select the students and decisions to apply. Each decision creates a dated enrollment and progression record.</p><form class="form-grid" data-action="progressionLoad"><label>From academic session<select name="sourceSessionId" required><option value="">Select source session…</option>'+sessions.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('')+'</select></label><label>To academic session<select name="targetSessionId" required><option value="">Select destination session…</option>'+sessions.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('')+'</select></label><div class="form-actions"><button class="primary">Load eligible students</button></div></form>'+(state.progressionCandidates.length?'<form data-action="progressionExecute"><input type="hidden" name="sourceSessionId" value="'+esc(state.progressionSourceSessionId)+'"><input type="hidden" name="targetSessionId" value="'+esc(state.progressionTargetSessionId)+'"><p><b>'+state.progressionCandidates.length+'</b> eligible students. Select only the students to process. Promotion requires a different destination class; repeating retains the current class; graduation closes enrollment.</p><div class="table-wrap"><table><thead><tr><th>Select</th><th>Admission</th><th>Student</th><th>Current class</th><th>Decision</th><th>Destination class</th><th>Note</th></tr></thead><tbody>'+candidateRows+'</tbody></table></div><div class="form-actions"><button class="primary">Apply selected decisions</button></div></form>':'<p class="muted">Load a source session to view eligible active students. Students already processed for the destination session are excluded.</p>')+(state.progressionHistory?'<div class="tile"><h4>Progression history: '+esc(state.progressionHistory.student.last_name+' '+state.progressionHistory.student.first_name)+' ('+esc(state.progressionHistory.student.admission_number)+')</h4>'+table(['From session','From class','Decision','To session','To class','Date'],state.progressionHistory.history.map(h=>'<tr><td>'+esc(h.from_session)+'</td><td>'+esc(h.from_class)+'</td><td>'+pill(h.decision)+'</td><td>'+esc(h.to_session)+'</td><td>'+esc(h.to_class||'Graduated')+'</td><td>'+new Date(h.created_at).toLocaleDateString()+'</td></tr>'))+table(['Enrollment session','Class','Status'],state.progressionHistory.enrollments.map(en=>'<tr><td>'+esc(en.session_name)+'</td><td>'+esc(en.class_name)+'</td><td>'+pill(en.enrollment_status)+'</td></tr>'))+'</div>':'')+'</div>';}

function renderSubmissionMonitoringPanel(){
 const active=state.sessions.find(x=>x.is_active);
 return '<div class="tile"><h2>Teacher submission progress</h2><p class="muted">Compare each teacher’s assigned student-subject entries with drafts and submitted results for a selected session and term.</p>'+
 '<div class="monitor-filters"><label>Academic session<select id="monitorSession">'+state.sessions.map(x=>'<option value="'+x.id+'" '+(String(x.id)===String(active?.id||'')?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label>'+
 '<label>Teacher<select id="monitorTeacher"><option value="">All teachers</option>'+state.teachers.map(x=>'<option value="'+x.id+'">'+esc(x.full_name)+'</option>').join('')+'</select></label>'+
 '<label>Term<select id="monitorTerm"><option value="first">First term</option><option value="second">Second term</option><option value="third">Third term</option></select></label>'+
 '<div class="form-actions"><button type="button" id="refreshMonitoring" class="primary">Update report</button></div></div>'+
 '<div id="monitorSummary" class="monitor-summary"></div><div id="monitorResults" class="table-wrap"></div></div>';
}
function refreshSubmissionMonitoring(){
 const target=$('monitorResults');if(!target)return;
 const sessionId=$('monitorSession')?.value,term=$('monitorTerm')?.value||'first',teacherId=$('monitorTeacher')?.value||'';
 if(!sessionId){target.innerHTML='<p class="empty">Create an academic session before monitoring submissions.</p>';return;}
 const activeStudents=state.students.filter(x=>String(x.status).toLowerCase()==='active');
 const filteredAssignments=state.assignments.filter(a=>!teacherId||String(a.teacher_id)===String(teacherId));
 let expectedTotal=0,submittedTotal=0,draftTotal=0,outstandingTotal=0;
 const rows=filteredAssignments.map(a=>{
  const classStudents=activeStudents.filter(st=>String(st.class_id)===String(a.class_id));
  const studentIds=new Set(classStudents.map(st=>String(st.id)));
  const records=state.results.filter(r=>studentIds.has(String(r.student_id))&&String(r.subject_id)===String(a.subject_id)&&String(r.session_id)===String(sessionId)&&String(r.term).toLowerCase()===term);
  const submitted=records.filter(r=>['submitted','approved','published'].includes(String(r.status).toLowerCase())).length;
  const drafts=records.filter(r=>String(r.status).toLowerCase()==='draft').length;
  const expected=classStudents.length;
  const outstanding=Math.max(expected-submitted-drafts,0);
  const progress=expected?Math.round(submitted/expected*100):0;
  expectedTotal+=expected;submittedTotal+=submitted;draftTotal+=drafts;outstandingTotal+=outstanding;
  return '<tr><td>'+esc(a.teacher_name)+'</td><td>'+esc(a.class_name)+'</td><td>'+esc(a.subject_name)+'</td><td>'+expected+'</td><td>'+submitted+'</td><td>'+drafts+'</td><td>'+outstanding+'</td><td>'+progress+'%</td></tr>';
 });
 $('monitorSummary').innerHTML=[
  ['Expected entries',expectedTotal],
  ['Submitted / approved / published',submittedTotal],
  ['Drafts',draftTotal],
  ['Outstanding',outstandingTotal]
 ].map(x=>'<div class="monitor-stat"><span>'+esc(x[0])+'</span><strong>'+x[1]+'</strong></div>').join('');
 target.innerHTML=table(['Teacher','Class','Subject','Students','Submitted+','Drafts','Outstanding','Progress'],rows);
}
function renderAdmin(){
 const active=state.sessions.find(s=>s.is_active);
 const pending=state.results.filter(r=>r.status==='submitted').length;
 $('overviewContent').innerHTML=
  '<div class="tile"><h2>Welcome to your school workspace</h2><p>Manage your students, teachers and academic results from the menu.</p><p class="muted">Current academic session: <b>'+esc(active?.name||'Not set')+'</b></p><div class="quick-links"><button class="action-btn" data-open-view="students">Open student records</button><button class="action-btn" data-open-view="results">Review submitted results ('+pending+')</button></div></div>'+
  '<div class="panel-grid"><div class="tile"><h3>Students</h3><strong class="summary-number">'+state.students.length+'</strong><p class="muted">Registered in your school.</p><button class="action-btn" data-open-view="students">Manage students</button></div><div class="tile"><h3>Teachers</h3><strong class="summary-number">'+state.teachers.length+'</strong><p class="muted">Accounts in your school.</p><button class="action-btn" data-open-view="teachers">Manage teachers</button></div></div>';

 $('studentsContent').innerHTML=
  form('Register a student',[
   {name:'admissionNumber',label:'Admission number',required:true},
   {name:'firstName',label:'First name',required:true},
   {name:'lastName',label:'Surname',required:true},
   {name:'otherNames',label:'Other names'},
   {name:'classId',label:'Class',options:state.classes.map(c=>({value:c.id,label:c.name}))}
  ],'student','Register student')+
  renderStudentDirectory()+
  '<details class="disclosure"><summary>Import students from a CSV file</summary><div class="disclosure-body"><p class="muted">Use the template and include one student per row. Existing admission numbers will be skipped.</p><p><a href="data:text/csv;charset=utf-8,admission_number%2Cfirst_name%2Clast_name%2Cother_names%2Cclass_name%0AADM001%2CJane%2CDoe%2C%2CSS1" download="scolivra-students-template.csv">Download student CSV template</a></p><label>Choose CSV file<input id="studentCsvFile" type="file" accept=".csv,text/csv"></label></div></details>';

 $('teachersContent').innerHTML=
  form('Create a teacher account',[
   {name:'name',label:'Teacher full name',required:true},
   {name:'email',label:'Email address',type:'email',required:true},
   {name:'temporaryPassword',label:'Temporary password (minimum 10 characters)',type:'password',required:true}
  ],'teacher','Create teacher account')+
  renderTeacherDirectory()+
  '<details class="disclosure"><summary>Teaching assignments</summary><div class="disclosure-body">'+
  form('Assign a teacher to a class and subject',[
   {name:'teacherId',label:'Teacher',required:true,options:state.teachers.filter(t=>t.status==='active').map(t=>({value:t.id,label:t.full_name}))},
   {name:'classId',label:'Class',required:true,options:state.classes.map(c=>({value:c.id,label:c.name}))},
   {name:'subjectId',label:'Subject',required:true,options:state.subjects.map(s=>({value:s.id,label:s.name}))}
  ],'assignment','Save assignment')+renderAssignmentDirectory()+
  '</div></details>'+
  '<details class="disclosure"><summary>Class teacher assignments</summary><div class="disclosure-body">'+renderClassTeacherAssignment()+'</div></details>';

 $('subjectsContent').innerHTML=
  form('Add a class',[{name:'name',label:'Class name',required:true,placeholder:'e.g. JSS 1 or SS 1'}],'class','Add class')+
  '<div class="tile"><h3>Classes</h3>'+table(['Class'],state.classes.map(c=>'<tr><td>'+esc(c.name)+'</td></tr>'))+'</div>'+
  form('Add a subject',[{name:'name',label:'Subject name',required:true},{name:'code',label:'Subject code'}],'subject','Add subject')+
  '<div class="tile"><h3>Subjects</h3>'+table(['Subject','Code','Status'],state.subjects.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.code||'—')+'</td><td>'+pill(x.active?'active':'inactive')+'</td></tr>'))+'</div>'+
  '<details class="disclosure"><summary>Compulsory and elective subject rules</summary><div class="disclosure-body">'+renderSubjectRules()+'</div></details>';

 $('sessionsContent').innerHTML=
  form('Create academic session',[{name:'name',label:'Session (YYYY/YYYY)',required:true,placeholder:'2026/2027'}],'session','Create session')+
  '<div class="tile"><h3>Academic sessions</h3>'+table(['Session','Status','Action'],state.sessions.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+pill(x.is_active?'active':'inactive')+'</td><td>'+(x.is_active?'Current':'<button class="action-btn" data-session="'+x.id+'">Set as current</button>')+'</td></tr>'))+'</div>'+
  '<details class="disclosure"><summary>Student promotion and progression</summary><div class="disclosure-body">'+renderProgressionPanel()+'</div></details>';

 $('monitoringContent').innerHTML=renderSubmissionMonitoringPanel();
 refreshSubmissionMonitoring();

 $('settingsContent').innerHTML=renderSecurity()+
  '<details class="disclosure"><summary>Assessment, grading and report settings</summary><div class="disclosure-body">'+renderAcademicConfiguration()+'</div></details>'+
  '<details class="disclosure"><summary>School activity</summary><div class="disclosure-body">'+table(['Date','Action','Record'],(state.audit||[]).map(e=>'<tr><td>'+new Date(e.created_at).toLocaleString()+'</td><td>'+esc(e.action)+'</td><td>'+esc(e.entity_type)+' #'+esc(e.entity_id||'—')+'</td></tr>'))+'</div></details>';
}
function renderClassTeacherComments(){
 const classes=state.myClass?.classes||[];
 if(!classes.length)return '<div class="tile"><h3>Class teacher comments</h3><p class="muted">This section becomes available when the school administrator assigns you as a class teacher.</p></div>';
 return '<div class="tile"><h2>Class teacher comments</h2><p>Load your assigned class, then add or update each student’s comment for the selected term.</p><div class="form-grid">'+
  '<label>Assigned class<select id="classTeacherClass"><option value="">Select class</option>'+classes.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join('')+'</select></label>'+
  '<label>Academic session<select id="classTeacherSession"><option value="">Select session</option>'+state.sessions.map(s=>'<option value="'+s.id+'" '+(s.is_active?'selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label>'+
  '<label>Term<select id="classTeacherTerm"><option value="first">First term</option><option value="second">Second term</option><option value="third">Third term</option></select></label>'+
  '<div class="form-actions"><button type="button" class="primary" data-load-class-comments>Load students</button></div></div>'+
  '<div id="classTeacherComments" class="class-comments-area"><p class="empty">Select your assigned class and load its students.</p></div></div>';
}
function renderTeacher(){
 const eligible=state.assignments;
 const drafts=state.results.filter(r=>r.status==='draft').length;
 const submitted=state.results.filter(r=>['submitted','approved','published'].includes(r.status)).length;
 $('overviewContent').innerHTML=
  '<div class="tile"><h2>Welcome to your teacher workspace</h2><p>Your work starts with the classes and subjects assigned to you. Select an assignment to open its student score sheet.</p><button class="primary" type="button" data-open-view="result-entry">Enter results</button></div>'+
  '<div class="panel-grid"><div class="tile"><h3>My assignments</h3><strong class="summary-number">'+eligible.length+'</strong><p class="muted">Classes and subjects assigned to you.</p></div><div class="tile"><h3>My saved and submitted work</h3><strong class="summary-number">'+state.results.length+'</strong><p class="muted">'+drafts+' drafts · '+submitted+' submitted or completed.</p></div></div>';
 $('assignmentsContent').innerHTML='<div class="tile"><h2>My classes and subjects</h2><p>These are the classes and subjects assigned to your account.</p>'+table(['Class','Subject'],eligible.map(a=>'<tr><td>'+esc(a.class_name)+'</td><td>'+esc(a.subject_name)+'</td></tr>'))+'</div>'+renderClassTeacherComments();
 $('resultEntry').innerHTML=
  '<div class="tile"><h2>Student score sheet</h2><p>Choose a class, subject, academic session and term. Enter CA and examination scores for each student. You can save drafts and continue later. Submitted rows are locked for review.</p>'+
  '<div class="form-grid" id="scoreSheetFilter">'+
  '<label>Class and subject<select id="sheetAssignment" required><option value="">Select assignment</option>'+eligible.map(a=>'<option value="'+a.class_id+':'+a.subject_id+'">'+esc(a.class_name+' — '+a.subject_name)+'</option>').join('')+'</select></label>'+
  '<label>Academic session<select id="sheetSession" required><option value="">Select session</option>'+state.sessions.map(s=>'<option value="'+s.id+'" '+(s.is_active?'selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label>'+
  '<label>Term<select id="sheetTerm"><option value="first">First term</option><option value="second">Second term</option><option value="third">Third term</option></select></label>'+
  '<div class="form-actions"><button class="primary" type="button" data-load-score-sheet>Load students</button></div></div>'+
  '<div id="scoreSheet" class="score-sheet-area"><p class="empty">Select an assignment and load the student list.</p></div></div>';
 $('settingsContent').innerHTML=renderSecurity();
}
function renderResults(){
 const rows=state.results.map(r=>'<tr><td>'+esc(r.admission_number)+'</td><td>'+esc(r.last_name+' '+r.first_name)+'</td><td>'+esc(r.subject_name)+'</td><td>'+esc(r.session_name)+'</td><td>'+esc(r.term)+'</td><td>'+esc(r.ca_score??'—')+'</td><td>'+esc(r.exam_score??'—')+'</td><td>'+esc(r.total_score??'—')+'</td><td>'+pill(r.status)+'</td><td>'+(state.user.role==='school_admin'&&r.status==='submitted'?'<button class="action-btn" data-approve-result="'+r.id+'">Approve</button>':state.user.role==='school_admin'&&r.status==='approved'?'<button class="action-btn" data-publish="'+r.id+'">Publish</button>':r.status==='published'?'<button class="action-btn" data-report="'+r.student_id+'" data-session="'+r.session_id+'" data-term="'+r.term+'">Print report</button>':'—')+'</td></tr>');
 const target=state.user.role==='teacher'?$('submissionsContent'):$('resultsContent');
 target.innerHTML='<div class="tile"><h2>'+(state.user.role==='school_admin'?'Result review and publication':'My result status')+'</h2><p>'+(state.user.role==='school_admin'?'Review submitted scores, approve them and publish reports for students and parents.':'Track the results you have saved and submitted for review.')+'</p>'+table(['Admission no.','Student','Subject','Session','Term','CA','Exam','Total','Status','Action'],rows)+'</div>'+
 (state.user.role==='school_admin'?'<details class="disclosure"><summary>Parent result access PINs</summary><div class="disclosure-body">'+renderResultPinManager()+'</div></details>':'');
}
function buildTeacherScoreSheet(){
 const assignment=$('sheetAssignment')?.value||'',sessionId=$('sheetSession')?.value||'',term=$('sheetTerm')?.value||'';
 if(!assignment||!sessionId||!term)throw Error('Select a class, subject, session and term first.');
 const [classId,subjectId]=assignment.split(':');
 const students=state.students.filter(s=>String(s.class_id)===String(classId)&&s.status==='active');
 const records=students.map(st=>({student:st,result:state.results.find(r=>String(r.student_id)===String(st.id)&&String(r.subject_id)===String(subjectId)&&String(r.session_id)===String(sessionId)&&r.term===term)}));
 const caMax=Number(state.configuration?.assessment?.ca_max??40),examMax=Number(state.configuration?.assessment?.exam_max??60);
 const rows=records.map(({student,result})=>{
  const locked=!!result&&result.status!=='draft';
  return '<tr data-student-id="'+student.id+'" data-locked="'+(locked?'1':'0')+'"><td>'+esc(student.admission_number)+'</td><td>'+esc(student.last_name+' '+student.first_name+' '+(student.other_names||''))+'</td><td>'+pill(result?.status||'not started')+'</td><td><input class="score-input" type="number" min="0" max="'+caMax+'" step="0.01" data-ca value="'+esc(result?.ca_score??'')+'" '+(locked?'disabled':'')+' aria-label="CA score"></td><td><input class="score-input" type="number" min="0" max="'+examMax+'" step="0.01" data-exam value="'+esc(result?.exam_score??'')+'" '+(locked?'disabled':'')+' aria-label="Examination score"></td></tr>';
 }).join('');
 $('scoreSheet').dataset.classId=classId;$('scoreSheet').dataset.subjectId=subjectId;$('scoreSheet').dataset.sessionId=sessionId;$('scoreSheet').dataset.term=term;
 $('scoreSheet').innerHTML=students.length?
  '<div class="sheet-heading"><span>'+students.length+' students</span><span>CA maximum: '+caMax+' · Exam maximum: '+examMax+'</span></div><div class="table-wrap"><table class="score-table"><thead><tr><th>Admission no.</th><th>Student</th><th>Status</th><th>CA</th><th>Examination</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="form-actions"><button class="secondary" type="button" data-save-score-sheet>Save drafts</button><button class="primary" type="button" data-submit-score-sheet>Submit completed results</button></div><p class="muted">Drafts remain editable. Submitted, approved and published records cannot be edited by teachers.</p>'
  :'<p class="empty">No active students are registered in this class.</p>';
}
async function saveTeacherScoreSheet(submit){
 const sheet=$('scoreSheet'),classId=sheet.dataset.classId,subjectId=Number(sheet.dataset.subjectId),sessionId=Number(sheet.dataset.sessionId),term=sheet.dataset.term;
 if(!classId||!subjectId||!sessionId||!term)throw Error('Load a student score sheet first.');
 const rows=[...sheet.querySelectorAll('tbody tr')].filter(row=>row.dataset.locked!=='1');
 if(!rows.length)throw Error('There are no editable student rows in this score sheet.');
 const caMax=Number(state.configuration?.assessment?.ca_max??40),examMax=Number(state.configuration?.assessment?.exam_max??60);
 const allEntries=rows.map(row=>{
  const caValue=row.querySelector('[data-ca]')?.value??'',examValue=row.querySelector('[data-exam]')?.value??'';
  return {row,ca:caValue===''?null:Number(caValue),exam:examValue===''?null:Number(examValue)};
 });
 if(submit&&allEntries.some(item=>item.ca===null||item.exam===null))throw Error('Complete both CA and examination scores for every student before submitting.');
 const entries=submit?allEntries:allEntries.filter(item=>item.ca!==null||item.exam!==null);
 if(!entries.length)throw Error('Enter at least one score before saving a draft.');
 for(const item of entries){
  if(item.ca!==null&&(!Number.isFinite(item.ca)||item.ca<0||item.ca>caMax))throw Error('CA scores must be between 0 and '+caMax+'.');
  if(item.exam!==null&&(!Number.isFinite(item.exam)||item.exam<0||item.exam>examMax))throw Error('Examination scores must be between 0 and '+examMax+'.');
 }
 let saved=0;
 for(const item of entries){
  await api('school/results',{method:'POST',body:JSON.stringify({studentId:Number(item.row.dataset.studentId),subjectId,sessionId,term,caScore:item.ca,examScore:item.exam,submit})});
  saved++;
 }
 const selected={assignment:classId+':'+subjectId,session:String(sessionId),term};
 notice(submit?saved+' result(s) submitted for administrator review.':saved+' draft result(s) saved. You can return to complete them later.');
 await boot();
 if(state.user.role==='teacher'){
  $('sheetAssignment').value=selected.assignment;$('sheetSession').value=selected.session;$('sheetTerm').value=selected.term;
  buildTeacherScoreSheet();showView('result-entry');
 }
}
document.addEventListener('submit',async e=>{const f=e.target;if(f.id==='passwordForm'){e.preventDefault();try{const d=Object.fromEntries(new FormData(f)),out=await api('platform/password',{method:'POST',body:JSON.stringify(d)});token=out.token;sessionStorage.setItem('scolivra_token',token);f.reset();notice(out.message);}catch(x){notice(x.message,true);}return;}if(!f.matches('form[data-action]'))return;e.preventDefault();const a=f.dataset.action,d=Object.fromEntries(new FormData(f));try{if(a==='password'){const out=await api('platform/password',{method:'POST',body:JSON.stringify(d)});token=out.token;sessionStorage.setItem('scolivra_token',token);f.reset();notice(out.message);return;}
if(a==='session')await api('school/sessions',{method:'POST',body:JSON.stringify(d)});if(a==='class')await api('school/classes',{method:'POST',body:JSON.stringify(d)});if(a==='subject')await api('school/subjects',{method:'POST',body:JSON.stringify(d)});if(a==='teacher')await api('school/teachers',{method:'POST',body:JSON.stringify(d)});if(a==='assignment')await api('school/assignments',{method:'POST',body:JSON.stringify(d)});if(a==='student')await api('school/students',{method:'POST',body:JSON.stringify(d)});if(a==='resultPin'){const issued=await api('school/result-pins',{method:'POST',body:JSON.stringify({studentId:Number(d.studentId),sessionId:Number(d.sessionId),term:d.term,expiresOn:d.expiresOn,maxUses:Number(d.maxUses)})});state.resultPinNotice=issued.message+' PIN: '+issued.pin+' · Expiry: '+issued.expiresOn+' · Maximum uses: '+issued.maxUses;}if(a==='progressionLoad'){const source=String(d.sourceSessionId||''),target=String(d.targetSessionId||'');if(!source||!target||source===target)throw Error('Choose two different academic sessions.');const loaded=await api('school/progression/candidates?sessionId='+encodeURIComponent(source)+'&targetSessionId='+encodeURIComponent(target));state.progressionCandidates=loaded.students;state.progressionSourceSessionId=source;state.progressionTargetSessionId=target;state.progressionHistory=null;}if(a==='progressionExecute'){const decisions=state.progressionCandidates.filter(st=>d['include_'+st.id]==='yes').map(st=>({studentId:st.id,decision:d['decision_'+st.id],targetClassId:d['decision_'+st.id]==='graduated'?null:d['targetClass_'+st.id],note:d['note_'+st.id]||''}));if(!decisions.length)throw Error('Select at least one student to process.');if(!confirm('Apply '+decisions.length+' student progression decision(s)? This updates current class/status and permanently records the history.'))return;const result=await api('school/progression/execute',{method:'POST',body:JSON.stringify({sourceSessionId:Number(d.sourceSessionId),targetSessionId:Number(d.targetSessionId),decisions})});state.progressionCandidates=[];state.progressionHistory=null;notice(result.message+' Promoted: '+result.counts.promoted+', repeated: '+result.counts.repeated+', graduated: '+result.counts.graduated+'.');}if(a==='activate')await api('platform/owner/schools/'+d.schoolId+'/subscriptions/activate',{method:'POST',body:JSON.stringify({planName:d.planName,billingCycle:d.billingCycle,amountMinor:Number(d.amountMinor),paymentReference:d.paymentReference})});if(a==='suspend')await api('platform/owner/schools/'+d.schoolId+'/suspend',{method:'PATCH'});if(a==='assessment')await api('school/configuration/assessment',{method:'PUT',body:JSON.stringify(d)});if(a==='subjectRule')await api('school/configuration/subject-rule',{method:'PUT',body:JSON.stringify({...d,isCompulsory:d.isCompulsory==='true'})});if(a==='classTeacher')await api('school/configuration/class-teacher',{method:'PUT',body:JSON.stringify(d)});if(a==='report')await api('school/configuration/report',{method:'PUT',body:JSON.stringify(d)});if(a==='comments')await api('school/configuration/comments',{method:'PUT',body:JSON.stringify(d)});if(a==='grades'){const bands=[];for(let i=0;i<12;i++){if(d['label'+i]===undefined)break;bands.push({label:d['label'+i],minScore:Number(d['min'+i]),remark:d['remark'+i]});}await api('school/configuration/grades',{method:'PUT',body:JSON.stringify({bands})});}if(a==='result'){const [classId,subjectId]=d.assignment.split(':');const save=async submit=>api('school/results',{method:'POST',body:JSON.stringify({studentId:Number(d.studentId),subjectId:Number(subjectId),sessionId:Number(d.sessionId),term:d.term,caScore:d.caScore,examScore:d.examScore,submit})});await save(false);if(confirm('Draft saved. Submit this result for administrator review now?'))await save(true);}
notice(state.resultPinNotice||'Saved successfully.');state.resultPinNotice=null;await boot();}catch(x){notice(x.message,true);}});
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;try{
 if(b.id==='refreshMonitoring'){refreshSubmissionMonitoring();return;}
 if(b.dataset.openView){showView(b.dataset.openView);return;}if(b.dataset.loadClassComments){
  const classId=$('classTeacherClass')?.value,sessionId=$('classTeacherSession')?.value,term=$('classTeacherTerm')?.value;
  if(!classId||!sessionId||!term)throw Error('Select a class, academic session and term.');
  const data=await api('school/class-teacher/students?'+new URLSearchParams({classId,sessionId,term}));
  const target=$('classTeacherComments');target.dataset.classId=classId;target.dataset.sessionId=sessionId;target.dataset.term=term;
  target.innerHTML=data.students.length?table(['Admission no.','Student','Class teacher comment','Action'],data.students.map(st=>'<tr><td>'+esc(st.admission_number)+'</td><td>'+esc(st.last_name+' '+st.first_name+' '+(st.other_names||''))+'</td><td><textarea data-class-comment="'+st.id+'" rows="2" maxlength="500">'+esc(st.class_teacher_comment||'')+'</textarea></td><td><button type="button" class="action-btn" data-save-class-comment="'+st.id+'">Save comment</button></td></tr>')):'<p class="empty">No active students are registered in this class for the selected session.</p>';
  return;
 }
 if(b.dataset.saveClassComment){
  const target=$('classTeacherComments'),studentId=b.dataset.saveClassComment,field=target.querySelector('[data-class-comment="'+studentId+'"]');
  await api('school/class-teacher/comments/'+studentId,{method:'PUT',body:JSON.stringify({classId:Number(target.dataset.classId),sessionId:Number(target.dataset.sessionId),term:target.dataset.term,comment:field?.value||''})});
  notice('Class teacher comment saved.');return;
 }
 
 if(b.dataset.loadScoreSheet){buildTeacherScoreSheet();return;}
 if(b.dataset.saveScoreSheet){await saveTeacherScoreSheet(false);return;}
 if(b.dataset.submitScoreSheet){if(!confirm('Submit the completed results for administrator review? Submitted rows will be locked.'))return;await saveTeacherScoreSheet(true);return;}

 
if(b.dataset.pinRevoke){if(!confirm('Revoke this parent result PIN immediately?'))return;await api('school/result-pins/'+b.dataset.pinRevoke+'/revoke',{method:'PATCH'});notice('Parent result PIN revoked.');await boot();return;}
if(b.dataset.progressionHistory){state.progressionHistory=await api('school/progression/history/'+b.dataset.progressionHistory);await boot();return;}if(b.dataset.report){const w=window.open('','_blank');if(!w)throw Error('Allow pop-ups to print the report sheet.');const data=await api('school/reports/'+b.dataset.report+'?sessionId='+b.dataset.session+'&term='+encodeURIComponent(b.dataset.term));const p=data.report||{},student=data.student,termName=data.term.charAt(0).toUpperCase()+data.term.slice(1)+' Term';const rows=data.results.map(x=>'<tr><td>'+esc(x.subject_name)+'</td><td>'+esc(x.ca_score??'—')+'</td><td>'+esc(x.exam_score??'—')+'</td><td>'+esc(x.total_score??'—')+'</td></tr>').join('');w.document.write('<!doctype html><html><head><title>Student report</title><style>body{font:14px Arial,sans-serif;color:#172b22;margin:32px}header{text-align:center;border-bottom:4px solid '+esc(p.primary_color||'#174A8B')+';padding-bottom:14px}header img{max-height:80px;max-width:150px}h1{margin:8px 0;color:'+esc(p.primary_color||'#174A8B')+'}table{width:100%;border-collapse:collapse;margin-top:22px}th,td{border:1px solid #ccd5ce;padding:9px;text-align:left}th{background:'+esc(p.secondary_color||'#D4AF37')+'}.summary{display:flex;gap:30px;margin-top:18px}.comments{margin-top:25px}.footer{margin-top:36px;text-align:center;color:#68776f}@media print{button{display:none}}</style></head><body><header>'+(p.logo_url?'<img src="'+esc(p.logo_url)+'" alt="School logo">':'')+'<h1>'+esc(data.school?.name||'School report')+'</h1><p>'+esc(p.motto||'')+'</p></header><h2>Student Academic Report</h2><p><b>Student:</b> '+esc(student.last_name+' '+student.first_name+' '+(student.other_names||''))+' &nbsp; <b>Admission:</b> '+esc(student.admission_number)+'</p><p><b>Class:</b> '+esc(student.class_name||'—')+' &nbsp; <b>Session:</b> '+esc(data.session.name)+' &nbsp; <b>Term:</b> '+esc(termName)+'</p><table><thead><tr><th>Subject</th><th>CA</th><th>Exam</th><th>Total</th></tr></thead><tbody>'+rows+'</tbody></table><div class="summary"><p><b>Average:</b> '+esc(data.average??'—')+'</p><p><b>Grade:</b> '+esc(data.grade?.grade_label||'—')+'</p><p><b>Remark:</b> '+esc(data.grade?.remark||'—')+'</p></div><div class="comments"><p><b>Class teacher:</b> '+esc(data.comments.class_teacher_comment||'—')+'</p><p><b>Principal:</b> '+esc(data.comments.principal_comment||'—')+'</p></div><div class="footer">'+esc(p.footer_text||'')+'<p>'+esc(p.principal_name||'')+'</p></div><script>window.onload=()=>window.print()<\/script></body></html>');w.document.close();}if(b.dataset.approve)await api('platform/owner/schools/'+b.dataset.approve+'/approve',{method:'PATCH'});
 if(b.dataset.reject){if(!confirm('Reject this school application? The application and its records will be retained, but the administrator account will be disabled.'))return;await api('platform/owner/schools/'+b.dataset.reject+'/reject',{method:'PATCH'});}
 if(b.dataset.suspend){if(!confirm('Suspend this school? Its records will be retained, but school users will lose access.'))return;await api('platform/owner/schools/'+b.dataset.suspend+'/suspend',{method:'PATCH'});}
 if(b.dataset.reactivate){if(!confirm('Reactivate this school? Access will return only if its subscription is still valid.'))return;const result=await api('platform/owner/schools/'+b.dataset.reactivate+'/reactivate',{method:'PATCH'});notice(result.message,result.subscriptionStatus!=='active');}
 if(b.dataset.session)await api('school/sessions/'+b.dataset.session+'/activate',{method:'PATCH'});
 if(b.dataset.approveResult)await api('school/results/'+b.dataset.approveResult+'/approve',{method:'PATCH'});
 if(b.dataset.publish)await api('school/results/'+b.dataset.publish+'/publish',{method:'PATCH'});
 if(b.dataset.teacherToggle){const t=state.teachers.find(x=>String(x.id)===b.dataset.teacherToggle);if(t){const name=prompt('Teacher name',t.full_name);if(name===null)return;await api('school/teachers/'+t.id,{method:'PATCH',body:JSON.stringify({name,status:b.dataset.status})});}}
 if(b.dataset.teacherReset){if(!confirm('Reset this teacher password and revoke existing sessions?'))return;const out=await api('school/teachers/'+b.dataset.teacherReset+'/reset-password',{method:'POST'});notice(out.message+' Temporary password: '+out.temporaryPassword);}
 if(b.dataset.assignmentEdit){const a=state.assignments.find(x=>String(x.id)===b.dataset.assignmentEdit);if(a){const names=state.teachers.filter(t=>t.status==='active').map(t=>t.full_name+' (ID '+t.id+')').join(', ');const chosen=prompt('Enter the new teacher ID. Available: '+names,String(a.teacher_id));if(chosen===null)return;await api('school/assignments/'+a.id,{method:'PATCH',body:JSON.stringify({teacherId:Number(chosen)})});}}
 if(b.dataset.assignmentRemove){if(!confirm('Remove this teaching allocation? Existing result records will remain.'))return;await api('school/assignments/'+b.dataset.assignmentRemove,{method:'DELETE'});}
 if(b.dataset.studentEdit){const st=state.students.find(x=>String(x.id)===b.dataset.studentEdit);if(st){const admissionNumber=prompt('Admission number',st.admission_number);if(admissionNumber===null)return;const firstName=prompt('First name',st.first_name);if(firstName===null)return;const lastName=prompt('Last name',st.last_name);if(lastName===null)return;const otherNames=prompt('Other names',st.other_names||'');if(otherNames===null)return;const classDefault=state.classes.find(c=>String(c.id)===String(st.class_id));const className=prompt('Class name (leave blank for unassigned)',classDefault?.name||'');if(className===null)return;const target=state.classes.find(c=>c.name.toLowerCase()===className.trim().toLowerCase());if(className.trim()&&!target)throw Error('Class name does not match a class in this school.');const status=prompt('Status: active, inactive or graduated',st.status);if(status===null)return;await api('school/students/'+st.id,{method:'PATCH',body:JSON.stringify({admissionNumber,firstName,lastName,otherNames,classId:target?.id||null,status:status.trim().toLowerCase()})});}}
 if(b.dataset.approve||b.dataset.reject||b.dataset.suspend||b.dataset.reactivate||b.dataset.session||b.dataset.approveResult||b.dataset.publish||b.dataset.teacherToggle||b.dataset.teacherReset||b.dataset.studentEdit||b.dataset.assignmentEdit||b.dataset.assignmentRemove){if(!b.dataset.teacherReset)notice('Action completed.');await boot();}
 }catch(x){notice(x.message,true);}});
document.addEventListener('change',async e=>{if(e.target.id!=='studentCsvFile'||!e.target.files?.[0])return;try{const raw=await e.target.files[0].text(),rows=parseCsv(raw);if(rows.length<2)throw Error('The CSV file has no student rows.');const headers=rows.shift().map(h=>h.trim().toLowerCase());const pick=(row,...names)=>{const index=headers.findIndex(h=>names.includes(h));return index<0?'':String(row[index]||'').trim();};const students=rows.map(row=>{const className=pick(row,'class_name','class');return {admissionNumber:pick(row,'admission_number','admission','admissionnumber'),firstName:pick(row,'first_name','first','firstname'),lastName:pick(row,'last_name','last','lastname'),otherNames:pick(row,'other_names','othernames'),className};});const out=await api('school/students/import',{method:'POST',body:JSON.stringify({students})});notice('Imported '+out.created+' students; skipped '+out.skipped.length+'.'+(out.skipped.length?' First skipped row: '+out.skipped[0].row+' — '+out.skipped[0].reason:''));e.target.value='';await boot();}catch(x){notice(x.message,true);}});
$('refresh').addEventListener('click',boot);$('logout').addEventListener('click',()=>{sessionStorage.removeItem('scolivra_token');location.href='/login.html';});boot();
})();