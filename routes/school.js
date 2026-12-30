const router=require('express').Router();
const db=require('../config/db');
const bcrypt=require('bcryptjs');
const {authenticate,requireRole,requireActiveSchool}=require('../middleware/auth');const audit=require('../lib/audit');
router.use(authenticate,requireActiveSchool,requireRole('school_admin','teacher'));
const admin=(req,res,next)=>req.user.role==='school_admin'?next():res.status(403).json({error:'School administrator permission required'});
const id=v=>Number.isSafeInteger(Number(v))&&Number(v)>0?Number(v):null;
const clean=v=>typeof v==='string'?v.trim():'';
async function belongs(table,value,schoolId){const [r]=await db.execute(`SELECT id FROM ${table} WHERE id=? AND school_id=? LIMIT 1`,[value,schoolId]);return r.length>0;}
router.get('/audit',admin,async(req,res,next)=>{try{const [rows]=await db.execute('SELECT id,action,entity_type,entity_id,details,ip_address,created_at FROM audit_logs WHERE school_id=? ORDER BY created_at DESC LIMIT 300',[req.user.schoolId]);res.json({events:rows});}catch(e){next(e);}});
router.get('/me',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT id,name,slug,status,contact_email,address,contact_phone,logo_url FROM schools WHERE id=? LIMIT 1',[req.user.schoolId]);res.json({user:{id:req.user.userId,name:req.user.name,username:req.user.username,role:req.user.role,schoolId:req.user.schoolId},school:rows[0]||null});}catch(e){next(e);}});
router.patch('/profile',admin,async(req,res,next)=>{try{const name=clean(req.body?.name),address=clean(req.body?.address),phone=clean(req.body?.contactPhone),email=clean(req.body?.contactEmail).toLowerCase(),logo=clean(req.body?.logoUrl);if(!name||name.length>180)return res.status(400).json({error:'School name is required (maximum 180 characters)'});if(!email||email.length>190||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:'Enter a valid school contact email'});if(address.length>500||phone.length>60||logo.length>1000)return res.status(400).json({error:'Address, phone or logo URL is too long'});if(logo&&!logo.toLowerCase().startsWith('https://'))return res.status(400).json({error:'Logo URL must start with https://'});await db.execute('UPDATE schools SET name=?,contact_email=?,address=?,contact_phone=?,logo_url=? WHERE id=?',[name,email,address||null,phone||null,logo||null,req.user.schoolId]);await audit(req,'school.profile.updated','school',req.user.schoolId,{name,contactEmail:email});res.json({message:'School profile updated'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'That contact email is already in use'});next(e);}});
router.get('/sessions',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT id,name,is_active,created_at FROM academic_sessions WHERE school_id=? ORDER BY name DESC',[req.user.schoolId]);res.json({sessions:rows});}catch(e){next(e);}});
router.post('/sessions',admin,async(req,res,next)=>{try{const name=clean(req.body?.name);if(!/^\d{4}\/\d{4}$/.test(name))return res.status(400).json({error:'Session must use YYYY/YYYY format'});const [r]=await db.execute('INSERT INTO academic_sessions (school_id,name) VALUES (?,?)',[req.user.schoolId,name]);const [[active]]=await db.execute('SELECT id FROM academic_sessions WHERE school_id=? AND is_active=TRUE LIMIT 1',[req.user.schoolId]);let isActive=!!active;if(!active){await db.execute('UPDATE academic_sessions SET is_active=TRUE WHERE id=? AND school_id=?',[r.insertId,req.user.schoolId]);isActive=true;}await audit(req,'session.created','academic_session',r.insertId,{name,isActive});res.status(201).json({id:r.insertId,name,isActive});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'That academic session already exists'});next(e);}});
router.patch('/sessions/:id/activate',admin,async(req,res,next)=>{try{const sid=id(req.params.id);if(!sid||!await belongs('academic_sessions',sid,req.user.schoolId))return res.status(404).json({error:'Session not found'});const c=await db.getConnection();try{await c.beginTransaction();await c.execute('UPDATE academic_sessions SET is_active=FALSE WHERE school_id=?',[req.user.schoolId]);await c.execute('UPDATE academic_sessions SET is_active=TRUE WHERE id=? AND school_id=?',[sid,req.user.schoolId]);await c.commit();await audit(req,'session.activated','academic_session',sid);res.json({message:'Academic session activated'});}catch(e){await c.rollback();throw e;}finally{c.release();}}catch(e){next(e);}});
router.get('/classes',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT id,name,created_at FROM classes WHERE school_id=? ORDER BY name',[req.user.schoolId]);res.json({classes:rows});}catch(e){next(e);}});
router.post('/classes',admin,async(req,res,next)=>{try{const name=clean(req.body?.name);if(!name||name.length>80)return res.status(400).json({error:'Class name is required (maximum 80 characters)'});const [r]=await db.execute('INSERT INTO classes (school_id,name) VALUES (?,?)',[req.user.schoolId,name]);res.status(201).json({id:r.insertId,name});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Class already exists'});next(e);}});
router.get('/subjects',async(req,res,next)=>{try{const [rows]=await db.execute("SELECT id,name,code,active FROM subjects WHERE school_id=? ORDER BY name",[req.user.schoolId]);res.json({subjects:rows});}catch(e){next(e);}});
router.post('/subjects',admin,async(req,res,next)=>{try{const name=clean(req.body?.name),code=clean(req.body?.code)||null;if(!name||name.length>120||code?.length>30)return res.status(400).json({error:'Subject name is required (maximum 120 characters)'});const [existing]=await db.execute('SELECT id FROM subjects WHERE school_id=? AND name=? LIMIT 1',[req.user.schoolId,name]);if(existing.length)return res.status(409).json({error:'This subject is already in the school catalogue'});const [created]=await db.execute('INSERT INTO subjects (school_id,name,code,active) VALUES (?,?,?,TRUE)',[req.user.schoolId,name,code]);await audit(req,'subject.created','subject',created.insertId,{name,code});res.status(201).json({id:created.insertId,name,code,active:true,message:'Subject added to the school catalogue'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'This subject is already in the school catalogue'});next(e);}});
router.patch('/subjects/:id',admin,async(req,res,next)=>{try{const subjectId=id(req.params.id),name=clean(req.body?.name),code=clean(req.body?.code)||null;if(!subjectId||!name||name.length>120||code?.length>30)return res.status(400).json({error:'Enter a valid subject name (maximum 120 characters) and code (maximum 30 characters)'});const [r]=await db.execute('UPDATE subjects SET name=?,code=? WHERE id=? AND school_id=?',[name,code,subjectId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Subject not found'});await audit(req,'subject.updated','subject',subjectId,{name,code});res.json({message:'Subject updated'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'A subject with that name already exists in this school'});next(e);}});
router.get('/students',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT st.id,st.admission_number,st.first_name,st.last_name,st.other_names,st.gender,st.department,st.admission_session_id,st.class_id,cl.name AS class_name,st.status,(SELECT GROUP_CONCAT(ss.subject_id) FROM student_subjects ss WHERE ss.school_id=st.school_id AND ss.student_id=st.id) AS subject_ids FROM students st LEFT JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id WHERE st.school_id=? ORDER BY st.last_name,st.first_name LIMIT 1000',[req.user.schoolId]);res.json({students:rows});}catch(e){next(e);}});
router.post('/students',admin,async(req,res,next)=>{try{
const b=req.body||{},first=clean(b.firstName),last=clean(b.lastName),other=clean(b.otherNames)||null,gender=clean(b.gender),department=clean(b.department),classId=id(b.classId),sessionId=id(b.sessionId),requested=Array.isArray(b.subjectIds)?b.subjectIds.map(id).filter(Boolean):[];
if(!first||!last||!['Male','Female'].includes(gender)||!classId||!sessionId)return res.status(400).json({error:'Surname, first name, gender, class and active session are required'});
if(!await belongs('classes',classId,req.user.schoolId)||!await belongs('academic_sessions',sessionId,req.user.schoolId))return res.status(400).json({error:'Selected class or academic session does not belong to this school'});
const [[activeSession]]=await db.execute('SELECT is_active FROM academic_sessions WHERE id=? AND school_id=?',[sessionId,req.user.schoolId]);if(!activeSession?.is_active)return res.status(400).json({error:'Select the active academic session'});
const [[cls]]=await db.execute('SELECT name FROM classes WHERE id=? AND school_id=?',[classId,req.user.schoolId]);const junior=/^JSS[1-3]$/i.test(cls.name.trim()),senior=/^SS[1-3]$/i.test(cls.name.trim());if(!junior&&!senior)return res.status(400).json({error:'Select JSS1, JSS2, JSS3, SS1, SS2 or SS3'});if(junior&&department)return res.status(400).json({error:'JSS students do not have a department'});if(senior&&!['Science','Arts','Commercial'].includes(department))return res.status(400).json({error:'Select Science, Arts or Commercial for this SS student'});
const subjectIds=[...new Set(requested)];if(!subjectIds.length)return res.status(400).json({error:'Select at least one subject for this student'});const placeholders=subjectIds.map(()=>'?').join(',');const [validSubjects]=await db.execute(`SELECT id FROM subjects WHERE school_id=? AND active=TRUE AND id IN (${placeholders})`,[req.user.schoolId,...subjectIds]);if(validSubjects.length!==subjectIds.length)return res.status(400).json({error:'One or more selected subjects are unavailable in this school catalogue'});
const conn=await db.getConnection();let lockName='';try{
 const [[schoolRow]]=await conn.execute('SELECT name FROM schools WHERE id=?',[req.user.schoolId]);if(!schoolRow)throw new Error('School record not found');
 const ignored=new Set(['THE','OF','AND','FOR','IN','AT','A','AN','TO']);const words=schoolRow.name.toUpperCase().match(/[A-Z0-9]+/g)||[];let prefix=words.filter(w=>!ignored.has(w)).map(w=>w[0]).join('');if(!prefix)prefix=words.map(w=>w[0]).join('');if(!prefix)throw new Error('Could not derive an admission prefix from the registered school name');
 lockName='scolivra_adm_'+prefix.slice(0,40);const [[lock]]=await conn.execute('SELECT GET_LOCK(?,10) AS acquired',[lockName]);if(Number(lock.acquired)!==1)throw new Error('Could not reserve the next admission number. Please try again.');
 await conn.beginTransaction();
 const [seq]=await conn.execute('SELECT MAX(CAST(SUBSTRING(admission_number, ?) AS UNSIGNED)) AS lastNumber FROM students WHERE admission_number REGEXP ?',[prefix.length+1,'^'+prefix+'[0-9]{5}
}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'A duplicate student or subject registration was detected'});next(e);}});
router.get('/teachers',admin,async(req,res,next)=>{try{const [rows]=await db.execute("SELECT id,staff_number,surname,first_name,username,full_name,status,created_at FROM users WHERE school_id=? AND role='teacher' ORDER BY surname,first_name",[req.user.schoolId]);res.json({teachers:rows});}catch(e){next(e);}});
router.post('/teachers',admin,async(req,res,next)=>{try{const staffNumber=clean(req.body?.staffNumber),surname=clean(req.body?.surname),firstName=clean(req.body?.firstName),username=clean(req.body?.username),password=req.body?.temporaryPassword;if(!staffNumber||staffNumber.length>40||!surname||surname.length>100||!firstName||firstName.length>100||!username||username.length>80||!/^[a-zA-Z0-9._-]+$/.test(username)||typeof password!=='string'||password.length<10)return res.status(400).json({error:'Enter staff number, surname, first name, a valid username and a temporary password of at least 10 characters'});const hash=await bcrypt.hash(password,12),fullName=firstName+' '+surname;const [r]=await db.execute("INSERT INTO users (school_id,full_name,surname,first_name,staff_number,username,email,password_hash,role,status) VALUES (?,?,?,?,?,?,NULL,?,'teacher','active')",[req.user.schoolId,fullName,surname,firstName,staffNumber,username,hash]);await audit(req,'teacher.created','user',r.insertId,{staffNumber,username});res.status(201).json({id:r.insertId,staffNumber,surname,firstName,username,message:'Teacher account created. Share the temporary password securely.'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'That staff number or username is already in use'});next(e);}});
router.get('/my-assignments',requireRole('teacher'),async(req,res,next)=>{try{const [rows]=await db.execute('SELECT ta.id,ta.department_scope,cl.id AS class_id,cl.name AS class_name,su.id AS subject_id,su.name AS subject_name FROM teacher_assignments ta JOIN classes cl ON cl.id=ta.class_id AND cl.school_id=ta.school_id JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id WHERE ta.school_id=? AND ta.teacher_id=? ORDER BY cl.name,su.name',[req.user.schoolId,req.user.userId]);res.json({assignments:rows});}catch(e){next(e);}});
router.post('/assignments',admin,async(req,res,next)=>{try{const teacherId=id(req.body?.teacherId),classId=id(req.body?.classId),subjectId=id(req.body?.subjectId),department=clean(req.body?.departmentScope);if(!teacherId||!classId||!subjectId)return res.status(400).json({error:'Teacher, class and subject are required'});const [t]=await db.execute("SELECT id FROM users WHERE id=? AND school_id=? AND role='teacher' AND status='active'",[teacherId,req.user.schoolId]);const [[cl]]=await db.execute('SELECT name FROM classes WHERE id=? AND school_id=?',[classId,req.user.schoolId]);const junior=cl&&/^JSS[1-3]$/i.test(cl.name.trim()),senior=cl&&/^SS[1-3]$/i.test(cl.name.trim()),scope=junior?'':department;if(!t.length||(!junior&&!senior)||(junior&&department)||(senior&&!['Science','Arts','Commercial'].includes(department)))return res.status(400).json({error:'Choose a valid teacher, class and department'});const [subject]=await db.execute('SELECT id FROM subjects WHERE school_id=? AND id=? AND active=TRUE',[req.user.schoolId,subjectId]);if(!subject.length)return res.status(400).json({error:'Select an active subject from this school catalogue'});const [r]=await db.execute('INSERT INTO teacher_assignments (school_id,teacher_id,class_id,department_scope,subject_id) VALUES (?,?,?,?,?)',[req.user.schoolId,teacherId,classId,scope,subjectId]);await audit(req,'teacher.assignment.created','teacher_assignment',r.insertId,{teacherId,classId,subjectId,department:scope||null});res.status(201).json({id:r.insertId,message:'Teacher assignment created'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'This assignment already exists'});next(e);}});

const score=v=>v===null||v===undefined||v===''?null:(Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100?Number(v):NaN);
async function assigned(req,studentId,subjectId){
 const [rows]=await db.execute("SELECT st.id FROM students st JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id JOIN teacher_assignments ta ON ta.school_id=st.school_id AND ta.class_id=st.class_id AND ta.department_scope=CASE WHEN cl.name LIKE 'JSS%' THEN '' ELSE st.department END JOIN student_subjects ss ON ss.school_id=st.school_id AND ss.student_id=st.id AND ss.subject_id=ta.subject_id WHERE st.id=? AND st.school_id=? AND st.status='active' AND ta.teacher_id=? AND ta.subject_id=?",[studentId,req.user.schoolId,req.user.userId,subjectId]);
 return rows.length>0;
}
router.get('/results',async(req,res,next)=>{try{
 const sessionId=req.query.sessionId?id(req.query.sessionId):null,term=clean(req.query.term).toLowerCase();
 if(term&&!['first','second','third'].includes(term))return res.status(400).json({error:'Invalid term'});
 const args=[req.user.schoolId];let where='r.school_id=?';
 if(sessionId){where+=' AND r.session_id=?';args.push(sessionId);}
 if(term){where+=' AND r.term=?';args.push(term);}
 if(req.user.role==='teacher'){where+=' AND r.submitted_by=?';args.push(req.user.userId);}
 const [rows]=await db.execute(`SELECT r.id,r.student_id,st.class_id,st.admission_number,st.first_name,st.last_name,cl.name AS class_name,r.subject_id,su.name AS subject_name,r.session_id,ac.name AS session_name,r.term,r.ca_score,r.exam_score,r.total_score,r.status FROM results r JOIN students st ON st.id=r.student_id AND st.school_id=r.school_id LEFT JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id JOIN subjects su ON su.id=r.subject_id AND su.school_id=r.school_id JOIN academic_sessions ac ON ac.id=r.session_id AND ac.school_id=r.school_id WHERE ${where} ORDER BY st.last_name,st.first_name,su.name LIMIT 2000`,args);
 res.json({results:rows});
}catch(e){next(e);}});
router.post('/results',requireRole('teacher'),async(req,res,next)=>{try{
 const b=req.body||{},studentId=id(b.studentId),subjectId=id(b.subjectId),sessionId=id(b.sessionId),term=clean(b.term).toLowerCase(),ca=score(b.caScore),exam=score(b.examScore),submit=b.submit===true;
 if(!studentId||!subjectId||!sessionId||!['first','second','third'].includes(term)||Number.isNaN(ca)||Number.isNaN(exam))return res.status(400).json({error:'Provide valid student, subject, session, term and scores between 0 and 100'});
 if(submit&&(ca===null||exam===null))return res.status(400).json({error:'Both CA and exam scores are required before submission'});
 if(ca!==null&&exam!==null&&ca+exam>100)return res.status(400).json({error:'Combined CA and exam score cannot exceed 100'});
 if(!await assigned(req,studentId,subjectId))return res.status(403).json({error:'You are not assigned to this student’s class and subject'});
 const [sessions]=await db.execute('SELECT id FROM academic_sessions WHERE id=? AND school_id=?',[sessionId,req.user.schoolId]);
 if(!sessions.length)return res.status(400).json({error:'Academic session does not belong to this school'});
 const total=ca!==null&&exam!==null?ca+exam:null,status=submit?'submitted':'draft';
 const [existing]=await db.execute('SELECT id,status,submitted_by FROM results WHERE school_id=? AND student_id=? AND subject_id=? AND session_id=? AND term=?',[req.user.schoolId,studentId,subjectId,sessionId,term]);
 if(existing.length&&existing[0].status!=='draft')return res.status(409).json({error:'This result has already been submitted and cannot be overwritten'});
 if(existing.length&&existing[0].submitted_by&&Number(existing[0].submitted_by)!==Number(req.user.userId))return res.status(403).json({error:'This draft belongs to another teacher account'});
 if(existing.length){await db.execute('UPDATE results SET ca_score=?,exam_score=?,total_score=?,status=?,submitted_by=? WHERE id=? AND school_id=?',[ca,exam,total,status,req.user.userId,existing[0].id,req.user.schoolId]);await audit(req,submit?'result.submitted':'result.draft.updated','result',existing[0].id,{studentId,subjectId,sessionId,term});return res.json({id:existing[0].id,status,message:submit?'Result submitted for review':'Draft saved'});}
 const [created]=await db.execute('INSERT INTO results (school_id,student_id,subject_id,session_id,term,ca_score,exam_score,total_score,status,submitted_by) VALUES (?,?,?,?,?,?,?,?,?,?)',[req.user.schoolId,studentId,subjectId,sessionId,term,ca,exam,total,status,req.user.userId]);
 await audit(req,submit?'result.submitted':'result.draft.created','result',created.insertId,{studentId,subjectId,sessionId,term});res.status(201).json({id:created.insertId,status,message:submit?'Result submitted for review':'Draft saved'});
}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'A result already exists for this student, subject, session and term'});next(e);}});
router.patch('/results/:id/approve',admin,async(req,res,next)=>{try{const resultId=id(req.params.id);if(!resultId)return res.status(400).json({error:'Invalid result id'});const [r]=await db.execute("UPDATE results SET status='approved',approved_by=? WHERE id=? AND school_id=? AND status='submitted'",[req.user.userId,resultId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Submitted result not found'});await audit(req,'result.approved','result',resultId);res.json({message:'Result approved'});}catch(e){next(e);}});
router.patch('/results/:id/publish',admin,async(req,res,next)=>{try{const resultId=id(req.params.id);if(!resultId)return res.status(400).json({error:'Invalid result id'});const [r]=await db.execute("UPDATE results SET status='published',published_at=NOW() WHERE id=? AND school_id=? AND status='approved'",[resultId,req.user.schoolId]);if(!r.affectedRows)return res.status(409).json({error:'Only approved results can be published'});await audit(req,'result.published','result',resultId);res.json({message:'Result published'});}catch(e){next(e);}});


router.get('/assignments',admin,async(req,res,next)=>{try{const [rows]=await db.execute("SELECT ta.id,ta.department_scope,u.full_name AS teacher_name,cl.id AS class_id,cl.name AS class_name,su.id AS subject_id,su.name AS subject_name FROM teacher_assignments ta JOIN users u ON u.id=ta.teacher_id AND u.school_id=ta.school_id JOIN classes cl ON cl.id=ta.class_id AND cl.school_id=ta.school_id JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id WHERE ta.school_id=? AND (cl.name NOT LIKE 'SS%' OR ta.department_scope<>'') ORDER BY cl.name,ta.department_scope,su.name,u.full_name",[req.user.schoolId]);res.json({assignments:rows});}catch(e){next(e);}});
router.delete('/assignments/:id',admin,async(req,res,next)=>{try{const assignmentId=id(req.params.id);if(!assignmentId)return res.status(400).json({error:'Invalid assignment'});const [r]=await db.execute('DELETE FROM teacher_assignments WHERE id=? AND school_id=?',[assignmentId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Assignment not found'});await audit(req,'teacher.assignment.removed','teacher_assignment',assignmentId);res.json({message:'Assignment removed'});}catch(e){next(e);}});
router.patch('/students/:id',admin,async(req,res,next)=>{let conn;try{const studentId=id(req.params.id),b=req.body||{},admission=clean(b.admissionNumber),first=clean(b.firstName),last=clean(b.lastName),other=clean(b.otherNames)||null,gender=clean(b.gender),department=clean(b.department),classId=b.classId==null||b.classId===''?null:id(b.classId),subjectIds=Array.isArray(b.subjectIds)?[...new Set(b.subjectIds.map(id).filter(Boolean))]:null;if(!studentId||!admission||!first||!last||admission.length>60||first.length>100||last.length>100)return res.status(400).json({error:'Valid admission number, first name and last name are required'});if(!['Male','Female'].includes(gender))return res.status(400).json({error:'Select a valid gender'});if(!classId||!await belongs('classes',classId,req.user.schoolId))return res.status(400).json({error:'Selected class does not belong to this school'});const [[cls]]=await db.execute('SELECT name FROM classes WHERE id=? AND school_id=?',[classId,req.user.schoolId]);const junior=/^JSS[1-3]$/i.test(cls.name.trim()),senior=/^SS[1-3]$/i.test(cls.name.trim());if(!junior&&!senior)return res.status(400).json({error:'Select a valid JSS or SS class'});if((junior&&department)||(senior&&!['Science','Arts','Commercial'].includes(department)))return res.status(400).json({error:'Select the correct department for this class'});if(subjectIds!==null){if(!subjectIds.length)return res.status(400).json({error:'Select at least one subject for this student'});const [valid]=await db.execute(`SELECT id FROM subjects WHERE school_id=? AND active=TRUE AND id IN (${subjectIds.map(()=>'?').join(',')})`,[req.user.schoolId,...subjectIds]);if(valid.length!==subjectIds.length)return res.status(400).json({error:'One or more selected subjects are unavailable'});}const [old]=await db.execute('SELECT id,class_id FROM students WHERE id=? AND school_id=?',[studentId,req.user.schoolId]);if(!old.length)return res.status(404).json({error:'Student not found'});if(String(old[0].class_id||'')!==String(classId)){const [results]=await db.execute('SELECT id FROM results WHERE student_id=? AND school_id=? LIMIT 1',[studentId,req.user.schoolId]);if(results.length)return res.status(409).json({error:'Class changes are locked because this student already has result records. Existing academic history must be preserved.'});}conn=await db.getConnection();await conn.beginTransaction();await conn.execute('UPDATE students SET admission_number=?,first_name=?,last_name=?,other_names=?,gender=?,department=?,class_id=? WHERE id=? AND school_id=?',[admission,first,last,other,gender,department||null,classId,studentId,req.user.schoolId]);if(subjectIds!==null){await conn.execute('DELETE FROM student_subjects WHERE student_id=? AND school_id=?',[studentId,req.user.schoolId]);for(const sid of subjectIds)await conn.execute('INSERT INTO student_subjects (school_id,student_id,subject_id) VALUES (?,?,?)',[req.user.schoolId,studentId,sid]);}await conn.commit();await audit(req,'student.updated','student',studentId,{admissionNumber:admission,classId,department,gender,subjectIds});res.json({message:'Student record updated'});}catch(e){if(conn)await conn.rollback();if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Admission number already exists in this school'});next(e);}finally{if(conn)conn.release();}});
router.delete('/students/:id',admin,async(req,res,next)=>{try{const studentId=id(req.params.id);if(!studentId)return res.status(400).json({error:'Invalid student'});const [results]=await db.execute('SELECT id FROM results WHERE student_id=? AND school_id=? LIMIT 1',[studentId,req.user.schoolId]);if(results.length)return res.status(409).json({error:'This student has result records and cannot be deleted. Mark the student inactive instead to preserve academic history.'});const [r]=await db.execute('DELETE FROM students WHERE id=? AND school_id=?',[studentId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Student not found'});await audit(req,'student.deleted','student',studentId);res.json({message:'Student deleted'});}catch(e){next(e);}});
router.patch('/teachers/:id',admin,async(req,res,next)=>{try{const teacherId=id(req.params.id),staffNumber=clean(req.body?.staffNumber),surname=clean(req.body?.surname),firstName=clean(req.body?.firstName),username=clean(req.body?.username);if(!teacherId||!staffNumber||staffNumber.length>40||!surname||surname.length>100||!firstName||firstName.length>100||!username||username.length>80||!/^[a-zA-Z0-9._-]+$/.test(username))return res.status(400).json({error:'Enter valid staff number, surname, first name and username'});const [r]=await db.execute("UPDATE users SET staff_number=?,surname=?,first_name=?,full_name=?,username=? WHERE id=? AND school_id=? AND role='teacher'",[staffNumber,surname,firstName,firstName+' '+surname,username,teacherId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Teacher not found'});await audit(req,'teacher.updated','user',teacherId,{staffNumber,username});res.json({message:'Teacher record updated'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Staff number or username already exists'});next(e);}});
router.patch('/teachers/:id/status',admin,async(req,res,next)=>{try{const teacherId=id(req.params.id),status=clean(req.body?.status).toLowerCase();if(!teacherId||!['active','disabled'].includes(status))return res.status(400).json({error:'Choose a valid teacher status'});const [r]=await db.execute("UPDATE users SET status=? WHERE id=? AND school_id=? AND role='teacher'",[status,teacherId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Teacher not found'});await audit(req,'teacher.status.updated','user',teacherId,{status});res.json({message:'Teacher status updated'});}catch(e){next(e);}});
router.patch('/subjects/:id/status',admin,async(req,res,next)=>{try{const subjectId=id(req.params.id),active=req.body?.active;if(!subjectId||typeof active!=='boolean')return res.status(400).json({error:'Choose whether the subject should be active'});const [r]=await db.execute('UPDATE subjects SET active=? WHERE id=? AND school_id=?',[active,subjectId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Subject not found'});await audit(req,'subject.status.updated','subject',subjectId,{active});res.json({message:'Subject status updated'});}catch(e){next(e);}});
router.get('/monitoring',admin,async(req,res,next)=>{try{const sessionId=id(req.query.sessionId),term=clean(req.query.term).toLowerCase();if(!sessionId||!['first','second','third'].includes(term))return res.status(400).json({error:'Select an academic session and term'});if(!await belongs('academic_sessions',sessionId,req.user.schoolId))return res.status(400).json({error:'Selected session does not belong to this school'});const [teacherProgress]=await db.execute("SELECT u.id AS teacher_id,u.full_name AS teacher_name,COUNT(DISTINCT CONCAT(ta.class_id,':',ta.subject_id)) AS assignment_count,COUNT(DISTINCT CONCAT(st.id,':',su.id)) AS expected_entries,COUNT(DISTINCT CASE WHEN r.status IN ('submitted','approved','published') THEN CONCAT(st.id,':',su.id) END) AS completed_entries,COUNT(DISTINCT CASE WHEN r.status='draft' THEN CONCAT(st.id,':',su.id) END) AS draft_entries FROM teacher_assignments ta JOIN users u ON u.id=ta.teacher_id AND u.school_id=ta.school_id JOIN students st ON st.school_id=ta.school_id AND st.class_id=ta.class_id AND st.status='active' JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id AND ta.department_scope=CASE WHEN cl.name LIKE 'JSS%' THEN '' ELSE st.department END JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id JOIN student_subjects ss ON ss.school_id=st.school_id AND ss.student_id=st.id AND ss.subject_id=su.id LEFT JOIN results r ON r.school_id=ta.school_id AND r.student_id=st.id AND r.subject_id=su.id AND r.session_id=? AND r.term=? WHERE ta.school_id=? GROUP BY u.id,u.full_name ORDER BY u.full_name",[sessionId,term,req.user.schoolId]);const [studentCoverage]=await db.execute("SELECT st.id AS student_id,st.admission_number,st.first_name,st.last_name,cl.name AS class_name,su.id AS subject_id,su.name AS subject_name,COALESCE(MAX(r.status),'not_started') AS status FROM students st JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id JOIN teacher_assignments ta ON ta.school_id=st.school_id AND ta.class_id=st.class_id AND ta.department_scope=CASE WHEN cl.name LIKE 'JSS%' THEN '' ELSE st.department END JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id JOIN student_subjects ss ON ss.school_id=st.school_id AND ss.student_id=st.id AND ss.subject_id=su.id LEFT JOIN results r ON r.school_id=st.school_id AND r.student_id=st.id AND r.subject_id=su.id AND r.session_id=? AND r.term=? WHERE st.school_id=? AND st.status='active' GROUP BY st.id,st.admission_number,st.first_name,st.last_name,cl.name,su.id,su.name ORDER BY cl.name,st.last_name,st.first_name,su.name",[sessionId,term,req.user.schoolId]);res.json({teacherProgress,studentCoverage});}catch(e){next(e);}});


router.get('/class-teacher-assignments',admin,async(req,res,next)=>{try{
 const [rows]=await db.execute("SELECT cta.id,cta.teacher_id,cta.class_id,cta.session_id,u.full_name AS teacher_name,cl.name AS class_name,ac.name AS session_name FROM class_teacher_assignments cta JOIN users u ON u.id=cta.teacher_id AND u.school_id=cta.school_id JOIN classes cl ON cl.id=cta.class_id AND cl.school_id=cta.school_id JOIN academic_sessions ac ON ac.id=cta.session_id AND ac.school_id=cta.school_id WHERE cta.school_id=? ORDER BY ac.name DESC,cl.name",[req.user.schoolId]);
 res.json({assignments:rows});
}catch(e){next(e);}});
router.post('/class-teacher-assignments',admin,async(req,res,next)=>{try{
 const teacherId=id(req.body?.teacherId),classId=id(req.body?.classId),sessionId=id(req.body?.sessionId);
 if(!teacherId||!classId||!sessionId)return res.status(400).json({error:'Select a teacher, class and academic session'});
 const [teachers]=await db.execute("SELECT id FROM users WHERE id=? AND school_id=? AND role='teacher' AND status='active'",[teacherId,req.user.schoolId]);
 if(!teachers.length||!await belongs('classes',classId,req.user.schoolId)||!await belongs('academic_sessions',sessionId,req.user.schoolId))return res.status(400).json({error:'The selected teacher, class or session is invalid'});
 const [r]=await db.execute('INSERT INTO class_teacher_assignments (school_id,teacher_id,class_id,session_id) VALUES (?,?,?,?)',[req.user.schoolId,teacherId,classId,sessionId]);
 await audit(req,'class_teacher.assigned','class_teacher_assignment',r.insertId,{teacherId,classId,sessionId});
 res.status(201).json({id:r.insertId,message:'Class teacher assigned successfully'});
}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'A class teacher is already assigned to this class for the selected session'});next(e);}});
router.delete('/class-teacher-assignments/:id',admin,async(req,res,next)=>{try{
 const assignmentId=id(req.params.id);if(!assignmentId)return res.status(400).json({error:'Invalid class teacher assignment'});
 const [r]=await db.execute('DELETE FROM class_teacher_assignments WHERE id=? AND school_id=?',[assignmentId,req.user.schoolId]);
 if(!r.affectedRows)return res.status(404).json({error:'Class teacher assignment not found'});
 await audit(req,'class_teacher.assignment_removed','class_teacher_assignment',assignmentId);
 res.json({message:'Class teacher assignment removed'});
}catch(e){next(e);}});
router.get('/my-class-teacher-assignments',requireRole('teacher'),async(req,res,next)=>{try{
 const [rows]=await db.execute('SELECT cta.id,cta.class_id,cta.session_id,cl.name AS class_name,ac.name AS session_name FROM class_teacher_assignments cta JOIN classes cl ON cl.id=cta.class_id AND cl.school_id=cta.school_id JOIN academic_sessions ac ON ac.id=cta.session_id AND ac.school_id=cta.school_id WHERE cta.school_id=? AND cta.teacher_id=? ORDER BY ac.name DESC,cl.name',[req.user.schoolId,req.user.userId]);
 res.json({assignments:rows});
}catch(e){next(e);}});
router.get('/class-teacher/students',requireRole('teacher'),async(req,res,next)=>{try{
 const assignmentId=id(req.query.assignmentId),term=clean(req.query.term).toLowerCase();
 if(!assignmentId||!['first','second','third'].includes(term))return res.status(400).json({error:'Select an assigned class and valid term'});
 const [assignments]=await db.execute('SELECT id,class_id,session_id FROM class_teacher_assignments WHERE id=? AND school_id=? AND teacher_id=?',[assignmentId,req.user.schoolId,req.user.userId]);
 if(!assignments.length)return res.status(403).json({error:'You are not assigned as class teacher for this class'});
 const a=assignments[0];
 const [students]=await db.execute("SELECT st.id,st.admission_number,st.first_name,st.last_name,st.other_names,cl.name AS class_name,c.comment_text FROM students st JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id LEFT JOIN class_teacher_comments c ON c.school_id=st.school_id AND c.student_id=st.id AND c.session_id=? AND c.term=? WHERE st.school_id=? AND st.class_id=? AND st.status='active' ORDER BY st.last_name,st.first_name,st.other_names",[a.session_id,term,req.user.schoolId,a.class_id]);
 res.json({students,assignment:a});
}catch(e){next(e);}});
router.put('/class-teacher/comments/:studentId',requireRole('teacher'),async(req,res,next)=>{try{
 const studentId=id(req.params.studentId),assignmentId=id(req.body?.assignmentId),term=clean(req.body?.term).toLowerCase(),comment=typeof req.body?.comment==='string'?req.body.comment.trim():'';
 if(!studentId||!assignmentId||!['first','second','third'].includes(term)||comment.length>2000)return res.status(400).json({error:'Enter a valid class, term and comment (maximum 2,000 characters)'});
 const [assignments]=await db.execute('SELECT id,class_id,session_id FROM class_teacher_assignments WHERE id=? AND school_id=? AND teacher_id=?',[assignmentId,req.user.schoolId,req.user.userId]);
 if(!assignments.length)return res.status(403).json({error:'You are not authorised to comment on this class'});
 const a=assignments[0], [students]=await db.execute("SELECT id FROM students WHERE id=? AND school_id=? AND class_id=? AND status='active'",[studentId,req.user.schoolId,a.class_id]);
 if(!students.length)return res.status(403).json({error:'Student does not belong to your assigned class'});
 if(!comment){await db.execute('DELETE FROM class_teacher_comments WHERE school_id=? AND student_id=? AND session_id=? AND term=?',[req.user.schoolId,studentId,a.session_id,term]);return res.json({message:'Class teacher comment cleared'});}
 await db.execute('INSERT INTO class_teacher_comments (school_id,student_id,session_id,term,teacher_id,comment_text) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE teacher_id=VALUES(teacher_id),comment_text=VALUES(comment_text),updated_at=NOW()',[req.user.schoolId,studentId,a.session_id,term,req.user.userId,comment]);
 await audit(req,'class_teacher.comment_saved','class_teacher_comment',studentId,{sessionId:a.session_id,term});
 res.json({message:'Class teacher comment saved'});
}catch(e){next(e);}});



const defaultGradeRules=[
 {min_score:75,max_score:100,grade_label:'A1',grade_remark:'Excellent'},
 {min_score:70,max_score:74.99,grade_label:'B2',grade_remark:'Very Good'},
 {min_score:65,max_score:69.99,grade_label:'B3',grade_remark:'Good'},
 {min_score:60,max_score:64.99,grade_label:'C4',grade_remark:'Credit'},
 {min_score:55,max_score:59.99,grade_label:'C5',grade_remark:'Credit'},
 {min_score:50,max_score:54.99,grade_label:'C6',grade_remark:'Credit'},
 {min_score:45,max_score:49.99,grade_label:'D7',grade_remark:'Pass'},
 {min_score:40,max_score:44.99,grade_label:'E8',grade_remark:'Pass'},
 {min_score:0,max_score:39.99,grade_label:'F9',grade_remark:'Fail'}
];
const defaultPrincipalRules=[
 {min_score:75,max_score:100,principal_comment:'Outstanding'},
 {min_score:65,max_score:74.99,principal_comment:'Commendable'},
 {min_score:50,max_score:64.99,principal_comment:'Average'},
 {min_score:40,max_score:49.99,principal_comment:'Weak'},
 {min_score:0,max_score:39.99,principal_comment:'Poor'}
];
async function ensureResultRules(schoolId){
 for(const [type,rows] of [['grade',defaultGradeRules],['principal_comment',defaultPrincipalRules]]){
  const [existing]=await db.execute('SELECT id FROM school_result_rules WHERE school_id=? AND rule_type=? LIMIT 1',[schoolId,type]);
  if(!existing.length)for(let i=0;i<rows.length;i++){const r=rows[i];await db.execute('INSERT INTO school_result_rules (school_id,rule_type,min_score,max_score,grade_label,grade_remark,principal_comment,sort_order,active) VALUES (?,?,?,?,?,?,?,?,1)',[schoolId,type,r.min_score,r.max_score,r.grade_label||null,r.grade_remark||null,r.principal_comment||null,i]);}
 }
}
function validateRuleBands(rows,type){
 if(!Array.isArray(rows)||!rows.length||rows.length>20)return 'Each rule set must contain between 1 and 20 bands';
 const normalized=rows.map(r=>({min:Number(r.min_score),max:Number(r.max_score),label:clean(r.grade_label),remark:clean(r.grade_remark),comment:clean(r.principal_comment)})).sort((a,b)=>a.min-b.min);
 let next=0;
 for(const r of normalized){
  if(!Number.isFinite(r.min)||!Number.isFinite(r.max)||r.min<0||r.max>100||r.min>r.max)return 'Score bands must be valid values between 0 and 100';
  if(Math.round(r.min*100)!==next)return 'Score bands must cover 0–100 without gaps or overlaps';
  if(type==='grade'&&(!r.label||r.label.length>20||r.remark.length>120||r.comment))return 'Each grade band needs a grade and optional remark only';
  if(type==='principal_comment'&&(!r.comment||r.comment.length>255||r.label||r.remark))return 'Each principal band needs a comment only';
  next=Math.round(r.max*100)+1;
 }
 if(next!==10001)return 'Score bands must cover the full range from 0 to 100';
 return null;
}
router.get('/result-rules',admin,async(req,res,next)=>{try{
 await ensureResultRules(req.user.schoolId);
 const [rows]=await db.execute('SELECT id,rule_type,min_score,max_score,grade_label,grade_remark,principal_comment,sort_order,active FROM school_result_rules WHERE school_id=? AND active=1 ORDER BY rule_type,min_score DESC',[req.user.schoolId]);
 res.json({gradeRules:rows.filter(x=>x.rule_type==='grade'),principalRules:rows.filter(x=>x.rule_type==='principal_comment')});
}catch(e){next(e);}});
router.put('/result-rules',admin,async(req,res,next)=>{
 const grade=req.body?.gradeRules,principal=req.body?.principalRules;
 const invalid=validateRuleBands(grade,'grade')||validateRuleBands(principal,'principal_comment');
 if(invalid)return res.status(400).json({error:invalid});
 const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  await conn.execute('DELETE FROM school_result_rules WHERE school_id=?',[req.user.schoolId]);
  for(const [type,rows] of [['grade',grade],['principal_comment',principal]])for(let i=0;i<rows.length;i++){
   const r=rows[i];
   await conn.execute('INSERT INTO school_result_rules (school_id,rule_type,min_score,max_score,grade_label,grade_remark,principal_comment,sort_order,active) VALUES (?,?,?,?,?,?,?,?,1)',[req.user.schoolId,type,Number(r.min_score),Number(r.max_score),type==='grade'?clean(r.grade_label):null,type==='grade'?(clean(r.grade_remark)||null):null,type==='principal_comment'?clean(r.principal_comment):null,i]);
  }
  await conn.commit();
  await audit(req,'result.rules.updated','school_result_rules',null,{gradeBands:grade.length,principalBands:principal.length});
  res.json({message:'Grading and principal comment rules saved'});
 }catch(e){await conn.rollback();next(e);}finally{conn.release();}
});

module.exports=router;
]);
 const nextNumber=Number(seq[0]?.lastNumber||0)+1;if(nextNumber>99999)throw new Error('This school has reached the five-digit admission-number limit.');
 const admission=prefix+String(nextNumber).padStart(5,'0');
 const [created]=await conn.execute('INSERT INTO students (school_id,admission_number,first_name,last_name,other_names,gender,department,class_id,admission_session_id) VALUES (?,?,?,?,?,?,?,?,?)',[req.user.schoolId,admission,first,last,other,gender,department||null,classId,sessionId]);
 for(const subjectId of subjectIds)await conn.execute('INSERT INTO student_subjects (school_id,student_id,subject_id) VALUES (?,?,?)',[req.user.schoolId,created.insertId,subjectId]);
 await conn.commit();await audit(req,'student.created','student',created.insertId,{admissionNumber:admission,classId,department,gender,sessionId,subjectIds});res.status(201).json({id:created.insertId,admissionNumber:admission,message:'Student registered successfully'});
 }catch(e){try{await conn.rollback();}catch(_){}throw e;}finally{if(lockName){try{await conn.execute('SELECT RELEASE_LOCK(?)',[lockName]);}catch(_){}}conn.release();}
}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'A duplicate student or subject registration was detected'});next(e);}});
router.get('/teachers',admin,async(req,res,next)=>{try{const [rows]=await db.execute("SELECT id,staff_number,surname,first_name,username,full_name,status,created_at FROM users WHERE school_id=? AND role='teacher' ORDER BY surname,first_name",[req.user.schoolId]);res.json({teachers:rows});}catch(e){next(e);}});
router.post('/teachers',admin,async(req,res,next)=>{try{const staffNumber=clean(req.body?.staffNumber),surname=clean(req.body?.surname),firstName=clean(req.body?.firstName),username=clean(req.body?.username),password=req.body?.temporaryPassword;if(!staffNumber||staffNumber.length>40||!surname||surname.length>100||!firstName||firstName.length>100||!username||username.length>80||!/^[a-zA-Z0-9._-]+$/.test(username)||typeof password!=='string'||password.length<10)return res.status(400).json({error:'Enter staff number, surname, first name, a valid username and a temporary password of at least 10 characters'});const hash=await bcrypt.hash(password,12),fullName=firstName+' '+surname;const [r]=await db.execute("INSERT INTO users (school_id,full_name,surname,first_name,staff_number,username,email,password_hash,role,status) VALUES (?,?,?,?,?,?,NULL,?,'teacher','active')",[req.user.schoolId,fullName,surname,firstName,staffNumber,username,hash]);await audit(req,'teacher.created','user',r.insertId,{staffNumber,username});res.status(201).json({id:r.insertId,staffNumber,surname,firstName,username,message:'Teacher account created. Share the temporary password securely.'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'That staff number or username is already in use'});next(e);}});
router.get('/my-assignments',requireRole('teacher'),async(req,res,next)=>{try{const [rows]=await db.execute('SELECT ta.id,ta.department_scope,cl.id AS class_id,cl.name AS class_name,su.id AS subject_id,su.name AS subject_name FROM teacher_assignments ta JOIN classes cl ON cl.id=ta.class_id AND cl.school_id=ta.school_id JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id WHERE ta.school_id=? AND ta.teacher_id=? ORDER BY cl.name,su.name',[req.user.schoolId,req.user.userId]);res.json({assignments:rows});}catch(e){next(e);}});
router.post('/assignments',admin,async(req,res,next)=>{try{const teacherId=id(req.body?.teacherId),classId=id(req.body?.classId),subjectId=id(req.body?.subjectId),department=clean(req.body?.departmentScope);if(!teacherId||!classId||!subjectId)return res.status(400).json({error:'Teacher, class and subject are required'});const [t]=await db.execute("SELECT id FROM users WHERE id=? AND school_id=? AND role='teacher' AND status='active'",[teacherId,req.user.schoolId]);const [[cl]]=await db.execute('SELECT name FROM classes WHERE id=? AND school_id=?',[classId,req.user.schoolId]);const junior=cl&&/^JSS[1-3]$/i.test(cl.name.trim()),senior=cl&&/^SS[1-3]$/i.test(cl.name.trim()),scope=junior?'':department;if(!t.length||(!junior&&!senior)||(junior&&department)||(senior&&!['Science','Arts','Commercial'].includes(department)))return res.status(400).json({error:'Choose a valid teacher, class and department'});const [subject]=await db.execute('SELECT id FROM subjects WHERE school_id=? AND id=? AND active=TRUE',[req.user.schoolId,subjectId]);if(!subject.length)return res.status(400).json({error:'Select an active subject from this school catalogue'});const [r]=await db.execute('INSERT INTO teacher_assignments (school_id,teacher_id,class_id,department_scope,subject_id) VALUES (?,?,?,?,?)',[req.user.schoolId,teacherId,classId,scope,subjectId]);await audit(req,'teacher.assignment.created','teacher_assignment',r.insertId,{teacherId,classId,subjectId,department:scope||null});res.status(201).json({id:r.insertId,message:'Teacher assignment created'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'This assignment already exists'});next(e);}});

const score=v=>v===null||v===undefined||v===''?null:(Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100?Number(v):NaN);
async function assigned(req,studentId,subjectId){
 const [rows]=await db.execute("SELECT st.id FROM students st JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id JOIN teacher_assignments ta ON ta.school_id=st.school_id AND ta.class_id=st.class_id AND ta.department_scope=CASE WHEN cl.name LIKE 'JSS%' THEN '' ELSE st.department END JOIN student_subjects ss ON ss.school_id=st.school_id AND ss.student_id=st.id AND ss.subject_id=ta.subject_id WHERE st.id=? AND st.school_id=? AND st.status='active' AND ta.teacher_id=? AND ta.subject_id=?",[studentId,req.user.schoolId,req.user.userId,subjectId]);
 return rows.length>0;
}
router.get('/results',async(req,res,next)=>{try{
 const sessionId=req.query.sessionId?id(req.query.sessionId):null,term=clean(req.query.term).toLowerCase();
 if(term&&!['first','second','third'].includes(term))return res.status(400).json({error:'Invalid term'});
 const args=[req.user.schoolId];let where='r.school_id=?';
 if(sessionId){where+=' AND r.session_id=?';args.push(sessionId);}
 if(term){where+=' AND r.term=?';args.push(term);}
 if(req.user.role==='teacher'){where+=' AND r.submitted_by=?';args.push(req.user.userId);}
 const [rows]=await db.execute(`SELECT r.id,r.student_id,st.class_id,st.admission_number,st.first_name,st.last_name,cl.name AS class_name,r.subject_id,su.name AS subject_name,r.session_id,ac.name AS session_name,r.term,r.ca_score,r.exam_score,r.total_score,r.status FROM results r JOIN students st ON st.id=r.student_id AND st.school_id=r.school_id LEFT JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id JOIN subjects su ON su.id=r.subject_id AND su.school_id=r.school_id JOIN academic_sessions ac ON ac.id=r.session_id AND ac.school_id=r.school_id WHERE ${where} ORDER BY st.last_name,st.first_name,su.name LIMIT 2000`,args);
 res.json({results:rows});
}catch(e){next(e);}});
router.post('/results',requireRole('teacher'),async(req,res,next)=>{try{
 const b=req.body||{},studentId=id(b.studentId),subjectId=id(b.subjectId),sessionId=id(b.sessionId),term=clean(b.term).toLowerCase(),ca=score(b.caScore),exam=score(b.examScore),submit=b.submit===true;
 if(!studentId||!subjectId||!sessionId||!['first','second','third'].includes(term)||Number.isNaN(ca)||Number.isNaN(exam))return res.status(400).json({error:'Provide valid student, subject, session, term and scores between 0 and 100'});
 if(submit&&(ca===null||exam===null))return res.status(400).json({error:'Both CA and exam scores are required before submission'});
 if(ca!==null&&exam!==null&&ca+exam>100)return res.status(400).json({error:'Combined CA and exam score cannot exceed 100'});
 if(!await assigned(req,studentId,subjectId))return res.status(403).json({error:'You are not assigned to this student’s class and subject'});
 const [sessions]=await db.execute('SELECT id FROM academic_sessions WHERE id=? AND school_id=?',[sessionId,req.user.schoolId]);
 if(!sessions.length)return res.status(400).json({error:'Academic session does not belong to this school'});
 const total=ca!==null&&exam!==null?ca+exam:null,status=submit?'submitted':'draft';
 const [existing]=await db.execute('SELECT id,status,submitted_by FROM results WHERE school_id=? AND student_id=? AND subject_id=? AND session_id=? AND term=?',[req.user.schoolId,studentId,subjectId,sessionId,term]);
 if(existing.length&&existing[0].status!=='draft')return res.status(409).json({error:'This result has already been submitted and cannot be overwritten'});
 if(existing.length&&existing[0].submitted_by&&Number(existing[0].submitted_by)!==Number(req.user.userId))return res.status(403).json({error:'This draft belongs to another teacher account'});
 if(existing.length){await db.execute('UPDATE results SET ca_score=?,exam_score=?,total_score=?,status=?,submitted_by=? WHERE id=? AND school_id=?',[ca,exam,total,status,req.user.userId,existing[0].id,req.user.schoolId]);await audit(req,submit?'result.submitted':'result.draft.updated','result',existing[0].id,{studentId,subjectId,sessionId,term});return res.json({id:existing[0].id,status,message:submit?'Result submitted for review':'Draft saved'});}
 const [created]=await db.execute('INSERT INTO results (school_id,student_id,subject_id,session_id,term,ca_score,exam_score,total_score,status,submitted_by) VALUES (?,?,?,?,?,?,?,?,?,?)',[req.user.schoolId,studentId,subjectId,sessionId,term,ca,exam,total,status,req.user.userId]);
 await audit(req,submit?'result.submitted':'result.draft.created','result',created.insertId,{studentId,subjectId,sessionId,term});res.status(201).json({id:created.insertId,status,message:submit?'Result submitted for review':'Draft saved'});
}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'A result already exists for this student, subject, session and term'});next(e);}});
router.patch('/results/:id/approve',admin,async(req,res,next)=>{try{const resultId=id(req.params.id);if(!resultId)return res.status(400).json({error:'Invalid result id'});const [r]=await db.execute("UPDATE results SET status='approved',approved_by=? WHERE id=? AND school_id=? AND status='submitted'",[req.user.userId,resultId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Submitted result not found'});await audit(req,'result.approved','result',resultId);res.json({message:'Result approved'});}catch(e){next(e);}});
router.patch('/results/:id/publish',admin,async(req,res,next)=>{try{const resultId=id(req.params.id);if(!resultId)return res.status(400).json({error:'Invalid result id'});const [r]=await db.execute("UPDATE results SET status='published',published_at=NOW() WHERE id=? AND school_id=? AND status='approved'",[resultId,req.user.schoolId]);if(!r.affectedRows)return res.status(409).json({error:'Only approved results can be published'});await audit(req,'result.published','result',resultId);res.json({message:'Result published'});}catch(e){next(e);}});


router.get('/assignments',admin,async(req,res,next)=>{try{const [rows]=await db.execute("SELECT ta.id,ta.department_scope,u.full_name AS teacher_name,cl.id AS class_id,cl.name AS class_name,su.id AS subject_id,su.name AS subject_name FROM teacher_assignments ta JOIN users u ON u.id=ta.teacher_id AND u.school_id=ta.school_id JOIN classes cl ON cl.id=ta.class_id AND cl.school_id=ta.school_id JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id WHERE ta.school_id=? AND (cl.name NOT LIKE 'SS%' OR ta.department_scope<>'') ORDER BY cl.name,ta.department_scope,su.name,u.full_name",[req.user.schoolId]);res.json({assignments:rows});}catch(e){next(e);}});
router.delete('/assignments/:id',admin,async(req,res,next)=>{try{const assignmentId=id(req.params.id);if(!assignmentId)return res.status(400).json({error:'Invalid assignment'});const [r]=await db.execute('DELETE FROM teacher_assignments WHERE id=? AND school_id=?',[assignmentId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Assignment not found'});await audit(req,'teacher.assignment.removed','teacher_assignment',assignmentId);res.json({message:'Assignment removed'});}catch(e){next(e);}});
router.patch('/students/:id',admin,async(req,res,next)=>{let conn;try{const studentId=id(req.params.id),b=req.body||{},admission=clean(b.admissionNumber),first=clean(b.firstName),last=clean(b.lastName),other=clean(b.otherNames)||null,gender=clean(b.gender),department=clean(b.department),classId=b.classId==null||b.classId===''?null:id(b.classId),subjectIds=Array.isArray(b.subjectIds)?[...new Set(b.subjectIds.map(id).filter(Boolean))]:null;if(!studentId||!admission||!first||!last||admission.length>60||first.length>100||last.length>100)return res.status(400).json({error:'Valid admission number, first name and last name are required'});if(!['Male','Female'].includes(gender))return res.status(400).json({error:'Select a valid gender'});if(!classId||!await belongs('classes',classId,req.user.schoolId))return res.status(400).json({error:'Selected class does not belong to this school'});const [[cls]]=await db.execute('SELECT name FROM classes WHERE id=? AND school_id=?',[classId,req.user.schoolId]);const junior=/^JSS[1-3]$/i.test(cls.name.trim()),senior=/^SS[1-3]$/i.test(cls.name.trim());if(!junior&&!senior)return res.status(400).json({error:'Select a valid JSS or SS class'});if((junior&&department)||(senior&&!['Science','Arts','Commercial'].includes(department)))return res.status(400).json({error:'Select the correct department for this class'});if(subjectIds!==null){if(!subjectIds.length)return res.status(400).json({error:'Select at least one subject for this student'});const [valid]=await db.execute(`SELECT id FROM subjects WHERE school_id=? AND active=TRUE AND id IN (${subjectIds.map(()=>'?').join(',')})`,[req.user.schoolId,...subjectIds]);if(valid.length!==subjectIds.length)return res.status(400).json({error:'One or more selected subjects are unavailable'});}const [old]=await db.execute('SELECT id,class_id FROM students WHERE id=? AND school_id=?',[studentId,req.user.schoolId]);if(!old.length)return res.status(404).json({error:'Student not found'});if(String(old[0].class_id||'')!==String(classId)){const [results]=await db.execute('SELECT id FROM results WHERE student_id=? AND school_id=? LIMIT 1',[studentId,req.user.schoolId]);if(results.length)return res.status(409).json({error:'Class changes are locked because this student already has result records. Existing academic history must be preserved.'});}conn=await db.getConnection();await conn.beginTransaction();await conn.execute('UPDATE students SET admission_number=?,first_name=?,last_name=?,other_names=?,gender=?,department=?,class_id=? WHERE id=? AND school_id=?',[admission,first,last,other,gender,department||null,classId,studentId,req.user.schoolId]);if(subjectIds!==null){await conn.execute('DELETE FROM student_subjects WHERE student_id=? AND school_id=?',[studentId,req.user.schoolId]);for(const sid of subjectIds)await conn.execute('INSERT INTO student_subjects (school_id,student_id,subject_id) VALUES (?,?,?)',[req.user.schoolId,studentId,sid]);}await conn.commit();await audit(req,'student.updated','student',studentId,{admissionNumber:admission,classId,department,gender,subjectIds});res.json({message:'Student record updated'});}catch(e){if(conn)await conn.rollback();if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Admission number already exists in this school'});next(e);}finally{if(conn)conn.release();}});
router.delete('/students/:id',admin,async(req,res,next)=>{try{const studentId=id(req.params.id);if(!studentId)return res.status(400).json({error:'Invalid student'});const [results]=await db.execute('SELECT id FROM results WHERE student_id=? AND school_id=? LIMIT 1',[studentId,req.user.schoolId]);if(results.length)return res.status(409).json({error:'This student has result records and cannot be deleted. Mark the student inactive instead to preserve academic history.'});const [r]=await db.execute('DELETE FROM students WHERE id=? AND school_id=?',[studentId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Student not found'});await audit(req,'student.deleted','student',studentId);res.json({message:'Student deleted'});}catch(e){next(e);}});
router.patch('/teachers/:id',admin,async(req,res,next)=>{try{const teacherId=id(req.params.id),staffNumber=clean(req.body?.staffNumber),surname=clean(req.body?.surname),firstName=clean(req.body?.firstName),username=clean(req.body?.username);if(!teacherId||!staffNumber||staffNumber.length>40||!surname||surname.length>100||!firstName||firstName.length>100||!username||username.length>80||!/^[a-zA-Z0-9._-]+$/.test(username))return res.status(400).json({error:'Enter valid staff number, surname, first name and username'});const [r]=await db.execute("UPDATE users SET staff_number=?,surname=?,first_name=?,full_name=?,username=? WHERE id=? AND school_id=? AND role='teacher'",[staffNumber,surname,firstName,firstName+' '+surname,username,teacherId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Teacher not found'});await audit(req,'teacher.updated','user',teacherId,{staffNumber,username});res.json({message:'Teacher record updated'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Staff number or username already exists'});next(e);}});
router.patch('/teachers/:id/status',admin,async(req,res,next)=>{try{const teacherId=id(req.params.id),status=clean(req.body?.status).toLowerCase();if(!teacherId||!['active','disabled'].includes(status))return res.status(400).json({error:'Choose a valid teacher status'});const [r]=await db.execute("UPDATE users SET status=? WHERE id=? AND school_id=? AND role='teacher'",[status,teacherId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Teacher not found'});await audit(req,'teacher.status.updated','user',teacherId,{status});res.json({message:'Teacher status updated'});}catch(e){next(e);}});
router.patch('/subjects/:id/status',admin,async(req,res,next)=>{try{const subjectId=id(req.params.id),active=req.body?.active;if(!subjectId||typeof active!=='boolean')return res.status(400).json({error:'Choose whether the subject should be active'});const [r]=await db.execute('UPDATE subjects SET active=? WHERE id=? AND school_id=?',[active,subjectId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Subject not found'});await audit(req,'subject.status.updated','subject',subjectId,{active});res.json({message:'Subject status updated'});}catch(e){next(e);}});
router.get('/monitoring',admin,async(req,res,next)=>{try{const sessionId=id(req.query.sessionId),term=clean(req.query.term).toLowerCase();if(!sessionId||!['first','second','third'].includes(term))return res.status(400).json({error:'Select an academic session and term'});if(!await belongs('academic_sessions',sessionId,req.user.schoolId))return res.status(400).json({error:'Selected session does not belong to this school'});const [teacherProgress]=await db.execute("SELECT u.id AS teacher_id,u.full_name AS teacher_name,COUNT(DISTINCT CONCAT(ta.class_id,':',ta.subject_id)) AS assignment_count,COUNT(DISTINCT CONCAT(st.id,':',su.id)) AS expected_entries,COUNT(DISTINCT CASE WHEN r.status IN ('submitted','approved','published') THEN CONCAT(st.id,':',su.id) END) AS completed_entries,COUNT(DISTINCT CASE WHEN r.status='draft' THEN CONCAT(st.id,':',su.id) END) AS draft_entries FROM teacher_assignments ta JOIN users u ON u.id=ta.teacher_id AND u.school_id=ta.school_id JOIN students st ON st.school_id=ta.school_id AND st.class_id=ta.class_id AND st.status='active' JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id AND ta.department_scope=CASE WHEN cl.name LIKE 'JSS%' THEN '' ELSE st.department END JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id JOIN student_subjects ss ON ss.school_id=st.school_id AND ss.student_id=st.id AND ss.subject_id=su.id LEFT JOIN results r ON r.school_id=ta.school_id AND r.student_id=st.id AND r.subject_id=su.id AND r.session_id=? AND r.term=? WHERE ta.school_id=? GROUP BY u.id,u.full_name ORDER BY u.full_name",[sessionId,term,req.user.schoolId]);const [studentCoverage]=await db.execute("SELECT st.id AS student_id,st.admission_number,st.first_name,st.last_name,cl.name AS class_name,su.id AS subject_id,su.name AS subject_name,COALESCE(MAX(r.status),'not_started') AS status FROM students st JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id JOIN teacher_assignments ta ON ta.school_id=st.school_id AND ta.class_id=st.class_id AND ta.department_scope=CASE WHEN cl.name LIKE 'JSS%' THEN '' ELSE st.department END JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id JOIN student_subjects ss ON ss.school_id=st.school_id AND ss.student_id=st.id AND ss.subject_id=su.id LEFT JOIN results r ON r.school_id=st.school_id AND r.student_id=st.id AND r.subject_id=su.id AND r.session_id=? AND r.term=? WHERE st.school_id=? AND st.status='active' GROUP BY st.id,st.admission_number,st.first_name,st.last_name,cl.name,su.id,su.name ORDER BY cl.name,st.last_name,st.first_name,su.name",[sessionId,term,req.user.schoolId]);res.json({teacherProgress,studentCoverage});}catch(e){next(e);}});


router.get('/class-teacher-assignments',admin,async(req,res,next)=>{try{
 const [rows]=await db.execute("SELECT cta.id,cta.teacher_id,cta.class_id,cta.session_id,u.full_name AS teacher_name,cl.name AS class_name,ac.name AS session_name FROM class_teacher_assignments cta JOIN users u ON u.id=cta.teacher_id AND u.school_id=cta.school_id JOIN classes cl ON cl.id=cta.class_id AND cl.school_id=cta.school_id JOIN academic_sessions ac ON ac.id=cta.session_id AND ac.school_id=cta.school_id WHERE cta.school_id=? ORDER BY ac.name DESC,cl.name",[req.user.schoolId]);
 res.json({assignments:rows});
}catch(e){next(e);}});
router.post('/class-teacher-assignments',admin,async(req,res,next)=>{try{
 const teacherId=id(req.body?.teacherId),classId=id(req.body?.classId),sessionId=id(req.body?.sessionId);
 if(!teacherId||!classId||!sessionId)return res.status(400).json({error:'Select a teacher, class and academic session'});
 const [teachers]=await db.execute("SELECT id FROM users WHERE id=? AND school_id=? AND role='teacher' AND status='active'",[teacherId,req.user.schoolId]);
 if(!teachers.length||!await belongs('classes',classId,req.user.schoolId)||!await belongs('academic_sessions',sessionId,req.user.schoolId))return res.status(400).json({error:'The selected teacher, class or session is invalid'});
 const [r]=await db.execute('INSERT INTO class_teacher_assignments (school_id,teacher_id,class_id,session_id) VALUES (?,?,?,?)',[req.user.schoolId,teacherId,classId,sessionId]);
 await audit(req,'class_teacher.assigned','class_teacher_assignment',r.insertId,{teacherId,classId,sessionId});
 res.status(201).json({id:r.insertId,message:'Class teacher assigned successfully'});
}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'A class teacher is already assigned to this class for the selected session'});next(e);}});
router.delete('/class-teacher-assignments/:id',admin,async(req,res,next)=>{try{
 const assignmentId=id(req.params.id);if(!assignmentId)return res.status(400).json({error:'Invalid class teacher assignment'});
 const [r]=await db.execute('DELETE FROM class_teacher_assignments WHERE id=? AND school_id=?',[assignmentId,req.user.schoolId]);
 if(!r.affectedRows)return res.status(404).json({error:'Class teacher assignment not found'});
 await audit(req,'class_teacher.assignment_removed','class_teacher_assignment',assignmentId);
 res.json({message:'Class teacher assignment removed'});
}catch(e){next(e);}});
router.get('/my-class-teacher-assignments',requireRole('teacher'),async(req,res,next)=>{try{
 const [rows]=await db.execute('SELECT cta.id,cta.class_id,cta.session_id,cl.name AS class_name,ac.name AS session_name FROM class_teacher_assignments cta JOIN classes cl ON cl.id=cta.class_id AND cl.school_id=cta.school_id JOIN academic_sessions ac ON ac.id=cta.session_id AND ac.school_id=cta.school_id WHERE cta.school_id=? AND cta.teacher_id=? ORDER BY ac.name DESC,cl.name',[req.user.schoolId,req.user.userId]);
 res.json({assignments:rows});
}catch(e){next(e);}});
router.get('/class-teacher/students',requireRole('teacher'),async(req,res,next)=>{try{
 const assignmentId=id(req.query.assignmentId),term=clean(req.query.term).toLowerCase();
 if(!assignmentId||!['first','second','third'].includes(term))return res.status(400).json({error:'Select an assigned class and valid term'});
 const [assignments]=await db.execute('SELECT id,class_id,session_id FROM class_teacher_assignments WHERE id=? AND school_id=? AND teacher_id=?',[assignmentId,req.user.schoolId,req.user.userId]);
 if(!assignments.length)return res.status(403).json({error:'You are not assigned as class teacher for this class'});
 const a=assignments[0];
 const [students]=await db.execute("SELECT st.id,st.admission_number,st.first_name,st.last_name,st.other_names,cl.name AS class_name,c.comment_text FROM students st JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id LEFT JOIN class_teacher_comments c ON c.school_id=st.school_id AND c.student_id=st.id AND c.session_id=? AND c.term=? WHERE st.school_id=? AND st.class_id=? AND st.status='active' ORDER BY st.last_name,st.first_name,st.other_names",[a.session_id,term,req.user.schoolId,a.class_id]);
 res.json({students,assignment:a});
}catch(e){next(e);}});
router.put('/class-teacher/comments/:studentId',requireRole('teacher'),async(req,res,next)=>{try{
 const studentId=id(req.params.studentId),assignmentId=id(req.body?.assignmentId),term=clean(req.body?.term).toLowerCase(),comment=typeof req.body?.comment==='string'?req.body.comment.trim():'';
 if(!studentId||!assignmentId||!['first','second','third'].includes(term)||comment.length>2000)return res.status(400).json({error:'Enter a valid class, term and comment (maximum 2,000 characters)'});
 const [assignments]=await db.execute('SELECT id,class_id,session_id FROM class_teacher_assignments WHERE id=? AND school_id=? AND teacher_id=?',[assignmentId,req.user.schoolId,req.user.userId]);
 if(!assignments.length)return res.status(403).json({error:'You are not authorised to comment on this class'});
 const a=assignments[0], [students]=await db.execute("SELECT id FROM students WHERE id=? AND school_id=? AND class_id=? AND status='active'",[studentId,req.user.schoolId,a.class_id]);
 if(!students.length)return res.status(403).json({error:'Student does not belong to your assigned class'});
 if(!comment){await db.execute('DELETE FROM class_teacher_comments WHERE school_id=? AND student_id=? AND session_id=? AND term=?',[req.user.schoolId,studentId,a.session_id,term]);return res.json({message:'Class teacher comment cleared'});}
 await db.execute('INSERT INTO class_teacher_comments (school_id,student_id,session_id,term,teacher_id,comment_text) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE teacher_id=VALUES(teacher_id),comment_text=VALUES(comment_text),updated_at=NOW()',[req.user.schoolId,studentId,a.session_id,term,req.user.userId,comment]);
 await audit(req,'class_teacher.comment_saved','class_teacher_comment',studentId,{sessionId:a.session_id,term});
 res.json({message:'Class teacher comment saved'});
}catch(e){next(e);}});



const defaultGradeRules=[
 {min_score:75,max_score:100,grade_label:'A1',grade_remark:'Excellent'},
 {min_score:70,max_score:74.99,grade_label:'B2',grade_remark:'Very Good'},
 {min_score:65,max_score:69.99,grade_label:'B3',grade_remark:'Good'},
 {min_score:60,max_score:64.99,grade_label:'C4',grade_remark:'Credit'},
 {min_score:55,max_score:59.99,grade_label:'C5',grade_remark:'Credit'},
 {min_score:50,max_score:54.99,grade_label:'C6',grade_remark:'Credit'},
 {min_score:45,max_score:49.99,grade_label:'D7',grade_remark:'Pass'},
 {min_score:40,max_score:44.99,grade_label:'E8',grade_remark:'Pass'},
 {min_score:0,max_score:39.99,grade_label:'F9',grade_remark:'Fail'}
];
const defaultPrincipalRules=[
 {min_score:75,max_score:100,principal_comment:'Outstanding'},
 {min_score:65,max_score:74.99,principal_comment:'Commendable'},
 {min_score:50,max_score:64.99,principal_comment:'Average'},
 {min_score:40,max_score:49.99,principal_comment:'Weak'},
 {min_score:0,max_score:39.99,principal_comment:'Poor'}
];
async function ensureResultRules(schoolId){
 for(const [type,rows] of [['grade',defaultGradeRules],['principal_comment',defaultPrincipalRules]]){
  const [existing]=await db.execute('SELECT id FROM school_result_rules WHERE school_id=? AND rule_type=? LIMIT 1',[schoolId,type]);
  if(!existing.length)for(let i=0;i<rows.length;i++){const r=rows[i];await db.execute('INSERT INTO school_result_rules (school_id,rule_type,min_score,max_score,grade_label,grade_remark,principal_comment,sort_order,active) VALUES (?,?,?,?,?,?,?,?,1)',[schoolId,type,r.min_score,r.max_score,r.grade_label||null,r.grade_remark||null,r.principal_comment||null,i]);}
 }
}
function validateRuleBands(rows,type){
 if(!Array.isArray(rows)||!rows.length||rows.length>20)return 'Each rule set must contain between 1 and 20 bands';
 const normalized=rows.map(r=>({min:Number(r.min_score),max:Number(r.max_score),label:clean(r.grade_label),remark:clean(r.grade_remark),comment:clean(r.principal_comment)})).sort((a,b)=>a.min-b.min);
 let next=0;
 for(const r of normalized){
  if(!Number.isFinite(r.min)||!Number.isFinite(r.max)||r.min<0||r.max>100||r.min>r.max)return 'Score bands must be valid values between 0 and 100';
  if(Math.round(r.min*100)!==next)return 'Score bands must cover 0–100 without gaps or overlaps';
  if(type==='grade'&&(!r.label||r.label.length>20||r.remark.length>120||r.comment))return 'Each grade band needs a grade and optional remark only';
  if(type==='principal_comment'&&(!r.comment||r.comment.length>255||r.label||r.remark))return 'Each principal band needs a comment only';
  next=Math.round(r.max*100)+1;
 }
 if(next!==10001)return 'Score bands must cover the full range from 0 to 100';
 return null;
}
router.get('/result-rules',admin,async(req,res,next)=>{try{
 await ensureResultRules(req.user.schoolId);
 const [rows]=await db.execute('SELECT id,rule_type,min_score,max_score,grade_label,grade_remark,principal_comment,sort_order,active FROM school_result_rules WHERE school_id=? AND active=1 ORDER BY rule_type,min_score DESC',[req.user.schoolId]);
 res.json({gradeRules:rows.filter(x=>x.rule_type==='grade'),principalRules:rows.filter(x=>x.rule_type==='principal_comment')});
}catch(e){next(e);}});
router.put('/result-rules',admin,async(req,res,next)=>{
 const grade=req.body?.gradeRules,principal=req.body?.principalRules;
 const invalid=validateRuleBands(grade,'grade')||validateRuleBands(principal,'principal_comment');
 if(invalid)return res.status(400).json({error:invalid});
 const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  await conn.execute('DELETE FROM school_result_rules WHERE school_id=?',[req.user.schoolId]);
  for(const [type,rows] of [['grade',grade],['principal_comment',principal]])for(let i=0;i<rows.length;i++){
   const r=rows[i];
   await conn.execute('INSERT INTO school_result_rules (school_id,rule_type,min_score,max_score,grade_label,grade_remark,principal_comment,sort_order,active) VALUES (?,?,?,?,?,?,?,?,1)',[req.user.schoolId,type,Number(r.min_score),Number(r.max_score),type==='grade'?clean(r.grade_label):null,type==='grade'?(clean(r.grade_remark)||null):null,type==='principal_comment'?clean(r.principal_comment):null,i]);
  }
  await conn.commit();
  await audit(req,'result.rules.updated','school_result_rules',null,{gradeBands:grade.length,principalBands:principal.length});
  res.json({message:'Grading and principal comment rules saved'});
 }catch(e){await conn.rollback();next(e);}finally{conn.release();}
});

router.post('/student-cards',admin,async(req,res,next)=>{try{
 const studentId=id(req.body?.studentId),sessionId=id(req.body?.sessionId),term=clean(req.body?.term).toLowerCase();
 if(!studentId||!sessionId||!['first','second','third'].includes(term))return res.status(400).json({error:'Select a student, academic session and term'});
 const [students]=await db.execute("SELECT id,admission_number FROM students WHERE id=? AND school_id=? AND status='active'",[studentId,req.user.schoolId]);
 const [sessions]=await db.execute('SELECT id,name FROM academic_sessions WHERE id=? AND school_id=?',[sessionId,req.user.schoolId]);
 if(!students.length||!sessions.length)return res.status(400).json({error:'The selected student or academic session is invalid'});
 const crypto=require('crypto'),pin=String(crypto.randomInt(10000000,100000000)),hash=await bcrypt.hash(pin,12);
 const [saved]=await db.execute("INSERT INTO student_result_cards (school_id,student_id,session_id,term,pin_hash,status,created_by,expires_at) VALUES (?,?,?,?,?,'active',?,NULL) ON DUPLICATE KEY UPDATE pin_hash=VALUES(pin_hash),status='active',created_by=VALUES(created_by),expires_at=NULL,last_used_at=NULL,updated_at=NOW()",[req.user.schoolId,studentId,sessionId,term,hash,req.user.userId]);
 await audit(req,'student.result_card.issued','student_result_card',saved.insertId||null,{studentId,sessionId,term});
 res.status(201).json({message:'Result card issued. Copy the PIN now; it will not be shown again.',pin,admissionNumber:students[0].admission_number,sessionName:sessions[0].name,term});
}catch(e){next(e);}});
router.patch('/student-cards/:id/revoke',admin,async(req,res,next)=>{try{
 const cardId=id(req.params.id);if(!cardId)return res.status(400).json({error:'Invalid result card'});
 const [r]=await db.execute("UPDATE student_result_cards SET status='revoked' WHERE id=? AND school_id=?",[cardId,req.user.schoolId]);
 if(!r.affectedRows)return res.status(404).json({error:'Result card not found'});
 await audit(req,'student.result_card.revoked','student_result_card',cardId);res.json({message:'Result card revoked'});
}catch(e){next(e);}});

module.exports=router;
