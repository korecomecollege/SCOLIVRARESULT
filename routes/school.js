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
router.get('/me',async(req,res,next)=>{try{res.json({user:{id:req.user.userId,name:req.user.name,email:req.user.email,role:req.user.role,schoolId:req.user.schoolId}});}catch(e){next(e);}});
router.get('/sessions',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT id,name,is_active,created_at FROM academic_sessions WHERE school_id=? ORDER BY name DESC',[req.user.schoolId]);res.json({sessions:rows});}catch(e){next(e);}});
router.post('/sessions',admin,async(req,res,next)=>{try{const name=clean(req.body?.name);if(!/^\d{4}\/\d{4}$/.test(name))return res.status(400).json({error:'Session must use YYYY/YYYY format'});const [r]=await db.execute('INSERT INTO academic_sessions (school_id,name) VALUES (?,?)',[req.user.schoolId,name]);await audit(req,'session.created','academic_session',r.insertId,{name});res.status(201).json({id:r.insertId,name});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'That academic session already exists'});next(e);}});
router.patch('/sessions/:id/activate',admin,async(req,res,next)=>{try{const sid=id(req.params.id);if(!sid||!await belongs('academic_sessions',sid,req.user.schoolId))return res.status(404).json({error:'Session not found'});const c=await db.getConnection();try{await c.beginTransaction();await c.execute('UPDATE academic_sessions SET is_active=FALSE WHERE school_id=?',[req.user.schoolId]);await c.execute('UPDATE academic_sessions SET is_active=TRUE WHERE id=? AND school_id=?',[sid,req.user.schoolId]);await c.commit();await audit(req,'session.activated','academic_session',sid);res.json({message:'Academic session activated'});}catch(e){await c.rollback();throw e;}finally{c.release();}}catch(e){next(e);}});
router.get('/classes',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT id,name,created_at FROM classes WHERE school_id=? ORDER BY name',[req.user.schoolId]);res.json({classes:rows});}catch(e){next(e);}});
router.post('/classes',admin,async(req,res,next)=>{try{const name=clean(req.body?.name);if(!name||name.length>80)return res.status(400).json({error:'Class name is required (maximum 80 characters)'});const [r]=await db.execute('INSERT INTO classes (school_id,name) VALUES (?,?)',[req.user.schoolId,name]);res.status(201).json({id:r.insertId,name});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Class already exists'});next(e);}});
router.get('/subjects',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT id,name,code,active FROM subjects WHERE school_id=? ORDER BY name',[req.user.schoolId]);res.json({subjects:rows});}catch(e){next(e);}});
router.post('/subjects',admin,async(req,res,next)=>{try{const name=clean(req.body?.name),code=clean(req.body?.code)||null;if(!name||name.length>120||code?.length>30)return res.status(400).json({error:'Valid subject name and code are required'});const [r]=await db.execute('INSERT INTO subjects (school_id,name,code) VALUES (?,?,?)',[req.user.schoolId,name,code]);await audit(req,'subject.created','subject',r.insertId,{name,code});res.status(201).json({id:r.insertId,name,code});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Subject already exists'});next(e);}});
router.get('/students',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT st.id,st.admission_number,st.first_name,st.last_name,st.other_names,st.class_id,cl.name AS class_name,st.status FROM students st LEFT JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id WHERE st.school_id=? ORDER BY st.last_name,st.first_name LIMIT 1000',[req.user.schoolId]);res.json({students:rows});}catch(e){next(e);}});
router.post('/students',admin,async(req,res,next)=>{try{const b=req.body||{},admission=clean(b.admissionNumber),first=clean(b.firstName),last=clean(b.lastName),other=clean(b.otherNames)||null,classId=b.classId==null||b.classId===''?null:id(b.classId);if(!admission||!first||!last||admission.length>60||first.length>100||last.length>100)return res.status(400).json({error:'Admission number, first name and last name are required'});if(b.classId!=null&&(!classId||!await belongs('classes',classId,req.user.schoolId)))return res.status(400).json({error:'Selected class does not belong to this school'});const [r]=await db.execute('INSERT INTO students (school_id,admission_number,first_name,last_name,other_names,class_id) VALUES (?,?,?,?,?,?)',[req.user.schoolId,admission,first,last,other,classId]);await audit(req,'student.created','student',r.insertId,{admissionNumber:admission,classId});res.status(201).json({id:r.insertId,admissionNumber:admission});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Admission number already exists in this school'});next(e);}});
router.get('/teachers',admin,async(req,res,next)=>{try{const [rows]=await db.execute("SELECT id,full_name,email,status,created_at FROM users WHERE school_id=? AND role='teacher' ORDER BY full_name",[req.user.schoolId]);res.json({teachers:rows});}catch(e){next(e);}});
router.post('/teachers',admin,async(req,res,next)=>{try{const name=clean(req.body?.name),email=clean(req.body?.email).toLowerCase(),password=req.body?.temporaryPassword;if(!name||name.length>160||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length<10)return res.status(400).json({error:'Provide teacher name, valid email and temporary password of at least 10 characters'});const hash=await bcrypt.hash(password,12);const [r]=await db.execute("INSERT INTO users (school_id,full_name,email,password_hash,role,status) VALUES (?,?,?,?, 'teacher','active')",[req.user.schoolId,name,email,hash]);await audit(req,'teacher.created','user',r.insertId,{email});res.status(201).json({id:r.insertId,name,email,message:'Teacher account created. Share the temporary password securely.'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Email address is already in use'});next(e);}});

router.patch('/teachers/:id',admin,async(req,res,next)=>{try{
 const teacherId=id(req.params.id),name=clean(req.body?.name),status=clean(req.body?.status);
 if(!teacherId||!name||name.length>160||!['active','disabled'].includes(status))return res.status(400).json({error:'Provide a valid teacher name and account status'});
 const [r]=await db.execute("UPDATE users SET full_name=?,status=?,token_version=token_version+1 WHERE id=? AND school_id=? AND role='teacher'",[name,status,teacherId,req.user.schoolId]);
 if(!r.affectedRows)return res.status(404).json({error:'Teacher account not found'});
 await audit(req,'teacher.updated','user',teacherId,{name,status});
 res.json({message:status==='disabled'?'Teacher account disabled; existing sessions revoked':'Teacher account updated; existing sessions revoked'});
}catch(e){next(e);}});
router.post('/teachers/:id/reset-password',admin,async(req,res,next)=>{try{
 const teacherId=id(req.params.id);if(!teacherId)return res.status(400).json({error:'Invalid teacher id'});
 const [rows]=await db.execute("SELECT id FROM users WHERE id=? AND school_id=? AND role='teacher'",[teacherId,req.user.schoolId]);
 if(!rows.length)return res.status(404).json({error:'Teacher account not found'});
 const temporaryPassword=require('crypto').randomBytes(12).toString('base64url');
 const hash=await bcrypt.hash(temporaryPassword,12);
 await db.execute('UPDATE users SET password_hash=?,token_version=token_version+1,status=\'active\' WHERE id=? AND school_id=?',[hash,teacherId,req.user.schoolId]);
 await audit(req,'teacher.password.reset','user',teacherId);
 res.json({message:'Password reset. Share this temporary password securely; it will not be shown again.',temporaryPassword});
}catch(e){next(e);}});
router.patch('/students/:id',admin,async(req,res,next)=>{try{
 const studentId=id(req.params.id),b=req.body||{},admission=clean(b.admissionNumber),first=clean(b.firstName),last=clean(b.lastName),other=clean(b.otherNames)||null,classId=b.classId==null||b.classId===''?null:id(b.classId),status=clean(b.status);
 if(!studentId||!admission||admission.length>60||!first||first.length>100||!last||last.length>100||!['active','inactive','graduated'].includes(status))return res.status(400).json({error:'Provide valid student details and status'});
 if(b.classId!=null&&b.classId!==''&&(!classId||!await belongs('classes',classId,req.user.schoolId)))return res.status(400).json({error:'Selected class does not belong to this school'});
 const [existing]=await db.execute('SELECT id,class_id FROM students WHERE id=? AND school_id=?',[studentId,req.user.schoolId]);
 if(!existing.length)return res.status(404).json({error:'Student not found'});
 if(String(existing[0].class_id||'')!==String(classId||'')){
  const [history]=await db.execute('SELECT id FROM results WHERE student_id=? AND school_id=? LIMIT 1',[studentId,req.user.schoolId]);
  if(history.length)return res.status(409).json({error:'Class transfer is locked because this student has result history. Preserve the existing class and create a new enrollment workflow.'});
 }
 await db.execute('UPDATE students SET admission_number=?,first_name=?,last_name=?,other_names=?,class_id=?,status=? WHERE id=? AND school_id=?',[admission,first,last,other,classId,status,studentId,req.user.schoolId]);
 await audit(req,'student.updated','student',studentId,{admissionNumber:admission,classId,status});
 res.json({message:'Student record updated'});
}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Admission number already exists in this school'});next(e);}});
router.post('/students/import',admin,async(req,res,next)=>{const rows=req.body?.students;if(!Array.isArray(rows)||rows.length<1||rows.length>500)return res.status(400).json({error:'Upload between 1 and 500 student rows'});const conn=await db.getConnection();let created=0;const skipped=[];try{
 await conn.beginTransaction();const seen=new Set();
 for(let i=0;i<rows.length;i++){const b=rows[i]||{},admission=clean(b.admissionNumber),first=clean(b.firstName),last=clean(b.lastName),other=clean(b.otherNames)||null;let classId=b.classId==null||b.classId===''?null:id(b.classId);const className=clean(b.className),rowNumber=i+2;
  if(!admission||admission.length>60||!first||first.length>100||!last||last.length>100){skipped.push({row:rowNumber,reason:'Admission number, first name and last name are required'});continue;}
  if(b.classId!=null&&b.classId!==''&&(!classId)){skipped.push({row:rowNumber,reason:'Invalid class id'});continue;}
  if(className&&!classId){const [namedClass]=await conn.execute('SELECT id FROM classes WHERE school_id=? AND LOWER(name)=LOWER(?) LIMIT 1',[req.user.schoolId,className]);if(!namedClass.length){skipped.push({row:rowNumber,reason:'Class name does not belong to this school'});continue;}classId=namedClass[0].id;}\n  if(classId){const [cl]=await conn.execute('SELECT id FROM classes WHERE id=? AND school_id=?',[classId,req.user.schoolId]);if(!cl.length){skipped.push({row:rowNumber,reason:'Class does not belong to this school'});continue;}}
  const key=admission.toLowerCase();if(seen.has(key)){skipped.push({row:rowNumber,reason:'Duplicate admission number in this file'});continue;}seen.add(key);
  const [dupe]=await conn.execute('SELECT id FROM students WHERE school_id=? AND admission_number=? LIMIT 1',[req.user.schoolId,admission]);if(dupe.length){skipped.push({row:rowNumber,reason:'Admission number already exists'});continue;}
  await conn.execute('INSERT INTO students (school_id,admission_number,first_name,last_name,other_names,class_id) VALUES (?,?,?,?,?,?)',[req.user.schoolId,admission,first,last,other,classId]);created++;
 }
 await conn.commit();await audit(req,'students.bulk_imported','student',null,{created,skipped:skipped.length});res.status(201).json({message:'Student import completed',created,skipped});
 }catch(e){await conn.rollback();next(e);}finally{conn.release();}});
router.get('/my-assignments',requireRole('teacher'),async(req,res,next)=>{try{const [rows]=await db.execute('SELECT ta.id,cl.id AS class_id,cl.name AS class_name,su.id AS subject_id,su.name AS subject_name FROM teacher_assignments ta JOIN classes cl ON cl.id=ta.class_id AND cl.school_id=ta.school_id JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id WHERE ta.school_id=? AND ta.teacher_id=? ORDER BY cl.name,su.name',[req.user.schoolId,req.user.userId]);res.json({assignments:rows});}catch(e){next(e);}});
router.post('/assignments',admin,async(req,res,next)=>{try{const teacherId=id(req.body?.teacherId),classId=id(req.body?.classId),subjectId=id(req.body?.subjectId);if(!teacherId||!classId||!subjectId)return res.status(400).json({error:'Teacher, class and subject are required'});const [t]=await db.execute("SELECT id FROM users WHERE id=? AND school_id=? AND role='teacher' AND status='active'",[teacherId,req.user.schoolId]);if(!t.length||!await belongs('classes',classId,req.user.schoolId)||!await belongs('subjects',subjectId,req.user.schoolId))return res.status(400).json({error:'Teacher, class and subject must all belong to this school'});const [r]=await db.execute('INSERT INTO teacher_assignments (school_id,teacher_id,class_id,subject_id) VALUES (?,?,?,?)',[req.user.schoolId,teacherId,classId,subjectId]);await audit(req,'teacher.assignment.created','teacher_assignment',r.insertId,{teacherId,classId,subjectId});res.status(201).json({id:r.insertId,message:'Teacher assignment created'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'This assignment already exists'});next(e);}});

const score=v=>v===null||v===undefined||v===''?null:(Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100?Number(v):NaN);
async function assigned(req,studentId,subjectId){
 const [rows]=await db.execute('SELECT st.id FROM students st JOIN teacher_assignments ta ON ta.school_id=st.school_id AND ta.class_id=st.class_id WHERE st.id=? AND st.school_id=? AND st.status=\'active\' AND ta.teacher_id=? AND ta.subject_id=?',[studentId,req.user.schoolId,req.user.userId,subjectId]);
 return rows.length>0;
}
router.get('/results',async(req,res,next)=>{try{
 const sessionId=req.query.sessionId?id(req.query.sessionId):null,term=clean(req.query.term).toLowerCase();
 if(term&&!['first','second','third'].includes(term))return res.status(400).json({error:'Invalid term'});
 const args=[req.user.schoolId];let where='r.school_id=?';
 if(sessionId){where+=' AND r.session_id=?';args.push(sessionId);}
 if(term){where+=' AND r.term=?';args.push(term);}
 if(req.user.role==='teacher'){where+=' AND r.submitted_by=?';args.push(req.user.userId);}
 const [rows]=await db.execute(`SELECT r.id,r.student_id,st.admission_number,st.first_name,st.last_name,r.subject_id,su.name AS subject_name,r.session_id,ac.name AS session_name,r.term,r.ca_score,r.exam_score,r.total_score,r.status FROM results r JOIN students st ON st.id=r.student_id AND st.school_id=r.school_id JOIN subjects su ON su.id=r.subject_id AND su.school_id=r.school_id JOIN academic_sessions ac ON ac.id=r.session_id AND ac.school_id=r.school_id WHERE ${where} ORDER BY st.last_name,st.first_name,su.name LIMIT 2000`,args);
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
 const [existing]=await db.execute('SELECT id,status FROM results WHERE school_id=? AND student_id=? AND subject_id=? AND session_id=? AND term=?',[req.user.schoolId,studentId,subjectId,sessionId,term]);
 if(existing.length&&existing[0].status!=='draft')return res.status(409).json({error:'This result has already been submitted and cannot be overwritten'});
 if(existing.length){await db.execute('UPDATE results SET ca_score=?,exam_score=?,total_score=?,status=?,submitted_by=? WHERE id=? AND school_id=?',[ca,exam,total,status,req.user.userId,existing[0].id,req.user.schoolId]);await audit(req,submit?'result.submitted':'result.draft.updated','result',existing[0].id,{studentId,subjectId,sessionId,term});return res.json({id:existing[0].id,status,message:submit?'Result submitted for review':'Draft saved'});}
 const [created]=await db.execute('INSERT INTO results (school_id,student_id,subject_id,session_id,term,ca_score,exam_score,total_score,status,submitted_by) VALUES (?,?,?,?,?,?,?,?,?,?)',[req.user.schoolId,studentId,subjectId,sessionId,term,ca,exam,total,status,req.user.userId]);
 await audit(req,submit?'result.submitted':'result.draft.created','result',created.insertId,{studentId,subjectId,sessionId,term});res.status(201).json({id:created.insertId,status,message:submit?'Result submitted for review':'Draft saved'});
}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'A result already exists for this student, subject, session and term'});next(e);}});
router.patch('/results/:id/approve',admin,async(req,res,next)=>{try{const resultId=id(req.params.id);if(!resultId)return res.status(400).json({error:'Invalid result id'});const [r]=await db.execute("UPDATE results SET status='approved',approved_by=? WHERE id=? AND school_id=? AND status='submitted'",[req.user.userId,resultId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Submitted result not found'});await audit(req,'result.approved','result',resultId);res.json({message:'Result approved'});}catch(e){next(e);}});
router.patch('/results/:id/publish',admin,async(req,res,next)=>{try{const resultId=id(req.params.id);if(!resultId)return res.status(400).json({error:'Invalid result id'});const [r]=await db.execute("UPDATE results SET status='published',published_at=NOW() WHERE id=? AND school_id=? AND status='approved'",[resultId,req.user.schoolId]);if(!r.affectedRows)return res.status(409).json({error:'Only approved results can be published'});await audit(req,'result.published','result',resultId);res.json({message:'Result published'});}catch(e){next(e);}});

module.exports=router;
