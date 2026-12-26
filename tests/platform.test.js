const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('school API is authenticated, subscription-gated and role-scoped',()=>{const s=read('routes/school.js');assert.match(s,/router\.use\(authenticate,requireActiveSchool,requireRole\('school_admin','teacher'\)\)/);assert.match(s,/WHERE st\.id=\? AND st\.school_id=\?/);assert.match(s,/WHERE id=\? AND school_id=\? AND status='submitted'/);});
test('platform owner routes are role restricted',()=>{const s=read('routes/platform.js');assert.match(s,/owner\/schools.*requireRole\('platform_owner'\)/);assert.match(s,/owner\/schools\/\:id\/subscriptions\/activate.*requireRole\('platform_owner'\)/);});
test('platform owner dashboard exposes rejection and school usage counts',()=>{const p=read('routes/platform.js'),d=read('public/dashboard.js');assert.match(p,/AS student_count/);assert.match(p,/AS teacher_count/);assert.match(d,/data-reject/);assert.match(d,/platform\/owner\/schools\/.*\/reject/);assert.match(d,/student_count/);assert.match(d,/teacher_count/);});
test('platform owner can reactivate suspended schools without bypassing subscription expiry',()=>{const s=read('routes/platform.js'),d=read('public/dashboard.js');assert.match(s,/owner\/schools.*subscription_ends_at/);assert.match(s,/owner\/schools\/:id\/reactivate.*requireRole\('platform_owner'\)/);assert.match(s,/Only suspended schools can be reactivated/);assert.match(s,/subscriptionStatus=hasValidSubscription\?'active':'expired'/);assert.match(s,/school\.reactivated/);assert.match(d,/data-reactivate/);assert.match(d,/data-suspend/);assert.match(d,/subscription_ends_at/);});
test('database enforces tenant-scoped uniqueness and retained records',()=>{const s=read('database/schema.sql');assert.match(s,/UNIQUE KEY uq_student_admission\(school_id,admission_number\)/);assert.match(s,/UNIQUE KEY uq_result\(school_id,student_id,subject_id,session_id,term\)/);assert.match(s,/ON DELETE RESTRICT/);});
test('sensitive mutations write audit events and audit reads are role-scoped',()=>{const a=read('lib/audit.js'),p=read('routes/platform.js'),s=read('routes/school.js');assert.match(a,/INSERT INTO audit_logs/);assert.match(p,/owner\/audit.*requireRole\('platform_owner'\)/);assert.match(s,/router.get\('\/audit',admin/);assert.match(s,/result.published/);assert.match(p,/subscription.activated/);});
test('dashboard never embeds credentials and uses bearer token',()=>{const s=read('public/dashboard.js');assert.match(s,/Authorization:'Bearer '\+token/);assert.match(s,/sessionStorage\.getItem\('scolivra_token'\)/);assert.doesNotMatch(s,/password_hash|DB_PASSWORD|JWT_SECRET/);});
test('parent result PINs are hashed, school-scoped, usage-limited and revocable',()=>{const schema=read('database/schema.sql'),school=read('routes/school.js'),platform=read('routes/platform.js'),server=read('server.js');assert.match(schema,/CREATE TABLE result_access_pins/);assert.match(schema,/pin_hash VARCHAR\(255\)/);assert.match(schema,/CHECK\(max_uses BETWEEN 1 AND 3\)/);assert.match(school,/router\.post\('\/result-pins',admin/);assert.match(school,/bcrypt\.hash\(plainPin,12\)/);assert.match(school,/result\.pin\.issued/);assert.match(school,/toISOString\(\)\.slice\(0,10\)!==expiry/);assert.match(school,/router\.patch\('\/result-pins\/:id\/revoke',admin/);assert.match(platform,/router\.post\('\/public\/result-check'/);assert.match(platform,/bcrypt\.compare\(pin,record\.pin_hash\)/);assert.match(platform,/used_count=used_count\+1/);assert.match(platform,/result\.pin\.used/);assert.match(platform,/r\.status='published'/);assert.match(server,/api\/platform\/public\/result-check.*limit:8/);});
test('parent result page uses the production API and no longer exposes demo PIN fixtures',()=>{const html=read('public/result-check.html'),js=read('public/result-check.js'),dash=read('public/dashboard.js');assert.match(html,/name="schoolSlug"/);assert.match(html,/name="sessionName"/);assert.match(js,/api\/platform\/public\/result-check/);assert.doesNotMatch(js,/localStorage|DEMO_RESULTS|246810/);assert.match(dash,/school\/result-pins/);assert.match(dash,/data-pin-revoke/);assert.match(dash,/resultPin/);});
test('public app and dashboard files exist',()=>{for(const p of ['public/dashboard.html','public/dashboard.js','public/dashboard.css'])assert.ok(fs.existsSync(path.join(__dirname,'..',p)));});

test('account authentication supports per-user session revocation and password changes',()=>{const a=read('middleware/auth.js'),p=read('routes/platform.js'),schema=read('database/schema.sql');assert.match(schema,/token_version INT UNSIGNED NOT NULL DEFAULT 0/);assert.match(a,/claims\.tokenVersion/);assert.match(a,/session has been revoked/);assert.match(p,/router\.post\('\/password',authenticate/);assert.match(p,/bcrypt\.compare\(current,u\.password_hash\)/);assert.match(p,/tokenVersion:version/);});
test('login endpoint has a dedicated rate limit',()=>{const s=read('server.js');assert.match(s,/api\/platform\/login/);assert.match(s,/limit:8/);});
test('dashboard provides password management without exposing credentials',()=>{const s=read('public/dashboard.js');assert.match(s,/passwordForm/);assert.match(s,/platform\/password/);assert.match(s,/sessionStorage\.setItem\('scolivra_token',token\)/);assert.doesNotMatch(s,/password_hash|JWT_SECRET|DB_PASSWORD/);});

test('teacher account lifecycle is school-scoped, audited and revokes sessions',()=>{const s=read('routes/school.js');assert.match(s,/router\.patch\('\/teachers\/:id',admin/);assert.match(s,/router\.post\('\/teachers\/:id\/reset-password',admin/);assert.match(s,/token_version=token_version\+1/);assert.match(s,/teacher\.password\.reset/);});
test('student edits preserve result history and bulk imports are bounded and school-scoped',()=>{const s=read('routes/school.js');assert.match(s,/router\.patch\('\/students\/:id',admin/);assert.match(s,/Class transfer is locked because this student has result history/);assert.match(s,/router\.post\('\/students\/import',admin/);assert.match(s,/rows\.length>500/);assert.match(s,/WHERE school_id=\? AND admission_number=\?/);assert.match(s,/students\.bulk_imported/);});
test('school dashboard exposes teacher controls, student editing and CSV template',()=>{const s=read('public/dashboard.js');assert.match(s,/data-teacher-toggle/);assert.match(s,/data-teacher-reset/);assert.match(s,/data-student-edit/);assert.match(s,/studentCsvFile/);assert.match(s,/school\/students\/import/);assert.match(s,/scolivra-students-template\.csv/);});

test('teacher allocations can be listed, reassigned and removed within a school',()=>{const s=read('routes/school.js'),d=read('public/dashboard.js');assert.match(s,/router\.get\('\/assignments',admin/);assert.match(s,/router\.patch\('\/assignments\/:id',admin/);assert.match(s,/router\.delete\('\/assignments\/:id',admin/);assert.match(s,/teacher\.assignment\.reassigned/);assert.match(s,/teacher\.assignment\.removed/);assert.match(d,/renderAssignmentDirectory/);assert.match(d,/data-assignment-edit/);assert.match(d,/data-assignment-remove/);});

test('school academic configuration is tenant-scoped and supports grading, subjects, class teachers and report comments',()=>{const s=read('routes/school.js'),schema=read('database/schema.sql'),d=read('public/dashboard.js');for(const route of ["configuration'","configuration/assessment","configuration/grades","configuration/subject-rule","configuration/class-teacher","configuration/report","configuration/comments"])assert.ok(s.includes(route));for(const table of ['assessment_settings','grade_bands','class_subject_settings','class_teachers','result_comments','report_settings'])assert.ok(schema.includes('CREATE TABLE '+table));assert.match(s,/ca_max/);assert.match(s,/exam_max/);assert.match(s,/teacher\.assignment/);assert.match(d,/renderAcademicConfiguration/);assert.match(d,/data-action="grades"/);assert.match(d,/data-action="comments"/);});
test('teacher score entry enforces each school configured assessment maximum',()=>{const s=read('routes/school.js');assert.match(s,/SELECT ca_max,exam_max FROM assessment_settings WHERE school_id=\?/);assert.match(s,/ca>caMax/);assert.match(s,/exam>examMax/);});

test('class teachers can access only assigned class students and submit class comments',()=>{const s=read('routes/school.js'),d=read('public/dashboard.js');assert.match(s,/router\.get\('\/my-class',requireRole\('teacher'\)/);assert.match(s,/Only the assigned class teacher can enter this comment/);assert.match(s,/router\.get\('\/reports\/:studentId'/);assert.match(s,/You are not assigned to this student/);assert.match(s,/status='published'/);assert.match(d,/Class teacher comments/);assert.match(d,/data-report=/);});
test('teacher comment updates cannot erase administrator principal comments',()=>{const s=read('routes/school.js');assert.match(s,/req\.user\.role==='school_admin'\?'INSERT INTO result_comments/);assert.match(s,/ON DUPLICATE KEY UPDATE class_teacher_comment=VALUES\(class_teacher_comment\),updated_by=VALUES\(updated_by\)/);});

test('student progression retains session enrollments and decision history',()=>{const s=read('database/schema.sql'),r=read('routes/school.js'),d=read('public/dashboard.js');assert.match(s,/CREATE TABLE student_enrollments/);assert.match(s,/uq_student_session_enrollment/);assert.match(s,/CREATE TABLE student_progression/);assert.match(s,/uq_student_target_progression/);assert.match(r,/router\.get\('\/progression\/candidates'/);assert.match(r,/router\.get\('\/progression\/history\/:studentId'/);assert.match(r,/router\.post\('\/progression\/execute'/);assert.match(r,/targetYear<=sourceYear/);assert.match(r,/await conn\.beginTransaction\(\)/);assert.match(r,/Only|graduated|promoted/);assert.match(d,/renderProgressionPanel/);assert.match(d,/progressionExecute/);assert.match(d,/data-progression-history/);});
test('progression validates promotion, repeat and graduation decisions without deleting historical results',()=>{const r=read('routes/school.js'),s=read('database/schema.sql');assert.match(r,/Promotion requires a different destination class/);assert.match(r,/A repeat decision must retain the same class/);assert.match(r,/Graduated students do not receive a destination class/);assert.match(r,/UPDATE students SET status/);assert.match(s,/student_progression/);assert.match(s,/student_enrollments/);assert.doesNotMatch(r,/DELETE FROM results.*progression/);});
test('historical report class is resolved from the selected session enrollment',()=>{const r=read('routes/school.js');assert.match(r,/en\.session_id=\? LEFT JOIN classes cl ON cl\.id=COALESCE\(en\.class_id,st\.class_id\)/);});

test('historical class-teacher comments use the class enrollment for the selected session',()=>{const r=read('routes/school.js');assert.match(r,/SELECT st\.id,COALESCE\(en\.class_id,st\.class_id\) AS class_id FROM students st LEFT JOIN student_enrollments en ON en\.school_id=st\.school_id AND en\.student_id=st\.id AND en\.session_id=\?/);assert.match(r,/ORDER BY cl\.name,st\.last_name,st\.first_name LIMIT 500/);});

test('progression candidate filtering uses the destination session, allowing students to progress from their prior enrollment',()=>{const r=read('routes/school.js'),d=read('public/dashboard.js');assert.match(r,/const sourceSessionId=id\(req\.query\.sessionId\),targetSessionId=id\(req\.query\.targetSessionId\)/);assert.match(r,/pg\.to_session_id=\?/);assert.match(r,/\[sourceSessionId,targetSessionId,req\.user\.schoolId\]/);assert.match(d,/progression\/candidates\?sessionId=.*targetSessionId=/);});
test('graduated students retain access to historical reports and profile editing uses current placement',()=>{const r=read('routes/school.js');const report=r.slice(r.indexOf("router.get('/reports/:studentId'"),r.indexOf("router.get('/my-class'"));assert.doesNotMatch(report,/st\.status=\\'active\\'/);const edit=r.slice(r.indexOf("router.patch('/students/:id'"),r.indexOf("router.post('/students/import'"));assert.match(edit,/SELECT id,class_id FROM students WHERE id=\? AND school_id=\?/);});

test('progression history resolves the decision actor within the same school tenant',()=>{const r=read('routes/school.js');assert.match(r,/LEFT JOIN users u ON u\.id=p\.decided_by AND u\.school_id=p\.school_id WHERE p\.school_id=\?/);});

test('database enforces tenant integrity with composite foreign keys across school-owned academic records',()=>{const s=read('database/schema.sql');for(const key of ['uq_users_id_school','uq_sessions_id_school','uq_classes_id_school','uq_subjects_id_school','uq_students_id_school'])assert.match(s,new RegExp('UNIQUE KEY '+key+'\\(id,school_id\\)'));for(const fk of ['fk_students_class_tenant','fk_assign_teacher_tenant','fk_assign_class_tenant','fk_assign_subject_tenant','fk_result_pin_student_tenant','fk_result_pin_session_tenant','fk_result_pin_creator_tenant','fk_results_student_tenant','fk_results_subject_tenant','fk_results_session_tenant','fk_results_submitter_tenant','fk_results_approver_tenant','fk_css_class_tenant','fk_css_subject_tenant','fk_ct_class_tenant','fk_ct_teacher_tenant','fk_rc_student_tenant','fk_rc_session_tenant','fk_rc_user_tenant','fk_enrollment_student_tenant','fk_enrollment_session_tenant','fk_enrollment_class_tenant','fk_progression_student_tenant','fk_progression_from_session_tenant','fk_progression_to_session_tenant','fk_progression_from_class_tenant','fk_progression_to_class_tenant','fk_progression_user_tenant'])assert.ok(s.includes('CONSTRAINT '+fk+' FOREIGN KEY('),fk);assert.doesNotMatch(s,/fee_categories|fee_structures|student_fee_charges|fee_payments/);});

test('school approval atomically activates its pending administrator account',()=>{const p=read('routes/platform.js');const route=p.slice(p.indexOf("router.patch('/owner/schools/:id/approve'"),p.indexOf("router.patch('/owner/schools/:id/reject'"));assert.match(route,/beginTransaction/);assert.match(route,/SELECT id,status FROM schools WHERE id=\? FOR UPDATE/);assert.match(route,/Only pending school applications can be approved/);assert.match(route,/No pending school administrator account exists/);assert.match(route,/UPDATE schools SET status='approved'/);assert.match(route,/UPDATE users SET status='active'/);assert.match(route,/await conn.commit\(\)/);assert.match(route,/finally\{conn\.release\(\);?\}/);});

test('teacher result updates use a conditional draft-only write to prevent submission races',()=>{const s=read('routes/school.js');const route=s.slice(s.indexOf("router.post('/results'"),s.indexOf("router.patch('/results/:id/approve'"));assert.match(route,/status='draft'\",\[ca,exam,total,status,req\.user\.userId,existing\[0\]\.id,req\.user\.schoolId\]/);assert.match(route,/if\(!updated\.affectedRows\)return res\.status\(409\)/);});

test('school fee-management functionality is excluded from the results-only product',()=>{const routes=read('routes/school.js'),dashboard=read('public/dashboard.js'),schema=read('database/schema.sql');assert.doesNotMatch(routes,/\/finance\//);assert.doesNotMatch(dashboard,/finance|feeCategory|feeSchedule|generateCharges|data-finance-/i);assert.doesNotMatch(schema,/fee_categories|fee_structures|student_fee_charges|fee_payments/i);});

test('school subscription activation requires a verified payment reference and rejects duplicate references',()=>{const p=read('routes/platform.js'),s=read('database/schema.sql'),d=read('public/dashboard.js');const route=p.slice(p.indexOf("router.post('/owner/schools/:id/subscriptions/activate'"),p.indexOf("router.patch('/owner/schools/:id/suspend'"));assert.match(route,/amount<1/);assert.match(route,/!reference\|\|reference\.length>190\|\|!validPaymentDate/);assert.match(route,/payment_date/);assert.match(route,/already been used/);assert.match(route,/beginTransaction/);assert.match(route,/SELECT id,status,subscription_ends_at FROM schools WHERE id=\? FOR UPDATE/);assert.match(s,/UNIQUE KEY uq_subscription_payment_reference\(payment_reference\)/);assert.match(d,/Verified bank transfer reference/);assert.match(d,/Bank transfer payment date/);assert.match(d,/payment_reference/);assert.match(d,/created_at\)\.toLocaleString/);});

test('SCOLIVRA workspace navigation is separated by user role',()=>{
 const d=read('public/dashboard.js'),h=read('public/dashboard.html');
 assert.ok(d.includes("platform_owner:[['overview','Overview'],['schools','Schools']"));
 assert.ok(d.includes("school_admin:[['overview','Overview'],['students','Students'],['teachers','Teachers']"));
 assert.ok(d.includes("teacher:[['overview','Overview'],['assignments','My classes'],['result-entry','Enter results']"));
 assert.ok(h.includes('data-view-panel="students"'));
 assert.ok(h.includes('data-view-panel="result-entry"'));
});
test('teacher score sheet uses school assessment limits and validates every row before submission',()=>{
 const d=read('public/dashboard.js'),s=read('routes/school.js');
 assert.ok(s.includes("router.get('/assessment'"));
 assert.ok(d.includes("api('school/assessment')"));
 assert.ok(d.includes('Complete both CA and examination scores for every student before submitting'));
 assert.ok(d.includes('data-submit-score-sheet'));
});
test('student result access returns registered subject information',()=>{
 const p=read('routes/platform.js'),j=read('public/result-check.js');
 assert.ok(p.includes('registeredSubjects'));
 assert.ok(p.includes('class_subject_settings'));
 assert.ok(j.includes('Registered subjects'));
 assert.ok(j.includes('Student details'));
});
test('public homepage has no demo or preview entry points',()=>{
 const h=read('public/index.html'),a=read('public/app.js');
 assert.ok(!h.includes('preview.html'));
 assert.ok(!h.includes('preview=1'));
 assert.ok(!h.toLowerCase().includes('demo registration'));
 assert.ok(!a.includes('scolivra.preview'));
 assert.ok(!a.includes('preview=1'));
});

test('student result form maps the admission number field to the API contract',()=>{const h=read('public/result-check.html'),j=read('public/result-check.js');assert.ok(h.includes('name="admission"'));assert.ok(j.includes("values.admissionNumber=String(values.admission||values.admissionNumber||'').trim().toUpperCase()"));assert.ok(j.includes('delete values.admission'));});


test('administrator dashboard follows the Korecome task structure',()=>{
 const d=read('public/dashboard.js'),h=read('public/dashboard.html');
 for(const item of ["['overview','Overview']","['students','Students']","['teachers','Teachers']","['subjects','Subjects']","['sessions','Academic sessions']","['results','Results']","['monitoring','Submission monitoring']"])assert.ok(d.includes(item),item);
 for(const panel of ['overview','students','teachers','subjects','sessions','results','monitoring'])assert.ok(h.includes('data-view-panel="'+panel+'"'),panel);
 assert.ok(d.includes('function refreshSubmissionMonitoring()'));
 assert.ok(d.includes('Expected entries'));
 assert.ok(d.includes('Outstanding'));
});
test('teacher workspace keeps the primary result-entry workflow focused',()=>{
 const d=read('public/dashboard.js'),h=read('public/dashboard.html');
 assert.ok(d.includes("teacher:[['overview','Overview'],['assignments','My classes'],['result-entry','Enter results'],['submissions','Result status']"));
 assert.ok(d.includes('function renderTeacher()'));
 assert.ok(d.includes('Student score sheet'));
 assert.ok(d.includes('renderClassTeacherComments()'));
 assert.ok(h.includes('data-view-panel="result-entry"'));
});
test('school portal does not expose browser-only demo or preview school data',()=>{
 const t=read('public/tenant.js'),s=read('server.js');
 assert.doesNotMatch(t,/localStorage|previewSchool|scolivra\.preview/);
 assert.doesNotMatch(s,/PREVIEW_ONLY|SCOLIVRA preview|database:.*not connected/);
 assert.match(t,/api\/platform\/public\/schools/);
});
test('workspace typography uses a simple consistent Arial hierarchy',()=>{
 const t=read('public/typography.css'),d=read('public/dashboard.css'),r=read('public/result-check.css');
 assert.match(t,/font-family:Arial,Helvetica,sans-serif/);
 assert.match(t,/h1\{font-size:26px;line-height:1\.25\}/);
 assert.match(d,/\.monitor-summary/);
 assert.match(r,/Arial,Helvetica,sans-serif/);
});
