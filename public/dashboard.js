(()=>{
const token=sessionStorage.getItem('scolivra_token');if(!token){location.replace('/login.html');return;}
const $=id=>document.getElementById(id),setHTML=(id,html)=>{const el=$(id);if(el)el.innerHTML=html;},state={user:null,school:null,sessions:[],classes:[],subjects:[],students:[],teachers:[],assignments:[],classTeacherAssignments:[],results:[],gradeRules:[],principalRules:[],schools:[],ownerSchoolId:null,ownerStudents:[],ownerSessions:[]};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const applySchoolBrand=s=>{if(!s)return;const root=document.documentElement;root.style.setProperty('--school-primary',s.brand_primary||'#173B70');root.style.setProperty('--school-secondary',s.brand_secondary||'#2457A6');root.style.setProperty('--school-accent',s.brand_accent||'#D6A743');root.style.setProperty('--school-background',s.brand_background||'#F3F6FB');document.body.classList.add('has-school-brand');};
const api=async(path,opts={})=>{const r=await fetch('/api/'+path,{...opts,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(opts.headers||{})}});const d=await r.json().catch(()=>({}));if(r.status===401){sessionStorage.removeItem('scolivra_token');location.replace('/login.html');throw Error('Session expired. Sign in again.');}if(!r.ok)throw Error(d.error||'Request failed');return d;};
const notice=(msg,error=false)=>{const n=$('notice');if(!n)return;if(!error){n.textContent='';n.className='notice';return;}n.textContent=msg;n.className='notice show error';};
const form=(title,fields,submit,label='Save')=>'<div class="tile"><h3>'+title+'</h3><form class="form-grid" data-action="'+submit+'">'+fields.map(f=>'<label>'+f.label+(f.options?'<select name="'+f.name+'" '+(f.required?'required':'')+'><option value="">Select…</option>'+f.options.map(o=>'<option value="'+esc(o.value)+'">'+esc(o.label)+'</option>').join('')+'</select>':'<input name="'+f.name+'" type="'+(f.type||'text')+'" '+(f.required?'required':'')+' '+(f.min?'min="'+f.min+'"':'')+' '+(f.max?'max="'+f.max+'"':'')+' '+(f.step?'step="'+f.step+'"':'')+' placeholder="'+esc(f.placeholder||'')+'">')+'</label>').join('')+'<div class="form-actions"><button class="primary">'+label+'</button></div></form></div>';
const table=(heads,rows)=>rows.length?'<table class="data-table"><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>':'<p class="empty">No records available yet.</p>';
const pill=s=>'<span class="pill '+esc(s)+'">'+esc(s)+'</span>';
async function boot(){try{const d=await api('platform/me');state.user=d.user;const role=state.user.role;document.body.classList.remove('workspace-role-platform_owner','workspace-role-school_admin','workspace-role-teacher','workspace-role-student');document.body.classList.add('workspace-role-'+role);const brand=$('workspaceBrand'),schoolIdentity=$('schoolIdentity');brand.style.display=role==='platform_owner'?'inline-flex':'none';schoolIdentity.style.display=role==='platform_owner'?'none':'inline-flex';schoolIdentity.textContent=role==='platform_owner'?'':(state.user.school_name||state.user.school?.name||'School workspace');let favicon=document.querySelector('link[rel="icon"]');if(role==='platform_owner'){if(!favicon){favicon=document.createElement('link');favicon.rel='icon';document.head.appendChild(favicon);}favicon.type='image/svg+xml';favicon.href='/scolivra-official-logo.webp';}else if(favicon){favicon.remove();}$('identity').textContent=state.user.full_name+' · '+role.replace('_',' ');$('welcome').textContent='Hello, '+state.user.full_name.split(' ')[0];$('roleText').textContent=role==='platform_owner'?'Platform administration':role==='school_admin'?'School administration':'Teacher workspace';if(role==='platform_owner')await loadOwner();else await loadSchool();}catch(e){notice(e.message,true);}}
async function loadOwner(){
document.querySelector('#management').hidden=true;
document.querySelector('#results').hidden=true;
if(document.querySelector('#navLinks'))document.querySelector('#navLinks').innerHTML='<a href="#overview" class="active">School approvals</a>';
$('welcome').textContent='Platform Owner';
$('roleText').textContent='School registration approvals';
const a=await api('platform/owner/schools');
state.schools=a.schools;
const pending=a.schools.filter(x=>x.status==='pending');
const approved=a.schools.filter(x=>x.status==='approved');
setHTML('stats',[['Registered schools',a.schools.length],['Awaiting approval',pending.length],['Approved schools',approved.length]].map(x=>'<div class="stat"><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>').join(''));
setHTML('overviewContent','<div class="panel owner-approvals"><h3>School applications</h3><p class="muted">Review school registrations and approve schools to give them access to their workspace. Student card renewal is handled separately for each term.</p>'+table(['School','School URL','Registration status','Action'],a.schools.map(s=>'<tr><td>'+esc(s.name)+'</td><td>/'+esc(s.slug)+'</td><td>'+pill(s.status)+'</td><td>'+(s.status==='pending'?'<button class="action-btn" data-approve="'+s.id+'">Approve school</button>':s.status==='approved'?'<span class="muted">Approved</span>':'—')+'</td></tr>'))+'</div>');
setHTML('resultsContent','');
setHTML('overviewContent',($('overviewContent').innerHTML||'')+'<section class="panel owner-access-reset"><h3>Distinction Gate School — access reset</h3><p class="muted">Direct action; no school selection is required. Deactivates all active result PINs and standardises admission numbers from DGS00001 onwards.</p><button type="button" class="action-btn danger" id="ownerDirectDgsReset">Reset Distinction Gate student access</button></section>'+'<section class="panel owner-school-management"><h3>School student records &amp; result PINs</h3><p class="muted">Select a registered school to view its students and issue six-digit, term-specific result PINs.</p><div class="grid"><label>Registered school<select id="ownerSchoolSelect"><option value="">Select a school</option>'+a.schools.filter(s=>s.status==='approved').map(s=>'<option value="'+s.id+'">'+esc(s.name)+'</option>').join('')+'</select></label><div><button type="button" class="btn" id="ownerLoadStudents">Open student list</button></div></div><div id="ownerStudentManagement"></div></section>');
}
async function loadOwnerStudents(){
 const schoolId=Number($('ownerSchoolSelect')?.value);
 if(!Number.isSafeInteger(schoolId)||schoolId<1){$('ownerStudentManagement').textContent='Select a school first.';return;}
 const target=$('ownerStudentManagement');target.textContent='Loading student records…';
 try{
  const d=await api('platform/owner/schools/'+schoolId+'/students');
  state.ownerSchoolId=schoolId;state.ownerStudents=d.students||[];state.ownerSessions=d.sessions||[];
  state.ownerClasses=d.classes||[];
  target.innerHTML='<h3>'+esc(d.school?.name||'School')+' — Student PIN management</h3>'+(String(d.school?.name||'').trim().toLowerCase()==='distinction gate school'?'<div class="owner-access-reset"><p><strong>Distinction Gate School access reset</strong><br>Deactivate every active result PIN across all sessions and terms, and standardise student admission numbers to DGS00001, DGS00002, and so on.</p><button type="button" class="action-btn danger" data-owner-reset-dgs="'+schoolId+'">Deactivate all PINs &amp; standardise admission numbers</button></div>':'')+
  '<div class="owner-pin-stats"><div><span>Active students</span><strong>'+state.ownerStudents.filter(s=>s.status==='active').length+'</strong></div><div><span>Student records</span><strong>'+state.ownerStudents.length+'</strong></div><div><span>Available sessions</span><strong>'+state.ownerSessions.length+'</strong></div></div>'+
  '<p class="muted">Generate PINs for an entire school or one class. Students who already have an active PIN for the selected session and term are automatically skipped. Existing PINs are never replaced by bulk generation.</p>'+
  '<form class="owner-bulk-pin-form" data-owner-action="bulk-student-cards">'+
  '<label>Class<select name="classId"><option value="">All classes in this school</option>'+state.ownerClasses.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join('')+'</select></label>'+
  '<label>Academic session<select name="sessionId" required><option value="">Select session</option>'+state.ownerSessions.map(s=>'<option value="'+s.id+'" '+(s.is_active?'selected':'')+'>'+esc(s.name)+(s.is_active?' (Active)':'')+'</option>').join('')+'</select></label>'+
  '<label>Term<select name="term" required><option value="">Select term</option><option value="first">First term</option><option value="second">Second term</option><option value="third">Third term</option></select></label>'+
  '<div class="form-actions"><button class="primary" type="submit">Generate PINs for eligible students</button></div></form>'+
  '<div id="ownerBulkPinReport" aria-live="polite"></div><div id="ownerBulkPinCards"></div>'+
  '<h3>Student list</h3>'+table(['Admission number','Student','Class','Status'],state.ownerStudents.map(s=>'<tr><td>'+esc(s.admission_number)+'</td><td>'+esc(s.last_name+', '+s.first_name+' '+(s.other_names||''))+'</td><td>'+esc(s.class_name||'—')+'</td><td>'+pill(s.status)+'</td></tr>'));
 }catch(e){target.textContent=e.message;}
}
async function loadAdminClassTeacherAssignments(){
 const target=$('adminClassTeacherList');if(!target)return;
 if(!target)return;target.innerHTML=table(['Teacher','Class','Session','Action'],state.classTeacherAssignments.map(a=>'<tr><td>'+esc(a.teacher_name)+'</td><td>'+esc(a.class_name)+'</td><td>'+esc(a.session_name)+'</td><td><button type="button" class="action-btn" data-admin-delete-class-teacher="'+a.id+'">Remove</button></td></tr>'));
}
async function loadSchool(){
const baseRequests=await Promise.allSettled([api('school/me'),api('school/sessions'),api('school/classes'),api('school/subjects'),api('school/students')]);
const baseDefaults=[{school:null,user:state.user},{sessions:[]},{classes:[]},{subjects:[]},{students:[]}],baseFailures=[];
const base=baseRequests.map((item,i)=>{if(item.status==='rejected'){baseFailures.push(item.reason?.message||'Unable to load school data');return baseDefaults[i];}return item.value;});
const [me,se,cl,su,st]=base;
state.school=me.school||me.user||{name:state.user.school_name||'School workspace'};applySchoolBrand(state.school);const profileForm=$('admin-section-settings')?.querySelector('form[data-admin-action="school-profile"]');if(profileForm&&state.school){for(const [field,value] of Object.entries({name:state.school.name,contactEmail:state.school.contact_email,contactPhone:state.school.contact_phone,address:state.school.address,brandPrimary:state.school.brand_primary||'#173B70',brandSecondary:state.school.brand_secondary||'#2457A6',brandAccent:state.school.brand_accent||'#D6A743',brandBackground:state.school.brand_background||'#F3F6FB'})){const control=profileForm.elements.namedItem(field);if(control)control.value=value||'';}applySchoolBrand(state.school);const preview=$('adminSchoolLogoPreview');if(preview&&state.school.logo_url){preview.src=state.school.logo_url;preview.hidden=false;}}let schoolFavicon=document.querySelector('link[rel="icon"]');if(state.school.logo_url){if(!schoolFavicon){schoolFavicon=document.createElement('link');schoolFavicon.rel='icon';document.head.appendChild(schoolFavicon);}schoolFavicon.removeAttribute('type');schoolFavicon.href=state.school.logo_url;}const schoolIdentity=$('schoolIdentity');if(schoolIdentity&&state.school){schoolIdentity.innerHTML=(state.school.logo_url?'<img class="workspace-school-logo" src="'+esc(state.school.logo_url)+'" alt="">':'')+'<span>'+esc(state.school.name||'School workspace')+'</span>';schoolIdentity.setAttribute('aria-label',state.school.name||'School workspace');}state.sessions=se.sessions||[];state.classes=cl.classes||[];state.subjects=su.subjects||[];state.students=st.students||[];
if(baseFailures.length)notice('Some school records could not be loaded. '+baseFailures.join(' · '),true);
if(state.user.role==='school_admin'){
// Load each management dataset independently so one optional endpoint cannot
// prevent the entire administrator workspace from rendering after sign-in.
const requests=await Promise.allSettled([
api('school/teachers'),api('school/results'),api('school/audit'),
api('school/assignments'),api('school/class-teacher-assignments'),api('school/result-rules')
]);
const defaults=[{teachers:[]},{results:[]},{events:[]},{assignments:[]},{assignments:[]},{gradeRules:[],principalRules:[]}];
const names=['teacher records','results','audit history','teacher assignments','class teacher assignments','grading rules'];
const failures=[];
requests.forEach((item,i)=>{
 const data=item.status==='fulfilled'?item.value:defaults[i];
 if(item.status==='rejected')failures.push(names[i]+': '+(item.reason?.message||'Unable to load'));
 if(i===0)state.teachers=data.teachers||[];
 if(i===1)state.results=data.results||[];
 if(i===2)state.audit=data.events||[];
 if(i===3)state.assignments=data.assignments||[];
 if(i===4)state.classTeacherAssignments=data.assignments||[];
 if(i===5){state.gradeRules=data.gradeRules||[];state.principalRules=data.principalRules||[];}
});
setHTML('stats','');
renderAdmin();
const brandForm=$('admin-section-settings')?.querySelector('form[data-admin-action="school-profile"]');if(brandForm){for(const [field,value] of Object.entries({name:state.school.name,contactEmail:state.school.contact_email,contactPhone:state.school.contact_phone,address:state.school.address,brandPrimary:state.school.brand_primary||'#173B70',brandSecondary:state.school.brand_secondary||'#2457A6',brandAccent:state.school.brand_accent||'#D6A743',brandBackground:state.school.brand_background||'#F3F6FB'})){const control=brandForm.elements.namedItem(field);if(control)control.value=value;}}
loadAdminClassTeacherAssignments();
if(failures.length)notice('Some workspace data could not be loaded. '+failures.join(' · '),true);
return;
}
const requests=await Promise.allSettled([api('school/my-assignments'),api('school/results'),api('school/my-class-teacher-assignments')]);
const defaults=[{assignments:[]},{results:[]},{assignments:[]}];
const failures=[];
requests.forEach((item,i)=>{const d=item.status==='fulfilled'?item.value:defaults[i];if(item.status==='rejected')failures.push(item.reason?.message||'Unable to load teacher data');if(i===0)state.assignments=d.assignments||[];if(i===1)state.results=d.results||[];if(i===2)state.classTeacherAssignments=d.assignments||[];});
setHTML('stats',[['Students',state.students.length],['Classes',state.classes.length],['Subjects',state.subjects.length],['Results in view',state.results.length]].map(x=>'<div class="stat"><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>').join(''));
renderTeacher();
if(failures.length)notice('Some teacher data could not be loaded. '+failures.join(' · '),true);
}
function adminTermOptions(){return '<option value="first">First term</option><option value="second">Second term</option><option value="third">Third term</option>';}
function adminSessionOptions(){return state.sessions.map(s=>'<option value="'+s.id+'" '+(s.is_active?'selected':'')+'>'+esc(s.name)+(s.is_active?' (Active)':'')+'</option>').join('');}
function adminActiveSessionOptions(){const active=state.sessions.filter(s=>Number(s.is_active)===1||s.is_active===true);return active.length?active.map(s=>'<option value="'+s.id+'" selected>'+esc(s.name)+' (Active)</option>').join(''):'<option value="" selected disabled>No active session — activate one under Academic sessions</option>';}
function adminClassOptions(){return '<option value="">Select class</option>'+state.classes.filter(x=>/^(JSS|SS)[1-3]$/i.test(x.name.trim())).map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('');}
function adminSelect(id,label,options){return '<label>'+label+'<select id="'+id+'">'+options+'</select></label>';}
function renderAdmin(){
const root=document.querySelector('.dashboard')||document.querySelector('.admin-portal');if(!root)throw new Error('School workspace container is missing. Reload the page and sign in again.');
window.adminMonitoringData=null;
root.className='admin-portal';
root.innerHTML=
'<aside class="admin-sidebar" id="schoolAdminSidebar"><div class="sidebar-brand">'+(state.school?.logo_url?'<img class="school-brand-logo" src="'+esc(state.school.logo_url)+'" alt="">':'<div class="school-brand-mark">'+esc((state.school?.name||state.user.school_name||'S').slice(0,1).toUpperCase())+'</div>')+'<div><strong>'+esc(state.school?.name||state.user.school_name||'School')+'</strong><small>ADMIN PORTAL</small></div></div>'+
'<nav class="admin-nav">'+
[['overview','Overview'],['students','Students'],['teachers','Teachers'],['subjects','Subjects'],['sessions','Academic sessions'],['results','Results'],['monitoring','Submission Monitoring'],['grading','Grading & comments'],['settings','Settings']].map(x=>'<button type="button" class="nav-item" data-admin-section="'+x[0]+'">'+x[1]+'</button>').join('')+
'</nav><div class="sidebar-footer">'+esc(state.school?.name||state.user.school_name||'School')+'<br><span>School administrator workspace</span></div></aside>'+
'<div class="admin-main"><div class="mobile-sidebar-head"><button type="button" id="adminSidebarToggle" aria-label="Open navigation">☰</button><span id="adminMobileTitle">Dashboard overview</span><button type="button" class="admin-refresh-mobile" data-admin-refresh>Refresh</button></div>'+
'<div class="admin-content"><div id="notice" role="status" class="notice"></div><header class="admin-topbar"><div><p class="eyebrow">'+esc(state.school?.name||state.user.school_name||'SCHOOL WORKSPACE').toUpperCase()+'</p><h1 id="adminSectionTitle">Dashboard overview</h1></div><div class="admin-topbar-actions"><button type="button" class="btn light" data-admin-refresh>Refresh data</button><button type="button" class="btn" id="adminLogout">Sign out</button></div></header>'+
'<section class="admin-section" id="admin-section-overview"><section class="grid stats" id="adminStats"></section><section class="panel"><h2>Academic control centre</h2><p class="muted">Manage your school records, staff, subjects, academic sessions and result processing from one place.</p><div class="admin-quick-links"><button type="button" data-admin-go="students">Register / manage students</button><button type="button" data-admin-go="teachers">Manage teachers and assignments</button><button type="button" data-admin-go="results">Review submitted results</button><button type="button" data-admin-go="monitoring">View submission progress</button></div></section><section class="panel"><h2>Current academic session</h2><p id="adminActiveSession" class="active-session-label"></p><div id="adminOverviewSummary"></div></section></section>'+
'<section class="admin-section" id="admin-section-students" hidden><section class="panel"><h2>Register student</h2><form id="adminStudentForm" class="grid student-register-form" data-admin-action="student"><label>Surname<input name="lastName" required maxlength="100"></label><label>First name<input name="firstName" required maxlength="100"></label><label>Other names<input name="otherNames" maxlength="100"></label><label>Gender<select name="gender" required><option value="">Select gender</option><option value="Male">Male</option><option value="Female">Female</option></select></label><label>Class<select name="classId" id="adminStudentClass" required><option value="">Select class</option>'+state.classes.filter(x=>/^(JSS|SS)[1-3]$/i.test(x.name.trim())).map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('')+'</select></label><label id="adminStudentDepartmentWrap" hidden>Department<select name="department" id="adminStudentDepartment"><option value="">Select department</option><option value="Science">Science</option><option value="Arts">Arts</option><option value="Commercial">Commercial</option></select></label><label>Active session<select name="sessionId" required>'+adminActiveSessionOptions()+'</select></label><div class="student-subjects-field"><span class="field-label">Subjects this student will offer</span><p class="muted">Select every subject this student will study. All active subjects in your school catalogue are available; none is compulsory.</p><div class="student-subject-checks" id="adminStudentSubjects"><p class="muted">Choose the subjects this student will offer from the school catalogue.</p></div></div><div class="student-form-actions"><button class="btn">Register student</button><button type="reset" class="btn light">Clear</button></div></form><p id="adminStudentMessage" role="status"></p></section>'+
'<section class="panel"><h2>Student records</h2><div class="grid admin-filters"><label>Search name / admission number<input id="adminStudentSearch" type="search" placeholder="Enter name or admission number"></label><label>Class<select id="adminStudentClassFilter"><option value="">All classes</option>'+state.classes.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('')+'</select></label></div><div class="table-wrap" id="adminStudentList"></div></section>'+
'<section class="panel"><h2>Edit student record</h2><form id="adminStudentEdit" class="grid" data-admin-action="edit-student" hidden><input type="hidden" name="id"><label>Admission number<input name="admissionNumber" required maxlength="60"></label><label>First name<input name="firstName" required maxlength="100"></label><label>Last name<input name="lastName" required maxlength="100"></label><label>Other names<input name="otherNames" maxlength="100"></label><label>Gender<select name="gender" required><option value="Male">Male</option><option value="Female">Female</option></select></label><label>Class<select name="classId" id="adminEditStudentClass">'+adminClassOptions()+'</select></label><label id="adminEditStudentDepartmentWrap">Department<select name="department" id="adminEditStudentDepartment"><option value="">No department</option><option>Science</option><option>Arts</option><option>Commercial</option></select></label><div class="student-subjects-field"><span class="field-label">Registered subjects</span><div id="adminEditStudentSubjects" class="student-subject-checks"></div></div><div><button class="btn">Save changes</button><button type="button" class="btn light" data-admin-cancel-edit>Cancel</button></div></form><p class="muted">A student&#39;s class cannot be changed after results have been recorded. Subject changes retain existing result history.</p></section>'+
'<section class="panel"><h2>Class management</h2><form class="grid" data-admin-action="class"><label>Class name<input name="name" required placeholder="e.g. JSS1 A or SS1 Science"></label><div><button class="btn">Add class</button></div></form><div class="table-wrap">'+table(['Class','Students'],state.classes.map(cl=>'<tr><td>'+esc(cl.name)+'</td><td>'+state.students.filter(s=>String(s.class_id)===String(cl.id)).length+'</td></tr>'))+'</div></section></section>'+
'<section class="admin-section" id="admin-section-teachers" hidden><section class="panel"><h2>Teacher accounts</h2><form class="grid" data-admin-action="teacher"><label>Staff number<input name="staffNumber" required maxlength="40"></label><label>Surname<input name="surname" required maxlength="100"></label><label>First name<input name="firstName" required maxlength="100"></label><label>Username<input name="username" required maxlength="80" autocomplete="off"></label><label>Temporary password (10+ characters)<input name="temporaryPassword" type="password" minlength="10" required autocomplete="new-password"></label><div><button class="btn">Create teacher</button></div></form><p id="adminTeacherMessage" role="status"></p></section><section class="panel"><h2>Registered teachers</h2><div class="table-wrap" id="adminTeacherList"></div></section><section class="panel"><h2>Edit teacher record</h2><form id="adminTeacherEdit" class="grid" data-admin-action="edit-teacher" hidden><input type="hidden" name="id"><label>Staff number<input name="staffNumber" required maxlength="40"></label><label>Surname<input name="surname" required maxlength="100"></label><label>First name<input name="firstName" required maxlength="100"></label><label>Username<input name="username" required maxlength="80"></label><div><button class="btn">Save teacher changes</button><button type="button" class="btn light" data-admin-cancel-teacher>Cancel</button></div></form></section><section class="panel"><h2>Teacher subject and class assignments</h2><form class="grid" data-admin-action="assignment"><label>Teacher<select name="teacherId" required><option value="">Select teacher</option>'+state.teachers.filter(t=>t.status==='active').map(t=>'<option value="'+t.id+'">'+esc(t.full_name)+'</option>').join('')+'</select></label><label>Class<select name="classId" id="adminAssignmentClass" required>'+adminClassOptions()+'</select></label><label id="adminAssignmentDepartmentWrap" hidden>Department<select name="departmentScope" id="adminAssignmentDepartment"><option value="">Select department</option><option value="Science">Science</option><option value="Arts">Arts</option><option value="Commercial">Commercial</option></select></label><label>Subject<select name="subjectId" id="adminAssignmentSubject" required><option value="">Select class and department first</option></select></label><div><button class="btn">Save assignment</button></div></form><p id="adminAssignmentMessage" role="status"></p><div class="table-wrap" id="adminAssignmentList"></div></section><section class="panel"><h2>Class teacher assignment</h2><p class="muted">Assign one teacher to oversee the comments for a class in an academic session.</p><form class="grid" data-admin-action="class-teacher"><label>Teacher<select name="teacherId" required><option value="">Select teacher</option>'+state.teachers.filter(t=>t.status==='active').map(t=>'<option value="'+t.id+'">'+esc(t.full_name)+'</option>').join('')+'</select></label><label>Class<select name="classId" required>'+adminClassOptions()+'</select></label><label>Academic session<select name="sessionId" required>'+adminSessionOptions()+'</select></label><div><button class="btn">Assign class teacher</button></div></form><p id="adminClassTeacherMessage" role="status"></p><div class="table-wrap" id="adminClassTeacherList"></div></section></section>'+
'<section class="admin-section" id="admin-section-settings" hidden><section class="panel"><h2>School profile</h2><p class="muted">These details appear on student report cards. Upload the school logo image directly.</p><form class="grid" data-admin-action="school-profile"><label>School name<input name="name" required maxlength="180"></label><label>Contact email<input name="contactEmail" type="email" required maxlength="190"></label><label>Contact phone<input name="contactPhone" maxlength="60"></label><label>School address<textarea name="address" rows="3" maxlength="500"></textarea></label><label>Primary brand colour<input name="brandPrimary" type="color" value="#173B70" required></label><label>Secondary brand colour<input name="brandSecondary" type="color" value="#2457A6" required></label><label>Accent colour<input name="brandAccent" type="color" value="#D6A743" required></label><label>Workspace background<input name="brandBackground" type="color" value="#F3F6FB" required></label><p class="muted brand-help">These colours are used across the administrator, teacher and student workspaces and on your school’s result access cards.</p><label>Upload school logo<input name="logoFile" id="adminSchoolLogoFile" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"><small class="muted">PNG, JPG, WEBP or SVG. Maximum 5 MB. Displayed throughout your school workspace and on result access cards.</small></label><div class="school-logo-preview-wrap"><span class="field-label">Current report-card logo</span><img id="adminSchoolLogoPreview" class="school-logo-preview" alt="School logo preview" hidden></div><div><button class="btn">Save school profile</button></div></form><p id="adminSchoolProfileMessage" role="status"></p></section></section>'+
'<section class="admin-section" id="admin-section-subjects" hidden><section class="panel"><h2>School subject catalogue</h2><p class="muted">Add each subject your school offers to this catalogue. During student registration, choose the subjects that apply to that individual student.</p><form class="grid" data-admin-action="subject"><label>Subject name<input name="name" required maxlength="120"></label><label>Subject code<input name="code" maxlength="30"></label><div><button class="btn">Add subject to catalogue</button></div></form><p id="adminSubjectMessage" role="status"></p><div class="table-wrap" id="adminSubjectList"></div><form class="subject-edit-form" data-admin-action="edit-subject" hidden><h3>Edit subject</h3><input type="hidden" name="id"><label>Subject name<input name="name" required maxlength="120"></label><label>Subject code<input name="code" maxlength="30"></label><div class="form-actions"><button type="submit" class="btn">Save subject changes</button><button type="button" class="btn light" data-admin-cancel-subject>Edit cancelled</button></div></form></section></section>' +
'<section class="admin-section" id="admin-section-sessions" hidden><section class="panel"><h2>Create academic session</h2><form class="grid" data-admin-action="session"><label>Academic session (YYYY/YYYY)<input name="name" required pattern="[0-9]{4}/[0-9]{4}" placeholder="2026/2027"></label><div><button class="btn">Create session</button></div></form><p id="adminSessionMessage" role="status"></p></section><section class="panel"><h2>Academic sessions</h2><div class="table-wrap" id="adminSessionList"></div></section></section>'+
'<section class="admin-section" id="admin-section-results" hidden><section class="panel"><h2>Student result lookup</h2><p class="muted">Search a student by name or admission number and review published results for a selected session and term.</p><div class="grid admin-filters"><label>Academic session<select id="adminLookupSession">'+adminSessionOptions()+'</select></label><label>Term<select id="adminLookupTerm">'+adminTermOptions()+'</select></label><label>Student name or admission number<input id="adminResultLookupSearch" type="search" placeholder="Enter student name or admission number"></label></div><div class="table-wrap" id="adminLookupResults"></div></section><section class="panel"><h2>Result review and publication</h2><p class="muted">Review submitted scores, approve verified results and publish approved results for students.</p><div class="grid admin-filters">'+adminSelect('adminResultSession','Academic session',adminSessionOptions())+adminSelect('adminResultTerm','Term',adminTermOptions())+adminSelect('adminResultStatus','Result status','<option value="">All statuses</option><option value="draft">Draft</option><option value="submitted">Submitted</option><option value="approved">Approved</option><option value="published">Published</option>')+'</div><p id="adminResultReadiness" class="muted"></p><button type="button" class="btn" id="adminBulkPublish">Publish all approved results</button><div class="table-wrap" id="adminResultsList"></div></section><section class="panel"><h2>Published class broadsheet</h2><p class="muted">Generate a class-level view of published results for a selected academic session and term.</p><div class="grid admin-filters"><label>Academic session<select id="adminBroadsheetSession">'+adminSessionOptions()+'</select></label><label>Term<select id="adminBroadsheetTerm">'+adminTermOptions()+'</select></label><label>Class<select id="adminBroadsheetClass">'+state.classes.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('')+'</select></label><div><button type="button" class="btn" id="adminGenerateBroadsheet">Generate broadsheet</button></div></div><div class="broadsheet-actions" id="adminBroadsheetActions" hidden><button type="button" class="btn light" id="adminPrintBroadsheet">Print / Save as PDF</button></div><div class="table-wrap" id="adminBroadsheet"></div></section></section>'+
'<section class="admin-section" id="admin-section-grading" hidden><section class="panel"><h2>Subject grading scale</h2><p class="muted">Edit score ranges, letter grades and descriptions. Bands must cover 0–100 without gaps or overlaps.</p><div class="table-wrap" id="adminGradeRules"></div><button type="button" class="btn light" id="adminAddGradeRule">Add grade band</button></section><section class="panel"><h2>Automatic principal comments</h2><p class="muted">The comment is selected using the student&#39;s overall average for the term.</p><div class="table-wrap" id="adminPrincipalRules"></div><button type="button" class="btn light" id="adminAddPrincipalRule">Add comment band</button></section><section class="panel"><button type="button" class="btn" id="adminSaveResultRules">Save grading and comment rules</button><p id="adminRulesMessage" role="status"></p></section></section><section class="admin-section" id="admin-section-monitoring" hidden><section class="panel"><h2>Submission Monitoring</h2><p class="muted">Compare expected student-subject entries with submitted, approved and published results for the selected session and term.</p><div class="grid admin-filters">'+adminSelect('adminMonitorSession','Academic session',adminSessionOptions())+adminSelect('adminMonitorTerm','Term',adminTermOptions())+'<label>Teacher<select id="adminMonitorTeacher"><option value="">All teachers</option>'+state.teachers.map(t=>'<option value="'+t.id+'">'+esc(t.full_name)+'</option>').join('')+'</select></label><div><button type="button" class="btn" id="adminMonitoringRefresh">Refresh report</button></div></div><p id="adminMonitoringMessage" role="status"></p></section><section class="panel"><h2>Teacher Progress</h2><p class="muted">Submitted+ includes Submitted, Approved and Published results. Drafts and missing entries remain outstanding.</p><div class="table-wrap" id="adminTeacherProgress"></div></section><section class="panel"><h2>Student Subject Coverage</h2><p class="muted">Each row represents a student and a subject assigned to that student&#39;s class.</p><div class="table-wrap" id="adminStudentCoverage"></div></section></section>'+
'</div></div>';
const stats=[['Students',state.students.filter(s=>s.status==='active').length],['Teachers',state.teachers.length],['Subjects',state.subjects.filter(s=>s.active).length],['Pending results',state.results.filter(r=>r.status==='submitted').length]];
setHTML('adminStats',stats.map(x=>'<div class="panel"><span>'+x[0]+'</span><b>'+x[1]+'</b></div>').join(''));
const active=state.sessions.find(s=>s.is_active);
$('adminActiveSession').textContent=active?active.name:'No active academic session selected.';
setHTML('adminOverviewSummary','<p><strong>'+state.classes.length+'</strong> classes configured · <strong>'+state.assignments.length+'</strong> teacher assignments · <strong>'+state.results.length+'</strong> result records</p>');
setHTML('adminStudentList',adminStudentTable());
setHTML('adminTeacherList',table(['Staff number','Surname','First name','Username','Status','Actions'],state.teachers.map(t=>'<tr><td>'+esc(t.staff_number)+'</td><td>'+esc(t.surname)+'</td><td>'+esc(t.first_name)+'</td><td>'+esc(t.username)+'</td><td>'+pill(t.status)+'</td><td><button type="button" class="action-btn" data-admin-edit-teacher="'+t.id+'">Edit</button> <button type="button" class="action-btn" data-admin-teacher-status="'+t.id+'" data-status="'+(t.status==='active'?'disabled':'active')+'">'+(t.status==='active'?'Disable':'Activate')+'</button></td></tr>')));
setHTML('adminSubjectList',table(['Subject','Code','Status','Actions'],state.subjects.map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+esc(s.code||'—')+'</td><td>'+pill(s.active?'active':'inactive')+'</td><td><button type="button" class="action-btn" data-admin-edit-subject="'+s.id+'">Edit</button> <button type="button" class="action-btn" data-admin-subject-status="'+s.id+'" data-active="'+(!s.active)+'">'+(s.active?'Remove from catalogue':'Restore to catalogue')+'</button></td></tr>')));
setHTML('adminSessionList',table(['Academic session','Status','Action'],state.sessions.map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+pill(s.is_active?'active':'inactive')+'</td><td>'+(s.is_active?'<span class="muted">Current session</span>':'<button type="button" class="action-btn" data-session="'+s.id+'">Set active</button>')+'</td></tr>')));
setHTML('adminAssignmentList',table(['Teacher','Class','Department','Subject','Action'],state.assignments.map(a=>'<tr><td>'+esc(a.teacher_name)+'</td><td>'+esc(a.class_name)+'</td><td>'+esc(a.department_scope||'—')+'</td><td>'+esc(a.subject_name)+'</td><td><button type="button" class="action-btn" data-admin-delete-assignment="'+a.id+'">Remove</button></td></tr>')));
renderAdminResults();
const profileForm=document.querySelector('form[data-admin-action="school-profile"]');if(profileForm){for(const [field,value] of Object.entries({name:state.school?.name,contactEmail:state.school?.contact_email,contactPhone:state.school?.contact_phone,address:state.school?.address})){const input=profileForm.elements.namedItem(field);if(input)input.value=value||'';}const preview=$('adminSchoolLogoPreview');if(preview){preview.hidden=!state.school?.logo_url;preview.src=state.school?.logo_url||'';}}
const activeSection=window.adminActiveSection||'overview';showAdminSection(activeSection);
const sc=$('adminStudentForm').elements.classId,sd=$('adminStudentDepartment');sc.addEventListener('change',()=>{updateDept('adminStudent');renderStudentSubjects();});sd.addEventListener('change',renderStudentSubjects);updateDept('adminStudent');renderStudentSubjects();$('adminAssignmentClass').addEventListener('change',()=>{updateDept('adminAssignment');refreshAssignmentSubjects();});$('adminAssignmentDepartment').addEventListener('change',refreshAssignmentSubjects);updateDept('adminSubject');updateDept('adminAssignment');
const search=$('adminStudentSearch');if(search)search.addEventListener('input',()=>{setHTML('adminStudentList',adminStudentTable());});
const classFilter=$('adminStudentClassFilter');if(classFilter)classFilter.addEventListener('change',()=>{setHTML('adminStudentList',adminStudentTable());});
['adminResultSession','adminResultTerm','adminResultStatus'].forEach(id=>$(id).addEventListener('change',renderAdminResults));
['adminLookupSession','adminLookupTerm','adminResultLookupSearch'].forEach(id=>$(id).addEventListener('input',renderAdminLookup));
['adminLookupSession','adminLookupTerm'].forEach(id=>$(id).addEventListener('change',renderAdminLookup));
$('adminBulkPublish').addEventListener('click',bulkPublishApproved);
$('adminGenerateBroadsheet').addEventListener('click',renderAdminBroadsheet);
$('adminPrintBroadsheet').addEventListener('click',()=>{document.body.classList.add('print-admin-broadsheet');window.print();});
window.addEventListener('afterprint',()=>document.body.classList.remove('print-admin-broadsheet'));
$('adminMonitoringRefresh').addEventListener('click',loadAdminMonitoring);
renderResultRules();$('adminAddGradeRule').addEventListener('click',()=>addRuleRow('grade'));$('adminAddPrincipalRule').addEventListener('click',()=>addRuleRow('principal'));$('adminSaveResultRules').addEventListener('click',saveResultRules);
$('adminMonitorTeacher').addEventListener('change',()=>{if(window.adminMonitoringData)renderAdminMonitoring(window.adminMonitoringData);});
$('adminSidebarToggle').addEventListener('click',()=>{$('schoolAdminSidebar').classList.toggle('open');});
root.querySelectorAll('[data-admin-section],[data-admin-go]').forEach(b=>b.addEventListener('click',()=>showAdminSection(b.dataset.adminSection||b.dataset.adminGo)));
root.querySelectorAll('[data-admin-refresh]').forEach(b=>b.addEventListener('click',loadSchool));
$('adminLogout').addEventListener('click',()=>{sessionStorage.removeItem('scolivra_token');location.href='/login.html';});

}

