const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('school API is authenticated, subscription-gated and role-scoped',()=>{const s=read('routes/school.js');assert.match(s,/router\.use\(authenticate,requireActiveSchool,requireRole\('school_admin','teacher'\)\)/);assert.match(s,/WHERE st\.id=\? AND st\.school_id=\?/);assert.match(s,/WHERE id=\? AND school_id=\? AND status='submitted'/);});
test('platform owner routes are role restricted',()=>{const s=read('routes/platform.js');assert.match(s,/owner\/schools.*requireRole\('platform_owner'\)/);assert.match(s,/owner\/schools\/\:id\/subscriptions\/activate.*requireRole\('platform_owner'\)/);});
test('database enforces tenant-scoped uniqueness and retained records',()=>{const s=read('database/schema.sql');assert.match(s,/UNIQUE KEY uq_student_admission\(school_id,admission_number\)/);assert.match(s,/UNIQUE KEY uq_result\(school_id,student_id,subject_id,session_id,term\)/);assert.match(s,/ON DELETE RESTRICT/);});
test('sensitive mutations write audit events and audit reads are role-scoped',()=>{const a=read('lib/audit.js'),p=read('routes/platform.js'),s=read('routes/school.js');assert.match(a,/INSERT INTO audit_logs/);assert.match(p,/owner\/audit.*requireRole\('platform_owner'\)/);assert.match(s,/router.get\('\/audit',admin/);assert.match(s,/result.published/);assert.match(p,/subscription.activated/);});
test('dashboard never embeds credentials and uses bearer token',()=>{const s=read('public/dashboard.js');assert.match(s,/Authorization:'Bearer '\+token/);assert.match(s,/sessionStorage\.getItem\('scolivra_token'\)/);assert.doesNotMatch(s,/password_hash|DB_PASSWORD|JWT_SECRET/);});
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

test('school finance is administrator-only, tenant-scoped and keeps a reversible payment ledger',()=>{
 const s=read('routes/school.js'),schema=read('database/schema.sql'),d=read('public/dashboard.js');
 assert.match(s,/router\.get\('\/finance\/summary',admin/);
 assert.match(s,/router\.post\('\/finance\/fees',admin/);
 assert.match(s,/router\.post\('\/finance\/charges\/generate',admin/);
 assert.match(s,/router\.post\('\/finance\/payments',admin/);
 assert.match(s,/router\.post\('\/finance\/payments\/:id\/reverse',admin/);
 assert.match(s,/WHERE charge_id=\? AND school_id=\? AND status='recorded'/);
 assert.match(s,/amountMinor>balance/);
 assert.match(s,/FOR UPDATE/);
 assert.match(s,/finance\.payment\.reversed/);
 assert.match(s,/finance\.payment\.recorded/);
 assert.match(schema,/CREATE TABLE fee_categories/);
 assert.match(schema,/CREATE TABLE fee_structures/);
 assert.match(schema,/CREATE TABLE student_fee_charges/);
 assert.match(schema,/CREATE TABLE fee_payments/);
 assert.match(schema,/UNIQUE KEY uq_school_receipt\(school_id,receipt_number\)/);
 assert.match(schema,/status ENUM\('recorded','reversed'\)/);
 assert.match(d,/function renderFinance\(\)/);
 assert.match(d,/school\/finance\/charges\/generate/);
 assert.match(d,/data-finance-reverse/);
 assert.doesNotMatch(s,/DELETE FROM fee_payments/);
});