function makeRuleRow(type,r={}){
 const principal=type==='principal';
 return '<tr><td><input type="number" min="0" max="100" step="0.01" data-rule-min value="'+esc(r.min_score??0)+'"></td><td><input type="number" min="0" max="100" step="0.01" data-rule-max value="'+esc(r.max_score??100)+'"></td>'+
 (principal?'<td colspan="2"><input maxlength="255" data-rule-comment value="'+esc(r.principal_comment||'')+'" placeholder="Principal comment"></td>':'<td><input maxlength="20" data-rule-label value="'+esc(r.grade_label||'')+'" placeholder="Grade"></td><td><input maxlength="120" data-rule-remark value="'+esc(r.grade_remark||'')+'" placeholder="Description"></td>')+
 '<td><button type="button" class="action-btn" data-remove-rule>Remove</button></td></tr>';
}
function renderResultRules(){
 if(!$('adminGradeRules'))return;
 setHTML('adminGradeRules','<table class="data-table"><thead><tr><th>Minimum</th><th>Maximum</th><th>Grade</th><th>Description</th><th></th></tr></thead><tbody>'+state.gradeRules.map(r=>makeRuleRow('grade',r)).join('')+'</tbody></table>');
 setHTML('adminPrincipalRules','<table class="data-table"><thead><tr><th>Minimum</th><th>Maximum</th><th colspan="2">Principal comment</th><th></th></tr></thead><tbody>'+state.principalRules.map(r=>makeRuleRow('principal',r)).join('')+'</tbody></table>');
}
function addRuleRow(type){const target=$(type==='grade'?'adminGradeRules':'adminPrincipalRules');const body=target?.querySelector('tbody');if(body)body.insertAdjacentHTML('beforeend',makeRuleRow(type));}
function collectRuleRows(target,type){
 return [...$(target).querySelectorAll('tbody tr')].map(row=>type==='grade'?{
 min_score:Number(row.querySelector('[data-rule-min]').value),max_score:Number(row.querySelector('[data-rule-max]').value),
 grade_label:row.querySelector('[data-rule-label]').value.trim(),grade_remark:row.querySelector('[data-rule-remark]').value.trim()
 }:{
 min_score:Number(row.querySelector('[data-rule-min]').value),max_score:Number(row.querySelector('[data-rule-max]').value),
 principal_comment:row.querySelector('[data-rule-comment]').value.trim()
 });
}
async function saveResultRules(){
 const message=$('adminRulesMessage');message.textContent='Saving…';
 try{const gradeRules=collectRuleRows('adminGradeRules','grade'),principalRules=collectRuleRows('adminPrincipalRules','principal');
 const result=await api('school/result-rules',{method:'PUT',body:JSON.stringify({gradeRules,principalRules})});
 state.gradeRules=gradeRules;state.principalRules=principalRules;message.textContent=result.message;
 }catch(e){message.textContent=e.message;}
}

function isJss(classId){const cl=state.classes.find(x=>String(x.id)===String(classId));return !!cl&&/^JSS[1-3]$/i.test(cl.name.trim());}
function updateDept(prefix){const classId=$(prefix+'Class')?.value||'',junior=isJss(classId),wrap=$(prefix+'DepartmentWrap'),dept=$(prefix+'Department');if(wrap)wrap.hidden=!classId||junior;if(dept){dept.required=!!classId&&!junior;if(junior)dept.value="";}}
function renderStudentSubjects(){const rows=state.subjects.filter(x=>x.active!==false&&Number(x.active)!==0);setHTML('adminStudentSubjects',rows.length?rows.map(x=>`<label class='subject-check'><input type='checkbox' name='subjectIds' value='${x.id}'><span>${esc(x.name)}${x.code?' · '+esc(x.code):''}</span></label>`).join(''):'<p class="muted">No active subjects are in the school catalogue. Add subjects under Subject management first.</p>');}
function refreshAssignmentSubjects(){const rows=state.subjects.filter(x=>x.active!==false&&Number(x.active)!==0);setHTML('adminAssignmentSubject','<option value="">Select subject</option>'+rows.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join(''));}
function showAdminSection(key){
window.adminActiveSection=key;
const labels={overview:'Dashboard overview',students:'Student management',teachers:'Teacher management',subjects:'Subject management',settings:'School settings',sessions:'Academic sessions',results:'Results and publication',monitoring:'Submission Monitoring',grading:'Grading & comments'};
document.querySelectorAll('.admin-section').forEach(x=>x.hidden=x.id!=='admin-section-'+key);
document.querySelectorAll('[data-admin-section]').forEach(x=>x.classList.toggle('active',x.dataset.adminSection===key));
if($('adminSectionTitle'))$('adminSectionTitle').textContent=labels[key]||'School administration';
if($('adminMobileTitle'))$('adminMobileTitle').textContent=labels[key]||'School administration';
if($('schoolAdminSidebar'))$('schoolAdminSidebar').classList.remove('open');
if(key==='monitoring'&&!window.adminMonitoringData)loadAdminMonitoring();
}
function adminStudentTable(){
const q=($('adminStudentSearch')?.value||'').trim().toLowerCase(),classId=$('adminStudentClassFilter')?.value||'';
const rows=state.students.filter(s=>(!classId||String(s.class_id)===classId)&&(!q||[s.admission_number,s.first_name,s.last_name,s.other_names].join(' ').toLowerCase().includes(q)));
return table(['Admission No.','Student','Class','Status','Action'],rows.map(s=>'<tr><td>'+esc(s.admission_number)+'</td><td>'+esc([s.last_name,s.first_name,s.other_names].filter(Boolean).join(' '))+'</td><td>'+esc(s.class_name||'—')+'</td><td>'+pill(s.status)+'</td><td><button type="button" class="action-btn" data-admin-edit-student="'+s.id+'">Edit</button> <button type="button" class="action-btn" data-admin-delete-student="'+s.id+'">Delete</button></td></tr>'));
}
function renderAdminResults(){
if(!$('adminResultsList'))return;
const session=$('adminResultSession').value,term=$('adminResultTerm').value,status=$('adminResultStatus').value;
const rows=state.results.filter(r=>(!session||String(r.session_id)===session)&&(!term||r.term===term)&&(!status||r.status===status));
const approved=state.results.filter(r=>String(r.session_id)===session&&r.term===term&&r.status==='approved').length;
const submitted=state.results.filter(r=>String(r.session_id)===session&&r.term===term&&r.status==='submitted').length;
$('adminResultReadiness').textContent='Selected period: '+approved+' approved results ready to publish · '+submitted+' submitted results awaiting approval.';
setHTML('adminResultsList',table(['Student','Admission No.','Class','Subject','Session','Term','CA','Exam','Total','Status','Action'],rows.map(r=>'<tr><td>'+esc(r.last_name+' '+r.first_name)+'</td><td>'+esc(r.admission_number)+'</td><td>'+esc(r.class_name||'—')+'</td><td>'+esc(r.subject_name)+'</td><td>'+esc(r.session_name)+'</td><td>'+esc(r.term)+'</td><td>'+esc(r.ca_score??'—')+'</td><td>'+esc(r.exam_score??'—')+'</td><td>'+esc(r.total_score??'—')+'</td><td>'+pill(r.status)+'</td><td>'+(r.status==='submitted'?'<button class="action-btn" data-approve-result="'+r.id+'">Approve</button>':r.status==='approved'?'<button class="action-btn" data-publish="'+r.id+'">Publish</button>':'—')+'</td></tr>')));
}
function renderAdminLookup(){
if(!$('adminLookupResults'))return;
const q=($('adminResultLookupSearch').value||'').trim().toLowerCase(),session=$('adminLookupSession').value,term=$('adminLookupTerm').value;
if(q.length<2){setHTML('adminLookupResults','<p class="empty">Enter at least two characters to search published student results.</p>');return;}
const rows=state.results.filter(r=>r.status==='published'&&String(r.session_id)===session&&r.term===term&&[r.admission_number,r.first_name,r.last_name].join(' ').toLowerCase().includes(q));
setHTML('adminLookupResults',table(['Student','Admission No.','Class','Subject','CA','Exam','Total'],rows.map(r=>'<tr><td>'+esc(r.last_name+' '+r.first_name)+'</td><td>'+esc(r.admission_number)+'</td><td>'+esc(r.class_name||'—')+'</td><td>'+esc(r.subject_name)+'</td><td>'+esc(r.ca_score??'—')+'</td><td>'+esc(r.exam_score??'—')+'</td><td>'+esc(r.total_score??'—')+'</td></tr>')));
}
async function bulkPublishApproved(){
const session=$('adminResultSession').value,term=$('adminResultTerm').value;
const rows=state.results.filter(r=>String(r.session_id)===session&&r.term===term&&r.status==='approved');
if(!rows.length){notice('There are no approved results to publish for this session and term.',true);return;}
if(!confirm('Publish '+rows.length+' approved results for this session and term?'))return;
try{for(const r of rows)await api('school/results/'+r.id+'/publish',{method:'PATCH'});notice(rows.length+' results published.');await loadSchool();}catch(e){notice('Bulk publication stopped: '+e.message,true);await loadSchool();}
}
function renderAdminBroadsheet(){
 const target=$('adminBroadsheet');if(!target)return;
 const classId=$('adminBroadsheetClass').value,session=$('adminBroadsheetSession').value,term=$('adminBroadsheetTerm').value;
 const allRows=state.results.filter(r=>String(r.class_id||'')===classId&&String(r.session_id)===session&&r.term===term);
 const published=allRows.filter(r=>r.status==='published');
 const classStudents=state.students.filter(s=>String(s.class_id)===classId&&s.status==='active')
  .sort((a,b)=>(a.last_name+' '+a.first_name).localeCompare(b.last_name+' '+b.first_name));
  const subjectById=new Map(state.subjects.map(x=>[String(x.id),x]));
  const registeredIds=[...new Set(classStudents.flatMap(s=>String(s.subject_ids||'').split(',').map(x=>x.trim()).filter(Boolean)))];
  const classSubjects=registeredIds.map(id=>subjectById.get(id)).filter(Boolean);
  const subjectNames=[...new Set(classSubjects.map(x=>x.name))].sort((a,b)=>a.localeCompare(b));
 if(!classStudents.length){target.innerHTML='<p class="empty">No active students are registered in this class.</p>';if($('adminBroadsheetActions'))$('adminBroadsheetActions').hidden=true;return;}
 if(!subjectNames.length){target.innerHTML='<p class="empty">No subjects have been selected for students in this class.</p>';if($('adminBroadsheetActions'))$('adminBroadsheetActions').hidden=true;return;}
 const band=(score,rules)=>rules.find(x=>Number(score)>=Number(x.min_score)&&Number(score)<=Number(x.max_score));
 const heads=['Position','Admission No.','Student',...subjectNames.map(n=>n+' (Score / Grade)'),'Total','Average','Completion','Principal comment'];
 const computed=classStudents.map(s=>{
   const registered=new Set(String(s.subject_ids||'').split(',').map(x=>x.trim()).filter(Boolean));
   const eligible=[...registered].map(id=>subjectById.get(id)).filter(x=>x&&x.active!==false&&Number(x.active)!==0);
   const own=published.filter(r=>String(r.student_id)===String(s.id));
   const expected=eligible.length,completed=eligible.filter(x=>own.some(r=>String(r.subject_id)===String(x.id))).length;
   const scores=subjectNames.map(name=>{
    const offering=eligible.find(x=>x.name===name);
    if(!offering)return '<span class="muted">N/A</span>';
    const result=own.find(r=>String(r.subject_id)===String(offering.id));
    if(!result){
     const pending=allRows.find(r=>String(r.student_id)===String(s.id)&&String(r.subject_id)===String(offering.id));
     return pending?'<span class="broadsheet-pending">'+esc(pending.status==='approved'?'Approved · awaiting publication':pending.status==='submitted'?'Submitted · awaiting approval':'Draft')+'</span>':'<span class="broadsheet-missing">Missing</span>';
    }
    const grade=band(result.total_score,state.gradeRules);
    return '<strong>'+esc(Number(result.total_score).toFixed(2))+'</strong>'+(grade?' <span class="broadsheet-grade">('+esc(grade.grade_label)+')</span>':'');
   });
   const complete=expected>0&&completed===expected;
   const total=complete?own.filter(r=>eligible.some(x=>String(x.id)===String(r.subject_id))).reduce((sum,r)=>sum+Number(r.total_score||0),0):null;
   const average=total===null?null:Number((total/expected).toFixed(2)),comment=average===null?null:band(average,state.principalRules);
   const completion=expected===0?'No subjects registered':completed+'/'+expected+(complete?' · Complete':' · Incomplete');
   return {student:s,scores,total,average,comment,completion,complete};
  });
 const ranked=[...computed].filter(x=>x.complete&&x.average!==null).sort((a,b)=>b.average-a.average);
 const positions=new Map();let previousAverage=null,currentPosition=0;
 ranked.forEach((item,index)=>{if(previousAverage===null||item.average!==previousAverage)currentPosition=index+1;positions.set(String(item.student.id),currentPosition);previousAverage=item.average;});
 const body=computed.map(item=>{
   const s=item.student,position=positions.get(String(s.id));
   return '<tr><td>'+(position?'<strong>'+position+'</strong>':'—')+'</td><td>'+esc(s.admission_number)+'</td><td>'+esc(s.last_name+' '+s.first_name+' '+(s.other_names||''))+'</td>'+item.scores.map(x=>'<td>'+x+'</td>').join('')+'<td><strong>'+(item.total===null?'—':item.total.toFixed(2))+'</strong></td><td><strong>'+(item.average===null?'—':item.average.toFixed(2))+'</strong></td><td>'+esc(item.completion)+'</td><td>'+esc(item.comment?.principal_comment||'—')+'</td></tr>';
  });
 const sessionName=state.sessions.find(x=>String(x.id)===session)?.name||'';
 const className=state.classes.find(x=>String(x.id)===classId)?.name||'';
 const completeCount=classStudents.filter(s=>{const reg=String(s.subject_ids||'').split(',').map(v=>v.trim()).filter(id=>subjectById.has(id));return reg.length>0&&reg.every(id=>published.some(r=>String(r.student_id)===String(s.id)&&String(r.subject_id)===id));}).length;
 target.innerHTML='<div class="broadsheet-heading"><h2>'+esc(state.school?.name||state.user.school_name||'School')+'</h2><h3>CLASS RESULT BROADSHEET</h3><p>'+esc(className)+' · '+esc(sessionName)+' · '+esc(term)+' term</p><p>'+classStudents.length+' active students · '+completeCount+' complete</p></div>'+table(heads,body);
 if($('adminBroadsheetActions'))$('adminBroadsheetActions').hidden=false;
}
async function loadAdminMonitoring(){
try{
const sessionId=$('adminMonitorSession')?.value||state.sessions.find(s=>s.is_active)?.id,term=$('adminMonitorTerm')?.value||'first';
if(!sessionId){$('adminMonitoringMessage').textContent='Create an academic session before viewing monitoring.';return;}
const d=await api('school/monitoring?sessionId='+encodeURIComponent(sessionId)+'&term='+encodeURIComponent(term));
window.adminMonitoringData=d;renderAdminMonitoring(d);$('adminMonitoringMessage').textContent='Monitoring data refreshed.';
}catch(e){if($('adminMonitoringMessage'))$('adminMonitoringMessage').textContent=e.message;}
}
function renderAdminMonitoring(d){
const teacherId=$('adminMonitorTeacher')?.value||'';
const teachers=d.teacherProgress.filter(t=>!teacherId||String(t.teacher_id)===teacherId);
setHTML('adminTeacherProgress',table(['Teacher','Assignments','Expected entries','Submitted+','Drafts','Outstanding'],teachers.map(t=>'<tr><td>'+esc(t.teacher_name)+'</td><td>'+t.assignment_count+'</td><td>'+t.expected_entries+'</td><td>'+t.completed_entries+'</td><td>'+t.draft_entries+'</td><td>'+Math.max(0,Number(t.expected_entries)-Number(t.completed_entries))+'</td></tr>')));
setHTML('adminStudentCoverage',table(['Student','Admission No.','Class','Subject','Status'],d.studentCoverage.map(s=>'<tr><td>'+esc(s.last_name+' '+s.first_name)+'</td><td>'+esc(s.admission_number)+'</td><td>'+esc(s.class_name)+'</td><td>'+esc(s.subject_name)+'</td><td>'+pill(s.status)+'</td></tr>')));
}
async function handleAdminSubmit(e){
const f=e.target;if(!f.matches('form[data-admin-action]'))return;
e.preventDefault();const action=f.dataset.adminAction,d=Object.fromEntries(new FormData(f));
try{
if(action==='student'){d.subjectIds=Array.from(f.querySelectorAll('input[name="subjectIds"]:checked:not(:disabled)')).map(x=>Number(x.value));if(isJss(d.classId))d.department='';await api('school/students',{method:'POST',body:JSON.stringify(d)});}
if(action==='class')await api('school/classes',{method:'POST',body:JSON.stringify(d)});
if(action==='teacher')await api('school/teachers',{method:'POST',body:JSON.stringify(d)});
if(action==='subject'){await api('school/subjects',{method:'POST',body:JSON.stringify(d)});}
if(action==='edit-subject'){const subjectId=d.id;delete d.id;await api('school/subjects/'+subjectId,{method:'PATCH',body:JSON.stringify(d)});}
 if(action==='school-profile'){const logoFile=f.querySelector('input[name="logoFile"]')?.files?.[0];delete d.logoFile;d.logoUrl=state.school?.logo_url||'';await api('school/profile',{method:'PATCH',body:JSON.stringify(d)});if(logoFile){const uploaded=await fetch('/api/school/profile/logo',{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':logoFile.type},body:logoFile});const result=await uploaded.json().catch(()=>({}));if(!uploaded.ok)throw Error(result.error||'Logo upload failed');}}
if(action==='session'){const created=await api('school/sessions',{method:'POST',body:JSON.stringify(d)});window.__sessionCreateMessage=created.isActive?'Academic session created and activated because no active session existed.':'Academic session created. Use Set active if this is the session students should be registered under.';}
if(action==='assignment')await api('school/assignments',{method:'POST',body:JSON.stringify(d)});
if(action==='class-teacher')await api('school/class-teacher-assignments',{method:'POST',body:JSON.stringify(d)});
if(action==='edit-student'){const id=d.id;d.subjectIds=Array.from(f.querySelectorAll('input[name="subjectIds"]:checked')).map(x=>Number(x.value));if(isJss(d.classId))d.department='';delete d.id;await api('school/students/'+id,{method:'PATCH',body:JSON.stringify(d)});}if(action==='edit-teacher'){const id=d.id;delete d.id;await api('school/teachers/'+id,{method:'PATCH',body:JSON.stringify(d)});}
f.reset();await loadSchool();const message=$(action==='school-profile'?'adminSchoolProfileMessage':action==='student'?'adminStudentMessage':action==='teacher'?'adminTeacherMessage':action==='subject'||action==='edit-subject'?'adminSubjectMessage':action==='session'?'adminSessionMessage':action==='assignment'?'adminAssignmentMessage':action==='class-teacher'?'adminClassTeacherMessage':'');if(message)message.textContent=action==='school-profile'?'School profile and brand identity saved successfully.':'Saved successfully.';
}catch(x){const target={student:'adminStudentMessage',teacher:'adminTeacherMessage',subject:'adminSubjectMessage','school-profile':'adminSchoolProfileMessage','edit-subject':'adminSubjectMessage',session:'adminSessionMessage',assignment:'adminAssignmentMessage','class-teacher':'adminClassTeacherMessage','edit-student':'adminStudentMessage','edit-teacher':'adminTeacherMessage'}[action];if($(target))$(target).textContent=x.message;else notice(x.message,true);}
}
function renderTeacher(){
 const nav=$('navLinks');if(!nav)return;
 nav.innerHTML='<a href="#teacher-score-entry" class="active">Subject score entry</a><a href="#teacher-class-comments">Class teacher comments</a>';
 const links=[...nav.querySelectorAll('a')];
 links.forEach(a=>a.addEventListener('click',()=>{links.forEach(x=>x.classList.remove('active'));a.classList.add('active');}));
 $('welcome').textContent='Teacher Portal';
 $('roleText').textContent='Enter subject scores and manage your assigned class comments.';
 setHTML('stats','');
 setHTML('overviewContent','');
 setHTML('managementContent','');
 setHTML('resultsContent','');
 $('overview').hidden=true;
 $('management').hidden=false;
 $('results').hidden=true;
 $('management').innerHTML=
 '<section class="panel teacher-korecome-panel" id="teacher-score-entry"><h2>Subject score entry</h2>'+
 '<div class="teacher-toolbar"><label>Assignment<select id="teacherAssignment"><option value="">Select assignment</option>'+state.assignments.map(a=>'<option value="'+a.id+'">'+esc(a.class_name)+(a.department_scope?' · '+esc(a.department_scope):'')+' — '+esc(a.subject_name)+'</option>').join('')+'</select></label>'+
 '<label>Academic session<select id="teacherSession">'+state.sessions.map(s=>'<option value="'+s.id+'" '+(s.is_active?'selected':'')+'>'+esc(s.name)+(s.is_active?' (Active)':'')+'</option>').join('')+'</select></label>'+
 '<label>Term<select id="teacherTerm"><option value="first">First Term</option><option value="second">Second Term</option><option value="third">Third Term</option></select></label>'+
 '<button type="button" class="primary" id="teacherLoadSheet">Load score sheet</button></div>'+
 '<div class="table-wrap" id="teacherScoreSheet"></div><div class="teacher-score-actions" id="teacherScoreActions" hidden><button type="button" class="secondary" id="teacherSaveDraft">Save draft</button><button type="button" class="primary" id="teacherSubmitResults">Submit results</button></div><p id="teacherScoreMessage" role="status"></p></section>'+
 '<section class="panel teacher-korecome-panel" id="teacher-class-comments"><h2>Class teacher comments</h2><p class="muted">This section appears when the administrator assigns you as a class teacher. Comments are saved separately for each student and can be edited before or after result publication.</p>'+
 '<div class="teacher-toolbar teacher-comment-toolbar"><label>Assigned class<select id="teacherClassTeacherClass"><option value="">Select assigned class</option>'+((state.classTeacherAssignments||[]).map(a=>'<option value="'+a.id+'">'+esc(a.class_name)+' — '+esc(a.session_name)+'</option>').join(''))+'</select></label>'+
 '<label>Term<select id="teacherClassTeacherTerm"><option value="first">First Term</option><option value="second">Second Term</option><option value="third">Third Term</option></select></label>'+
 '<button type="button" class="primary" id="teacherLoadClass">Load class</button></div><div class="table-wrap" id="teacherClassTeacherStudents"></div><p id="teacherClassTeacherMessage" role="status"></p></section>';
 setHTML('resultEntry','');
 $('teacherLoadSheet').addEventListener('click',loadTeacherScoreSheet);
 $('teacherSaveDraft').addEventListener('click',()=>saveTeacherScoreSheet(false));
 $('teacherSubmitResults').addEventListener('click',()=>saveTeacherScoreSheet(true));
 $('teacherLoadClass').addEventListener('click',loadTeacherClass);
}
async function loadTeacherScoreSheet(){
 const assignmentId=$('teacherAssignment').value,sessionId=$('teacherSession').value,term=$('teacherTerm').value;
 const message=$('teacherScoreMessage'),sheet=$('teacherScoreSheet'),actions=$('teacherScoreActions');
 if(!assignmentId||!sessionId){message.textContent='Select an assignment and academic session.';actions.hidden=true;sheet.innerHTML='';return;}
 const assignment=state.assignments.find(a=>String(a.id)===String(assignmentId));
 if(!assignment){message.textContent='The selected assignment is unavailable.';return;}
 message.textContent='Loading score sheet…';sheet.innerHTML='';actions.hidden=true;
 try{
  const data=await api('school/results?'+new URLSearchParams({sessionId,term}));
  const resultByStudent=new Map(data.results.filter(r=>String(r.subject_id)===String(assignment.subject_id)).map(r=>[String(r.student_id),r]));
  const students=state.students.filter(s=>String(s.class_id)===String(assignment.class_id)&&s.status==='active'&&
   (!assignment.department_scope||s.department===assignment.department_scope)&&
   String(s.subject_ids||'').split(',').map(x=>x.trim()).includes(String(assignment.subject_id)));
  if(!students.length){message.textContent='No active students are registered for this subject in the assigned class and department.';return;}
  window.__teacherScoreSheet={assignmentId:Number(assignmentId),sessionId:Number(sessionId),term,students,assignment,resultByStudent};
  sheet.innerHTML='<h3>'+esc(assignment.class_name)+(assignment.department_scope?' — '+esc(assignment.department_scope):'')+' · '+esc(assignment.subject_name)+'</h3>'+
   '<p class="muted">Previously submitted, approved or published rows are locked. Save drafts while you work; submit when every remaining student has complete scores.</p>'+
   '<table class="teacher-score-grid"><thead><tr><th>Student</th><th>Status</th><th>CA</th><th>Exam</th></tr></thead><tbody>'+
   students.map((s,i)=>{const r=resultByStudent.get(String(s.id)),locked=!!r&&r.status!=='draft';return '<tr data-teacher-student="'+s.id+'"><td class="teacher-student-name">'+esc(s.last_name+' '+s.first_name+' '+(s.other_names||''))+'</td><td><span class="pill '+esc(r?.status||'not_started')+'">'+esc(r?.status||'Not entered')+'</span></td><td><input class="teacher-score-input" type="number" min="0" max="100" step="0.01" inputmode="decimal" data-score="ca" value="'+(r?.ca_score??'')+'" '+(locked?'disabled':'')+' aria-label="CA score for '+esc(s.last_name)+'"></td><td><input class="teacher-score-input" type="number" min="0" max="100" step="0.01" inputmode="decimal" data-score="exam" value="'+(r?.exam_score??'')+'" '+(locked?'disabled':'')+' aria-label="Exam score for '+esc(s.last_name)+'"></td></tr>';}).join('')+
   '</tbody></table>';
  actions.hidden=false;message.textContent='Score sheet loaded.';
 }catch(e){message.textContent=e.message;actions.hidden=true;}
}
function teacherRowLocked(row){return !!row.querySelector('[data-score="ca"]')?.disabled;}
async function saveTeacherScoreSheet(submit){
 const ctx=window.__teacherScoreSheet,message=$('teacherScoreMessage');
 if(!ctx){message.textContent='Load a score sheet first.';return;}
 const rows=[...document.querySelectorAll('#teacherScoreSheet tr[data-teacher-student]')];
 const pending=rows.map(row=>({row,studentId:Number(row.dataset.teacherStudent),ca:row.querySelector('[data-score="ca"]').value,exam:row.querySelector('[data-score="exam"]').value})).filter(x=>!teacherRowLocked(x.row));
 if(!pending.length){message.textContent='All students in this score sheet have already been submitted.';return;}
 if(submit){
  const incomplete=pending.filter(x=>x.ca.trim()===''||x.exam.trim()==='');
  if(incomplete.length){message.textContent='Enter both CA and exam scores for every student who is not yet submitted.';return;}
  const invalid=pending.find(x=>!Number.isFinite(Number(x.ca))||!Number.isFinite(Number(x.exam))||Number(x.ca)<0||Number(x.exam)<0||Number(x.ca)>100||Number(x.exam)>100||Number(x.ca)+Number(x.exam)>100);
  if(invalid){message.textContent='Each score must be between 0 and 100 and the combined score cannot exceed 100.';return;}
  if(!confirm('Submit scores? Submitted results cannot be edited by the teacher.'))return;
 }else if(pending.every(x=>x.ca.trim()===''&&x.exam.trim()==='')){message.textContent='Enter at least one score before saving a draft.';return;}
 message.textContent=submit?'Submitting results…':'Saving draft…';
 let saved=0;
 try{
  for(const item of pending){
   if(!submit&&item.ca.trim()===''&&item.exam.trim()==='')continue;
   await api('school/results',{method:'POST',body:JSON.stringify({studentId:item.studentId,subjectId:ctx.assignment.subject_id,sessionId:ctx.sessionId,term:ctx.term,caScore:item.ca.trim()===''?null:Number(item.ca),examScore:item.exam.trim()===''?null:Number(item.exam),submit})});
   saved++;
  }
  const latest=await api('school/results?'+new URLSearchParams({sessionId:ctx.sessionId,term:ctx.term}));
  state.results=latest.results;
  message.textContent=(submit?'Submitted ':'Draft saved for ')+saved+' student(s).';
  await loadTeacherScoreSheet();
 }catch(e){message.textContent=(submit?'Submission':'Draft save')+' stopped after '+saved+' student(s): '+e.message+'. Reload the score sheet to confirm saved rows.';}
}
async function loadTeacherClass(){
 const assignmentId=$('teacherClassTeacherClass').value,term=$('teacherClassTeacherTerm').value,target=$('teacherClassTeacherStudents'),message=$('teacherClassTeacherMessage');
 if(!assignmentId){message.textContent='Select an assigned class.';target.innerHTML='';return;}
 message.textContent='Loading class…';target.innerHTML='';
 try{
  const d=await api('school/class-teacher/students?'+new URLSearchParams({assignmentId,term}));
  target.innerHTML=d.students.length?'<table><thead><tr><th>Student</th><th>Class teacher comment</th><th>Action</th></tr></thead><tbody>'+
   d.students.map(s=>'<tr><td>'+esc(s.last_name+' '+s.first_name+' '+(s.other_names||''))+'</td><td><textarea class="teacher-comment-input" data-comment-student="'+s.id+'" maxlength="2000">'+esc(s.comment_text||'')+'</textarea></td><td><button class="primary" type="button" data-save-class-comment="'+s.id+'">Save</button></td></tr>').join('')+
   '</tbody></table>':'<p class="empty">No students found for this assigned class and session.</p>';
  message.textContent='Class loaded.';
 }catch(e){message.textContent=e.message;}
}
async function saveTeacherClassComment(studentId,button){
 const assignmentId=$('teacherClassTeacherClass').value,term=$('teacherClassTeacherTerm').value;
 const input=document.querySelector('[data-comment-student="'+studentId+'"]');
 if(!input)return;
 try{
  const d=await api('school/class-teacher/comments/'+studentId,{method:'PUT',body:JSON.stringify({assignmentId,term,comment:input.value})});
  $('teacherClassTeacherMessage').textContent=d.message;
  if(button){button.textContent='Saved';setTimeout(()=>{button.textContent='Save';},1200);}
 }catch(e){$('teacherClassTeacherMessage').textContent=e.message;}
}
document.addEventListener('submit',async e=>{
const f=e.target;
if(f.matches('form[data-owner-action="bulk-student-cards"]')){e.preventDefault();const d=Object.fromEntries(new FormData(f));const button=f.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Generating PINs…';try{const result=await api('platform/owner/schools/'+state.ownerSchoolId+'/student-cards/bulk',{method:'POST',body:JSON.stringify(d)});const report=$('ownerBulkPinReport');report.innerHTML='<div class="owner-pin-report"><h4>PIN generation report</h4><div><span>Students in scope</span><strong>'+result.totalStudents+'</strong></div><div><span>New PINs generated</span><strong>'+result.generated+'</strong></div><div><span>Already had active PINs</span><strong>'+result.alreadyIssued+'</strong></div><div><span>Not generated</span><strong>'+result.notGenerated+'</strong></div><p>'+esc(result.sessionName)+' · '+esc(result.term)+' term</p></div>';const cards=$('ownerBulkPinCards');if(result.cards.length){cards.innerHTML='<div class="owner-print-toolbar"><p class="muted">New PINs are shown once. Print or save these cards now; plaintext PINs cannot be retrieved later.</p><button type="button" class="primary" id="ownerPrintPinCards">Print '+result.cards.length+' student cards</button></div><div id="ownerPrintablePinCards" class="owner-print-cards" style="--card-primary:'+esc(result.brandPrimary)+';--card-secondary:'+esc(result.brandSecondary)+';--card-accent:'+esc(result.brandAccent)+';--card-background:'+esc(result.brandBackground)+'">'+Array.from({length:Math.ceil(result.cards.length/10)},(_,page)=>'<section class="owner-print-page" aria-label="PIN cards sheet '+(page+1)+'">'+result.cards.slice(page*10,(page+1)*10).map(c=>'<article class="owner-pin-card"><div class="owner-card-top"><div class="owner-card-logo">'+(result.schoolLogo?'<img src="'+esc(result.schoolLogo)+'" alt="">':'<span>'+esc(result.schoolName.slice(0,1))+'</span>')+'</div><div class="owner-card-school-wrap"><div class="owner-card-school">'+esc(result.schoolName)+'</div><div class="owner-card-subtitle">STUDENT RESULT ACCESS</div></div><div class="owner-card-mark">'+esc(result.schoolName.slice(0,2).toUpperCase())+'</div></div><div class="owner-card-main"><div class="owner-card-name">'+esc(c.studentName)+'</div><div class="owner-card-meta"><span>ADMISSION NUMBER<strong>'+esc(c.admissionNumber)+'</strong></span><span>CLASS<strong>'+esc(c.className||'—')+'</strong></span></div><div class="owner-card-meta owner-card-session"><span>ACADEMIC SESSION<strong>'+esc(result.sessionName)+'</strong></span><span>TERM<strong>'+esc(result.term)+' TERM</strong></span></div><div class="owner-card-pin-row"><div><small>YOUR RESULT ACCESS PIN</small><strong>'+esc(c.pin)+'</strong></div><span class="owner-card-lock">PRIVATE<br>ACCESS</span></div></div><div class="owner-card-footer"><span>Use with your admission number to check your result.</span><b>POWERED BY SCOLIVRA</b></div></article>').join('')+'</section>').join('')+'</div>';}else{cards.innerHTML='<p class="empty">No new PINs were needed. Every active student in this selection already has an active PIN for this session and term.</p>';}}catch(x){$('ownerBulkPinReport').textContent=x.message;}finally{button.disabled=false;button.textContent='Generate PINs for eligible students';}return;}
if(f.matches('form[data-admin-action]')){await handleAdminSubmit(e);return;}
if(!f.matches('form[data-action]'))return;
e.preventDefault();const a=f.dataset.action,d=Object.fromEntries(new FormData(f));
try{if(a==='session')await api('school/sessions',{method:'POST',body:JSON.stringify(d)});if(a==='class')await api('school/classes',{method:'POST',body:JSON.stringify(d)});if(a==='subject')await api('school/subjects',{method:'POST',body:JSON.stringify(d)});if(a==='teacher')await api('school/teachers',{method:'POST',body:JSON.stringify(d)});if(a==='assignment')await api('school/assignments',{method:'POST',body:JSON.stringify(d)});if(a==='student')await api('school/students',{method:'POST',body:JSON.stringify(d)});if(a==='result'){const [classId,subjectId]=d.assignment.split(':');const save=async submit=>api('school/results',{method:'POST',body:JSON.stringify({studentId:Number(d.studentId),subjectId:Number(subjectId),sessionId:Number(d.sessionId),term:d.term,caScore:d.caScore,examScore:d.examScore,submit})});await save(false);if(confirm('Draft saved. Submit this result for administrator review now?'))await save(true);}
await boot();}catch(x){notice(x.message,true);}
});
document.addEventListener('change',e=>{if(e.target?.id!=='adminSchoolLogoFile')return;const file=e.target.files?.[0],img=$('adminSchoolLogoPreview');if(!img)return;if(!file){img.hidden=true;return;}if(!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)||file.size>5*1024*1024){e.target.value='';notice('Choose a PNG, JPG, WEBP or SVG image up to 5 MB.',true);return;}img.src=URL.createObjectURL(file);img.hidden=false;});
document.addEventListener('click',async e=>{
const b=e.target.closest('button');if(!b)return;
try{
if(b.id==='ownerDirectDgsReset'){if(!confirm('Deactivate every active Distinction Gate School result PIN and renumber every admission number from DGS00001?'))return;b.disabled=true;try{const result=await api('platform/owner/distinction-gate/reset-student-access',{method:'POST'});notice(result.message+' '+result.studentsUpdated+' admission numbers updated; '+result.pinsDeactivated+' PINs deactivated.');}finally{b.disabled=false;}return;}
if(b.id==='ownerLoadStudents'){await loadOwnerStudents();return;}
if(b.id==='ownerPrintPinCards'){const cards=$('ownerPrintablePinCards');if(!cards)return;document.body.classList.add('print-owner-pins');const cleanup=()=>{document.body.classList.remove('print-owner-pins');window.removeEventListener('afterprint',cleanup);};window.addEventListener('afterprint',cleanup);window.print();return;}
if(b.id==='adminLogout'){sessionStorage.removeItem('scolivra_token');location.href='/login.html';return;}
if(b.hasAttribute('data-admin-refresh')){await loadSchool();return;}
if(b.dataset.adminSection){showAdminSection(b.dataset.adminSection);return;}
if(b.dataset.adminGo){showAdminSection(b.dataset.adminGo);return;}
if(b.dataset.ownerResetDgs){if(!confirm('This will deactivate ALL active Distinction Gate School result PINs across every academic session and term, and renumber all student admission numbers sequentially from DGS00001. This cannot be undone. Continue?'))return;const result=await api('platform/owner/schools/'+b.dataset.ownerResetDgs+'/reset-student-access',{method:'POST'});notice(result.message+' '+result.studentsUpdated+' admission numbers updated; '+result.pinsDeactivated+' PINs deactivated.');await loadOwnerStudents();return;}
if(b.dataset.approve)await api('platform/owner/schools/'+b.dataset.approve+'/approve',{method:'PATCH'});
if(b.hasAttribute('data-remove-rule')){b.closest('tr')?.remove();}
if(b.dataset.saveClassComment){await saveTeacherClassComment(Number(b.dataset.saveClassComment),b);}
if(b.dataset.session)await api('school/sessions/'+b.dataset.session+'/activate',{method:'PATCH'});
if(b.dataset.approveResult)await api('school/results/'+b.dataset.approveResult+'/approve',{method:'PATCH'});
if(b.dataset.publish)await api('school/results/'+b.dataset.publish+'/publish',{method:'PATCH'});
if(b.dataset.adminDeleteStudent){if(!confirm('Delete this student record? This is allowed only when no results are recorded.'))return;await api('school/students/'+b.dataset.adminDeleteStudent,{method:'DELETE'});await loadSchool();}
if(b.dataset.adminEditStudent){const s=state.students.find(x=>String(x.id)===b.dataset.adminEditStudent),f=$('adminStudentEdit');if(!s||!f)return;f.hidden=false;f.elements.id.value=s.id;f.elements.admissionNumber.value=s.admission_number;f.elements.firstName.value=s.first_name;f.elements.lastName.value=s.last_name;f.elements.otherNames.value=s.other_names||'';f.elements.gender.value=s.gender||'Male';f.elements.classId.value=s.class_id||'';f.elements.department.value=s.department||'';const selected=String(s.subject_ids||'').split(',').filter(Boolean);setHTML('adminEditStudentSubjects',state.subjects.filter(x=>x.active||selected.includes(String(x.id))).map(x=>'<label class="subject-check"><input type="checkbox" name="subjectIds" value="'+x.id+'" '+(selected.includes(String(x.id))?'checked':'')+' '+(!x.active?'disabled':'')+'><span>'+esc(x.name)+(x.code?' · '+esc(x.code):'')+(!x.active?' (inactive)':'')+'</span></label>').join(''));const junior=/^JSS/i.test(state.classes.find(x=>String(x.id)===String(s.class_id))?.name||'');$('adminEditStudentDepartmentWrap').hidden=junior;f.scrollIntoView({behavior:'smooth',block:'center'});}
if(b.hasAttribute('data-admin-cancel-edit')){$('adminStudentEdit').hidden=true;}if(b.dataset.adminEditTeacher){const t=state.teachers.find(x=>String(x.id)===b.dataset.adminEditTeacher),f=$('adminTeacherEdit');if(!t||!f)return;f.hidden=false;f.elements.id.value=t.id;f.elements.staffNumber.value=t.staff_number||'';f.elements.surname.value=t.surname||'';f.elements.firstName.value=t.first_name||'';f.elements.username.value=t.username||'';f.scrollIntoView({behavior:'smooth',block:'center'});}if(b.hasAttribute('data-admin-cancel-teacher')){$('adminTeacherEdit').hidden=true;}
if(b.hasAttribute('data-admin-cancel-subject')){const f=document.querySelector('form[data-admin-action="edit-subject"]');if(f){f.reset();f.hidden=true;}}
if(b.dataset.adminTeacherStatus){await api('school/teachers/'+b.dataset.adminTeacherStatus+'/status',{method:'PATCH',body:JSON.stringify({status:b.dataset.status})});await loadSchool();}
if(b.dataset.adminEditSubject){const subject=state.subjects.find(x=>String(x.id)===b.dataset.adminEditSubject),f=document.querySelector('form[data-admin-action="edit-subject"]');if(!subject||!f)return;f.hidden=false;f.elements.id.value=subject.id;f.elements.name.value=subject.name;f.elements.code.value=subject.code||'';f.scrollIntoView({behavior:'smooth',block:'center'});}
if(b.dataset.adminSubjectStatus){await api('school/subjects/'+b.dataset.adminSubjectStatus+'/status',{method:'PATCH',body:JSON.stringify({active:b.dataset.active==='true'})});await loadSchool();}
if(b.dataset.adminDeleteAssignment){if(!confirm('Remove this teacher assignment?'))return;await api('school/assignments/'+b.dataset.adminDeleteAssignment,{method:'DELETE'});await loadSchool();}
if(b.dataset.adminDeleteClassTeacher){if(!confirm('Remove this class teacher assignment? Existing comments will be retained.'))return;await api('school/class-teacher-assignments/'+b.dataset.adminDeleteClassTeacher,{method:'DELETE'});await loadSchool();}
if(b.dataset.approve||b.dataset.session||b.dataset.approveResult||b.dataset.publish){await boot();}
}catch(x){notice(x.message,true);}
});
if($('refresh'))$('refresh').addEventListener('click',boot);if($('logout'))$('logout').addEventListener('click',()=>{sessionStorage.removeItem('scolivra_token');location.href='/login.html';});document.querySelectorAll('#navLinks a').forEach(a=>a.addEventListener('click',()=>{document.querySelectorAll('#navLinks a').forEach(x=>x.classList.remove('active'));a.classList.add('active');}));boot();
})();