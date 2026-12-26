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
router.get('/assessment',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT ca_max,exam_max FROM assessment_settings WHERE school_id=?',[req.user.schoolId]);res.json({assessment:rows[0]||{ca_max:40,exam_max:60}});}catch(e){next(e);}});
router.get('/class-teacher/students',requireRole('teacher'),async(req,res,next)=>{
 try{
  const classId=id(req.query.classId),sessionId=id(req.query.sessionId),term=clean(req.query.term).toLowerCase();
  if(!classId||!sessionId||!['first','second','third'].includes(term))return res.status(400).json({error:'Select a valid class, academic session and term'});
  const [sessions]=await db.execute('SELECT id FROM academic_sessions WHERE id=? AND school_id=?',[sessionId,req.user.schoolId]);
  if(!sessions.length)return res.status(404).json({error:'Academic session not found'});
  const [assignment]=await db.execute('SELECT id FROM class_teachers WHERE school_id=? AND class_id=? AND teacher_id=?',[req.user.schoolId,classId,req.user.userId]);
  if(!assignment.length)return res.status(403).json({error:'You are not assigned as class teacher for this class'});
  const [students]=await db.execute(
   'SELECT st.id,st.admission_number,st.first_name,st.last_name,st.other_names,rc.class_teacher_comment FROM students st LEFT JOIN student_enrollments en ON en.school_id=st.school_id AND en.student_id=st.id AND en.session_id=? LEFT JOIN result_comments rc ON rc.school_id=st.school_id AND rc.student_id=st.id AND rc.session_id=? AND rc.term=? WHERE st.school_id=? AND st.status=\\'active\\' AND COALESCE(en.class_id,st.class_id)=? ORDER BY st.last_name,st.first_name',
   [sessionId,sessionId,term,req.user.schoolId,classId]
  );
  res.json({students});
 }catch(e){next(e);}
});
router.put('/class-teacher/comments/:studentId',requireRole('teacher'),async(req,res,next)=>{
 try{
  const studentId=id(req.params.studentId),classId=id(req.body?.classId),sessionId=id(req.body?.sessionId),term=clean(req.body?.term).toLowerCase(),comment=clean(req.body?.comment);
  if(!studentId||!classId||!sessionId||!['first','second','third'].includes(term)||comment.length>500)return res.status(400).json({error:'Provide a student, assigned class, session, valid term and comment up to 500 characters'});
  const [students]=await db.execute('SELECT COALESCE(en.class_id,st.class_id) AS class_id FROM students st LEFT JOIN student_enrollments en ON en.school_id=st.school_id AND en.student_id=st.id AND en.session_id=? WHERE st.id=? AND st.school_id=? AND st.status=\\'active\\' LIMIT 1',[sessionId,studentId,req.user.schoolId]);
  if(!students.length||String(students[0].class_id)!==String(classId))return res.status(404).json({error:'Student is not in this class for the selected session'});
  const [assignment]=await db.execute('SELECT id FROM class_teachers WHERE school_id=? AND class_id=? AND teacher_id=?',[req.user.schoolId,classId,req.user.userId]);
  if(!assignment.length)return res.status(403).json({error:'You are not assigned as class teacher for this class'});
  const [sessions]=await db.execute('SELECT id FROM academic_sessions WHERE id=? AND school_id=?',[sessionId,req.user.schoolId]);
  if(!sessions.length)return res.status(404).json({error:'Academic session not found'});
  await db.execute('INSERT INTO result_comments (school_id,student_id,session_id,term,class_teacher_comment,updated_by) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE class_teacher_comment=VALUES(class_teacher_comment),updated_by=VALUES(updated_by)',[req.user.schoolId,studentId,sessionId,term,comment,req.user.userId]);
  await audit(req,'result.class_teacher_comment.updated','result_comment',studentId,{sessionId,term});
  res.json({message:'Class teacher comment saved'});
 }catch(e){next(e);}
});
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
 await db.execute('UPDATE users SET password_hash=?,token_version=token_version+1 WHERE id=? AND school_id=?',[hash,teacherId,req.user.schoolId]);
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
  if(className&&!classId){const [namedClass]=await conn.execute('SELECT id FROM classes WHERE school_id=? AND LOWER(name)=LOWER(?) LIMIT 1',[req.user.schoolId,className]);if(!namedClass.length){skipped.push({row:rowNumber,reason:'Class name does not belong to this school'});continue;}classId=namedClass[0].id;}
  if(classId){const [cl]=await conn.execute('SELECT id FROM classes WHERE id=? AND school_id=?',[classId,req.user.schoolId]);if(!cl.length){skipped.push({row:rowNumber,reason:'Class does not belong to this school'});continue;}}
  const key=admission.toLowerCase();if(seen.has(key)){skipped.push({row:rowNumber,reason:'Duplicate admission number in this file'});continue;}seen.add(key);
  const [dupe]=await conn.execute('SELECT id FROM students WHERE school_id=? AND admission_number=? LIMIT 1',[req.user.schoolId,admission]);if(dupe.length){skipped.push({row:rowNumber,reason:'Admission number already exists'});continue;}
  await conn.execute('INSERT INTO students (school_id,admission_number,first_name,last_name,other_names,class_id) VALUES (?,?,?,?,?,?)',[req.user.schoolId,admission,first,last,other,classId]);created++;
 }
 await conn.commit();await audit(req,'students.bulk_imported','student',null,{created,skipped:skipped.length});res.status(201).json({message:'Student import completed',created,skipped});
 }catch(e){await conn.rollback();next(e);}finally{conn.release();}});


router.get('/progression/candidates',admin,async(req,res,next)=>{try{
 const sourceSessionId=id(req.query.sessionId),targetSessionId=id(req.query.targetSessionId);
 if(!sourceSessionId||!targetSessionId||sourceSessionId===targetSessionId)return res.status(400).json({error:'Select different source and destination academic sessions'});
 const [sessions]=await db.execute('SELECT id,name FROM academic_sessions WHERE school_id=? AND id IN (?,?)',[req.user.schoolId,sourceSessionId,targetSessionId]);
 if(sessions.length!==2)return res.status(404).json({error:'Both academic sessions must belong to this school'});const source=sessions.find(x=>Number(x.id)===sourceSessionId),target=sessions.find(x=>Number(x.id)===targetSessionId);if(Number(String(target.name).slice(0,4))<=Number(String(source.name).slice(0,4)))return res.status(400).json({error:'The destination session must be later than the source session'});
 const [students]=await db.execute("SELECT st.id,st.admission_number,st.first_name,st.last_name,st.other_names,COALESCE(en.class_id,st.class_id) AS class_id,cl.name AS class_name FROM students st LEFT JOIN student_enrollments en ON en.school_id=st.school_id AND en.student_id=st.id AND en.session_id=? LEFT JOIN classes cl ON cl.id=COALESCE(en.class_id,st.class_id) AND cl.school_id=st.school_id LEFT JOIN student_progression pg ON pg.school_id=st.school_id AND pg.student_id=st.id AND pg.to_session_id=? WHERE st.school_id=? AND st.status='active' AND st.class_id IS NOT NULL AND pg.id IS NULL ORDER BY cl.name,st.last_name,st.first_name LIMIT 500",[sourceSessionId,targetSessionId,req.user.schoolId]);
 res.json({session:sessions[0],students});
}catch(e){next(e);}});
router.get('/progression/history/:studentId',admin,async(req,res,next)=>{try{
 const studentId=id(req.params.studentId);
 if(!studentId)return res.status(400).json({error:'Valid student id is required'});
 const [students]=await db.execute('SELECT id,admission_number,first_name,last_name,other_names,status FROM students WHERE id=? AND school_id=?',[studentId,req.user.schoolId]);
 if(!students.length)return res.status(404).json({error:'Student not found'});
 const [history]=await db.execute('SELECT p.id,p.decision,p.note,p.created_at,fs.name AS from_session,ts.name AS to_session,fc.name AS from_class,tc.name AS to_class,u.full_name AS decided_by FROM student_progression p JOIN academic_sessions fs ON fs.id=p.from_session_id AND fs.school_id=p.school_id JOIN academic_sessions ts ON ts.id=p.to_session_id AND ts.school_id=p.school_id JOIN classes fc ON fc.id=p.from_class_id AND fc.school_id=p.school_id LEFT JOIN classes tc ON tc.id=p.to_class_id AND tc.school_id=p.school_id LEFT JOIN users u ON u.id=p.decided_by AND u.school_id=p.school_id WHERE p.school_id=? AND p.student_id=? ORDER BY ts.name',[req.user.schoolId,studentId]);
 const [enrollments]=await db.execute('SELECT en.id,en.enrollment_status,ss.name AS session_name,cl.name AS class_name FROM student_enrollments en JOIN academic_sessions ss ON ss.id=en.session_id AND ss.school_id=en.school_id JOIN classes cl ON cl.id=en.class_id AND cl.school_id=en.school_id WHERE en.school_id=? AND en.student_id=? ORDER BY ss.name',[req.user.schoolId,studentId]);
 res.json({student:students[0],history,enrollments});
}catch(e){next(e);}});
router.post('/progression/execute',admin,async(req,res,next)=>{const sourceSessionId=id(req.body?.sourceSessionId),targetSessionId=id(req.body?.targetSessionId),decisions=req.body?.decisions;if(!sourceSessionId||!targetSessionId||sourceSessionId===targetSessionId||!Array.isArray(decisions)||decisions.length<1||decisions.length>500)return res.status(400).json({error:'Select two different sessions and provide 1 to 500 student decisions'});const ids=decisions.map(x=>id(x?.studentId));if(ids.some(x=>!x)||new Set(ids).size!==ids.length)return res.status(400).json({error:'Each student must appear once with a valid id'});const conn=await db.getConnection();const counts={promoted:0,repeated:0,graduated:0};try{
 await conn.beginTransaction();
 const [sessionRows]=await conn.execute('SELECT id,name FROM academic_sessions WHERE school_id=? AND id IN (?,?) FOR UPDATE',[req.user.schoolId,sourceSessionId,targetSessionId]);
 if(sessionRows.length!==2)throw Object.assign(new Error('Both academic sessions must belong to this school'),{statusCode:400});
 const source=sessionRows.find(x=>Number(x.id)===sourceSessionId),target=sessionRows.find(x=>Number(x.id)===targetSessionId);
 const sourceYear=Number(String(source.name).slice(0,4)),targetYear=Number(String(target.name).slice(0,4));
 if(!Number.isInteger(sourceYear)||!Number.isInteger(targetYear)||targetYear<=sourceYear)throw Object.assign(new Error('The destination session must be later than the source session'),{statusCode:400});
 for(const decision of decisions){
  const studentId=id(decision.studentId),kind=clean(decision.decision),targetClassId=decision.targetClassId==null||decision.targetClassId===''?null:id(decision.targetClassId),note=clean(decision.note);
  if(!['promoted','repeated','graduated'].includes(kind)||note.length>500)throw Object.assign(new Error('Each decision must be promoted, repeated or graduated, with a note under 500 characters'),{statusCode:400});
  const [students]=await conn.execute("SELECT id,class_id,status FROM students WHERE id=? AND school_id=? FOR UPDATE",[studentId,req.user.schoolId]);
  if(!students.length||students[0].status!=='active'||!students[0].class_id)throw Object.assign(new Error('A selected student is missing, inactive, graduated or has no current class'),{statusCode:400});
  const [priorEnrollment]=await conn.execute('SELECT class_id FROM student_enrollments WHERE school_id=? AND student_id=? AND session_id=? FOR UPDATE',[req.user.schoolId,studentId,sourceSessionId]);
  const fromClassId=Number(priorEnrollment[0]?.class_id||students[0].class_id);
  if(fromClassId!==Number(students[0].class_id))throw Object.assign(new Error('The source-session class does not match the student current placement; resolve the enrollment history before proceeding'),{statusCode:409});
  let toClassId=fromClassId;
  if(kind==='promoted'){
   if(!targetClassId||targetClassId===fromClassId)throw Object.assign(new Error('Promotion requires a different destination class'),{statusCode:400});
   const [targetClasses]=await conn.execute('SELECT id FROM classes WHERE id=? AND school_id=?',[targetClassId,req.user.schoolId]);
   if(!targetClasses.length)throw Object.assign(new Error('Destination class does not belong to this school'),{statusCode:400});
   toClassId=targetClassId;
  }else if(kind==='repeated'){
   if(targetClassId&&targetClassId!==fromClassId)throw Object.assign(new Error('A repeat decision must retain the same class'),{statusCode:400});
  }else if(targetClassId)throw Object.assign(new Error('Graduated students do not receive a destination class'),{statusCode:400});
  await conn.execute("INSERT IGNORE INTO student_enrollments (school_id,student_id,session_id,class_id,enrollment_status) VALUES (?,?,?,?,'enrolled')",[req.user.schoolId,studentId,sourceSessionId,fromClassId]);
  await conn.execute('INSERT INTO student_enrollments (school_id,student_id,session_id,class_id,enrollment_status) VALUES (?,?,?,?,?)',[req.user.schoolId,studentId,targetSessionId,toClassId,kind]);
  await conn.execute('INSERT INTO student_progression (school_id,student_id,from_session_id,to_session_id,from_class_id,to_class_id,decision,note,decided_by) VALUES (?,?,?,?,?,?,?,?,?)',[req.user.schoolId,studentId,sourceSessionId,targetSessionId,fromClassId,kind==='graduated'?null:toClassId,kind,note||null,req.user.userId]);
  if(kind==='graduated')await conn.execute("UPDATE students SET status='graduated' WHERE id=? AND school_id=?",[studentId,req.user.schoolId]);
  else await conn.execute('UPDATE students SET class_id=?,status=\'active\' WHERE id=? AND school_id=?',[toClassId,studentId,req.user.schoolId]);
  counts[kind]++;
 }
 await conn.commit();
 await audit(req,'students.progression.executed','student_progression',null,{sourceSessionId,targetSessionId,counts});
 res.json({message:'Student progression completed. Historical enrollment and decision records were retained.',counts});
}catch(e){await conn.rollback();if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'At least one selected student already has an enrollment or progression decision for the destination session'});if(e.statusCode)return res.status(e.statusCode).json({error:e.message});next(e);}finally{conn.release();}});
router.get('/configuration',admin,async(req,res,next)=>{try{
 const [[assessmentRows],[grades],[subjectRules],[classTeachers],[reportRows]]=await Promise.all([
 db.execute('SELECT ca_max,exam_max FROM assessment_settings WHERE school_id=?',[req.user.schoolId]),
 db.execute('SELECT id,grade_label,min_score,remark FROM grade_bands WHERE school_id=? ORDER BY min_score DESC',[req.user.schoolId]),
 db.execute('SELECT css.id,css.class_id,css.subject_id,css.is_compulsory,cl.name AS class_name,su.name AS subject_name FROM class_subject_settings css JOIN classes cl ON cl.id=css.class_id AND cl.school_id=css.school_id JOIN subjects su ON su.id=css.subject_id AND su.school_id=css.school_id WHERE css.school_id=? ORDER BY cl.name,su.name',[req.user.schoolId]),
 db.execute('SELECT ct.id,ct.class_id,ct.teacher_id,cl.name AS class_name,u.full_name AS teacher_name FROM class_teachers ct JOIN classes cl ON cl.id=ct.class_id AND cl.school_id=ct.school_id JOIN users u ON u.id=ct.teacher_id AND u.school_id=ct.school_id WHERE ct.school_id=? ORDER BY cl.name',[req.user.schoolId]),
 db.execute('SELECT logo_url,motto,primary_color,secondary_color,principal_name,footer_text FROM report_settings WHERE school_id=?',[req.user.schoolId])
 ]);
 res.json({assessment:assessmentRows[0]||{ca_max:40,exam_max:60},grades,subjectRules,classTeachers,report:reportRows[0]||{logo_url:'',motto:'',primary_color:'#174A8B',secondary_color:'#D4AF37',principal_name:'',footer_text:''}});
}catch(e){next(e);}});
router.put('/configuration/assessment',admin,async(req,res,next)=>{try{
 const ca=Number(req.body?.caMax),exam=Number(req.body?.examMax);
 if(!Number.isFinite(ca)||!Number.isFinite(exam)||ca<0||exam<0||ca+exam!==100)return res.status(400).json({error:'CA and examination maximums must be valid numbers adding up to 100'});
 await db.execute('INSERT INTO assessment_settings (school_id,ca_max,exam_max) VALUES (?,?,?) ON DUPLICATE KEY UPDATE ca_max=VALUES(ca_max),exam_max=VALUES(exam_max)',[req.user.schoolId,ca,exam]);
 await audit(req,'assessment.settings.updated','assessment_settings',req.user.schoolId,{caMax:ca,examMax:exam});res.json({message:'Assessment structure saved'});
}catch(e){next(e);}});
router.put('/configuration/grades',admin,async(req,res,next)=>{const bands=req.body?.bands;if(!Array.isArray(bands)||bands.length<2||bands.length>12)return res.status(400).json({error:'Provide between 2 and 12 grade bands'});const normalized=[];for(const b of bands){const label=clean(b.label),remark=clean(b.remark),min=Number(b.minScore);if(!/^[A-F][+-]?$/.test(label)||!remark||remark.length>120||!Number.isFinite(min)||min<0||min>100)return res.status(400).json({error:'Each grade needs a valid label, remark and minimum score from 0 to 100'});if(normalized.some(x=>x.label===label))return res.status(400).json({error:'Grade labels must be unique'});normalized.push({label,remark,min});}normalized.sort((a,b)=>b.min-a.min);if(normalized[0].min>100||normalized[normalized.length-1].min!==0||normalized.some((x,i)=>i>0&&x.min>=normalized[i-1].min))return res.status(400).json({error:'Grade thresholds must descend strictly from 100 to 0, including a lowest band at 0'});const c=await db.getConnection();try{await c.beginTransaction();await c.execute('DELETE FROM grade_bands WHERE school_id=?',[req.user.schoolId]);for(const b of normalized)await c.execute('INSERT INTO grade_bands (school_id,grade_label,min_score,remark) VALUES (?,?,?,?)',[req.user.schoolId,b.label,b.min,b.remark]);await c.commit();await audit(req,'grading.bands.updated','grade_bands',null,{count:normalized.length});res.json({message:'Grading scale saved'});}catch(e){await c.rollback();throw e;}finally{c.release();} });
router.put('/configuration/subject-rule',admin,async(req,res,next)=>{try{const classId=id(req.body?.classId),subjectId=id(req.body?.subjectId),isCompulsory=req.body?.isCompulsory;if(!classId||!subjectId||typeof isCompulsory!=='boolean'||!await belongs('classes',classId,req.user.schoolId)||!await belongs('subjects',subjectId,req.user.schoolId))return res.status(400).json({error:'Choose a class, subject and compulsory/elective setting'});await db.execute('INSERT INTO class_subject_settings (school_id,class_id,subject_id,is_compulsory) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE is_compulsory=VALUES(is_compulsory)',[req.user.schoolId,classId,subjectId,isCompulsory]);await audit(req,'subject.rule.updated','class_subject_setting',null,{classId,subjectId,isCompulsory});res.json({message:'Class subject rule saved'});}catch(e){next(e);}});
router.put('/configuration/class-teacher',admin,async(req,res,next)=>{try{const classId=id(req.body?.classId),teacherId=id(req.body?.teacherId);if(!classId||!teacherId||!await belongs('classes',classId,req.user.schoolId))return res.status(400).json({error:'Choose a valid class and teacher'});const [teachers]=await db.execute("SELECT id FROM users WHERE id=? AND school_id=? AND role='teacher' AND status='active'",[teacherId,req.user.schoolId]);if(!teachers.length)return res.status(400).json({error:'Teacher must be active and belong to this school'});await db.execute('INSERT INTO class_teachers (school_id,class_id,teacher_id) VALUES (?,?,?) ON DUPLICATE KEY UPDATE teacher_id=VALUES(teacher_id)',[req.user.schoolId,classId,teacherId]);await audit(req,'class.teacher.assigned','class_teacher',classId,{teacherId});res.json({message:'Class teacher assigned'});}catch(e){next(e);}});
router.put('/configuration/report',admin,async(req,res,next)=>{try{const b=req.body||{},logo=clean(b.logoUrl),motto=clean(b.motto),principal=clean(b.principalName),footer=clean(b.footerText),primary=clean(b.primaryColor),secondary=clean(b.secondaryColor);const hex=/^#[0-9A-Fa-f]{6}$/;if((logo&&!/^https:\/\//i.test(logo))||motto.length>240||principal.length>160||footer.length>300||!hex.test(primary)||!hex.test(secondary))return res.status(400).json({error:'Provide a secure HTTPS logo URL, valid text and six-digit hexadecimal colours'});await db.execute('INSERT INTO report_settings (school_id,logo_url,motto,primary_color,secondary_color,principal_name,footer_text) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE logo_url=VALUES(logo_url),motto=VALUES(motto),primary_color=VALUES(primary_color),secondary_color=VALUES(secondary_color),principal_name=VALUES(principal_name),footer_text=VALUES(footer_text)',[req.user.schoolId,logo||null,motto||null,primary,secondary,principal||null,footer||null]);await audit(req,'report.settings.updated','report_settings',req.user.schoolId);res.json({message:'Report-sheet branding saved'});}catch(e){next(e);}});
router.put('/configuration/comments',async(req,res,next)=>{try{const studentId=id(req.body?.studentId),sessionId=id(req.body?.sessionId),term=clean(req.body?.term),teacherComment=clean(req.body?.classTeacherComment),principalComment=clean(req.body?.principalComment);if(!studentId||!sessionId||!['first','second','third'].includes(term)||teacherComment.length>500||principalComment.length>500)return res.status(400).json({error:'Provide a student, session, valid term and comments under 500 characters'});const [students]=await db.execute('SELECT st.id,COALESCE(en.class_id,st.class_id) AS class_id FROM students st LEFT JOIN student_enrollments en ON en.school_id=st.school_id AND en.student_id=st.id AND en.session_id=? WHERE st.id=? AND st.school_id=?',[sessionId,studentId,req.user.schoolId]);const [sessions]=await db.execute('SELECT id FROM academic_sessions WHERE id=? AND school_id=?',[sessionId,req.user.schoolId]);if(!students.length||!sessions.length)return res.status(400).json({error:'Student and session must belong to this school'});if(req.user.role==='teacher'){const [assignment]=await db.execute('SELECT id FROM class_teachers WHERE school_id=? AND class_id=? AND teacher_id=?',[req.user.schoolId,students[0].class_id,req.user.userId]);if(!assignment.length)return res.status(403).json({error:'Only the assigned class teacher can enter this comment'});if(principalComment)return res.status(403).json({error:'Principal comments are restricted to school administrators'});}const sql=req.user.role==='school_admin'?'INSERT INTO result_comments (school_id,student_id,session_id,term,class_teacher_comment,principal_comment,updated_by) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE class_teacher_comment=VALUES(class_teacher_comment),principal_comment=VALUES(principal_comment),updated_by=VALUES(updated_by)':'INSERT INTO result_comments (school_id,student_id,session_id,term,class_teacher_comment,updated_by) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE class_teacher_comment=VALUES(class_teacher_comment),updated_by=VALUES(updated_by)';const values=req.user.role==='school_admin'?[req.user.schoolId,studentId,sessionId,term,teacherComment||null,principalComment||null,req.user.userId]:[req.user.schoolId,studentId,sessionId,term,teacherComment||null,req.user.userId];await db.execute(sql,values);await audit(req,'result.comments.updated','result_comment',null,{studentId,sessionId,term});res.json({message:'Report comments saved'});}catch(e){next(e);}});

router.get('/reports/:studentId',async(req,res,next)=>{try{
 const studentId=id(req.params.studentId),sessionId=id(req.query.sessionId),term=clean(req.query.term).toLowerCase();
 if(!studentId||!sessionId||!['first','second','third'].includes(term))return res.status(400).json({error:'Student, session and term are required'});
 const [students]=await db.execute('SELECT st.id,st.admission_number,st.first_name,st.last_name,st.other_names,COALESCE(en.class_id,st.class_id) AS class_id,cl.name AS class_name FROM students st LEFT JOIN student_enrollments en ON en.school_id=st.school_id AND en.student_id=st.id AND en.session_id=? LEFT JOIN classes cl ON cl.id=COALESCE(en.class_id,st.class_id) AND cl.school_id=st.school_id WHERE st.id=? AND st.school_id=?',[sessionId,studentId,req.user.schoolId]);
 const [sessions]=await db.execute('SELECT id,name FROM academic_sessions WHERE id=? AND school_id=?',[sessionId,req.user.schoolId]);const [schoolRows]=await db.execute('SELECT name FROM schools WHERE id=?',[req.user.schoolId]);
 if(!students.length||!sessions.length)return res.status(404).json({error:'Student or academic session not found'});
 if(req.user.role==='teacher'){const [access]=await db.execute('SELECT id FROM class_teachers WHERE school_id=? AND class_id=? AND teacher_id=? UNION SELECT id FROM teacher_assignments WHERE school_id=? AND class_id=? AND teacher_id=? LIMIT 1',[req.user.schoolId,students[0].class_id,req.user.userId,req.user.schoolId,students[0].class_id,req.user.userId]);if(!access.length)return res.status(403).json({error:'You are not assigned to this student’s class'});}
 const [results]=await db.execute("SELECT su.name AS subject_name,r.ca_score,r.exam_score,r.total_score FROM results r JOIN subjects su ON su.id=r.subject_id AND su.school_id=r.school_id WHERE r.school_id=? AND r.student_id=? AND r.session_id=? AND r.term=? AND r.status='published' ORDER BY su.name",[req.user.schoolId,studentId,sessionId,term]);
 const [[commentRows],[gradeRows],[settingRows]]=await Promise.all([db.execute('SELECT class_teacher_comment,principal_comment FROM result_comments WHERE school_id=? AND student_id=? AND session_id=? AND term=?',[req.user.schoolId,studentId,sessionId,term]),db.execute('SELECT grade_label,min_score,remark FROM grade_bands WHERE school_id=? ORDER BY min_score DESC',[req.user.schoolId]),db.execute('SELECT logo_url,motto,primary_color,secondary_color,principal_name,footer_text FROM report_settings WHERE school_id=?',[req.user.schoolId])]);
 const total=results.reduce((n,x)=>n+Number(x.total_score||0),0),average=results.length?Number((total/results.length).toFixed(2)):null,grade=average===null?null:gradeRows.find(g=>average>=Number(g.min_score))||null;
 res.json({school:schoolRows[0]||{},student:students[0],session:sessions[0],term,results,average,grade,comments:commentRows[0]||{},report:settingRows[0]||{primary_color:'#174A8B',secondary_color:'#D4AF37'}});
}catch(e){next(e);}});
router.get('/my-class',requireRole('teacher'),async(req,res,next)=>{try{const [classes]=await db.execute('SELECT cl.id,cl.name FROM class_teachers ct JOIN classes cl ON cl.id=ct.class_id AND cl.school_id=ct.school_id WHERE ct.school_id=? AND ct.teacher_id=? ORDER BY cl.name',[req.user.schoolId,req.user.userId]);const [students]=await db.execute("SELECT st.id,st.admission_number,st.first_name,st.last_name,st.class_id,cl.name AS class_name FROM students st JOIN class_teachers ct ON ct.class_id=st.class_id AND ct.school_id=st.school_id AND ct.teacher_id=? JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id WHERE st.school_id=? AND st.status='active' ORDER BY cl.name,st.last_name,st.first_name",[req.user.userId,req.user.schoolId]);res.json({classes,students});}catch(e){next(e);}});
router.get('/my-assignments',requireRole('teacher'),async(req,res,next)=>{try{const [rows]=await db.execute('SELECT ta.id,cl.id AS class_id,cl.name AS class_name,su.id AS subject_id,su.name AS subject_name FROM teacher_assignments ta JOIN classes cl ON cl.id=ta.class_id AND cl.school_id=ta.school_id JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id WHERE ta.school_id=? AND ta.teacher_id=? ORDER BY cl.name,su.name',[req.user.schoolId,req.user.userId]);res.json({assignments:rows});}catch(e){next(e);}});
router.get('/assignments',admin,async(req,res,next)=>{try{const [rows]=await db.execute("SELECT ta.id,ta.teacher_id,ta.class_id,ta.subject_id,u.full_name AS teacher_name,cl.name AS class_name,su.name AS subject_name FROM teacher_assignments ta JOIN users u ON u.id=ta.teacher_id AND u.school_id=ta.school_id JOIN classes cl ON cl.id=ta.class_id AND cl.school_id=ta.school_id JOIN subjects su ON su.id=ta.subject_id AND su.school_id=ta.school_id WHERE ta.school_id=? ORDER BY cl.name,su.name,u.full_name",[req.user.schoolId]);res.json({assignments:rows});}catch(e){next(e);}});
router.post('/assignments',admin,async(req,res,next)=>{try{const teacherId=id(req.body?.teacherId),classId=id(req.body?.classId),subjectId=id(req.body?.subjectId);if(!teacherId||!classId||!subjectId)return res.status(400).json({error:'Teacher, class and subject are required'});const [t]=await db.execute("SELECT id FROM users WHERE id=? AND school_id=? AND role='teacher' AND status='active'",[teacherId,req.user.schoolId]);if(!t.length||!await belongs('classes',classId,req.user.schoolId)||!await belongs('subjects',subjectId,req.user.schoolId))return res.status(400).json({error:'Teacher, class and subject must all belong to this school'});const [r]=await db.execute('INSERT INTO teacher_assignments (school_id,teacher_id,class_id,subject_id) VALUES (?,?,?,?)',[req.user.schoolId,teacherId,classId,subjectId]);await audit(req,'teacher.assignment.created','teacher_assignment',r.insertId,{teacherId,classId,subjectId});res.status(201).json({id:r.insertId,message:'Teacher assignment created'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'This assignment already exists'});next(e);}});
router.patch('/assignments/:id',admin,async(req,res,next)=>{try{const assignmentId=id(req.params.id),teacherId=id(req.body?.teacherId);if(!assignmentId||!teacherId)return res.status(400).json({error:'A valid assignment and teacher are required'});const [teacher]=await db.execute("SELECT id FROM users WHERE id=? AND school_id=? AND role='teacher' AND status='active'",[teacherId,req.user.schoolId]);if(!teacher.length)return res.status(400).json({error:'Selected teacher is not active in this school'});const [r]=await db.execute('UPDATE teacher_assignments SET teacher_id=? WHERE id=? AND school_id=?',[teacherId,assignmentId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Assignment not found'});await audit(req,'teacher.assignment.reassigned','teacher_assignment',assignmentId,{teacherId});res.json({message:'Teacher assignment updated'});}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'That teacher already has this class and subject'});next(e);}});
router.delete('/assignments/:id',admin,async(req,res,next)=>{try{const assignmentId=id(req.params.id);if(!assignmentId)return res.status(400).json({error:'Invalid assignment id'});const [r]=await db.execute('DELETE FROM teacher_assignments WHERE id=? AND school_id=?',[assignmentId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Assignment not found'});await audit(req,'teacher.assignment.removed','teacher_assignment',assignmentId);res.json({message:'Assignment removed. Existing result history is retained.'});}catch(e){next(e);}});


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
 const b=req.body||{},studentId=id(b.studentId),subjectId=id(b.subjectId),sessionId=id(b.sessionId),term=clean(b.term).toLowerCase(),ca=score(b.caScore),exam=score(b.examScore),submit=b.submit===true;const [settingRows]=await db.execute('SELECT ca_max,exam_max FROM assessment_settings WHERE school_id=?',[req.user.schoolId]);const caMax=Number(settingRows[0]?.ca_max??40),examMax=Number(settingRows[0]?.exam_max??60);
 if(!studentId||!subjectId||!sessionId||!['first','second','third'].includes(term)||Number.isNaN(ca)||Number.isNaN(exam)||(ca!==null&&ca>caMax)||(exam!==null&&exam>examMax))return res.status(400).json({error:'Provide valid student, subject, session, term and scores within the configured assessment limits'});
 if(submit&&(ca===null||exam===null))return res.status(400).json({error:'Both CA and exam scores are required before submission'});
 if(ca!==null&&exam!==null&&ca>caMax||exam>examMax||ca+exam>100)return res.status(400).json({error:'Combined CA and exam score cannot exceed 100'});
 if(!await assigned(req,studentId,subjectId))return res.status(403).json({error:'You are not assigned to this student’s class and subject'});
 const [sessions]=await db.execute('SELECT id FROM academic_sessions WHERE id=? AND school_id=?',[sessionId,req.user.schoolId]);
 if(!sessions.length)return res.status(400).json({error:'Academic session does not belong to this school'});
 const total=ca!==null&&exam!==null?ca+exam:null,status=submit?'submitted':'draft';
 const [existing]=await db.execute('SELECT id,status FROM results WHERE school_id=? AND student_id=? AND subject_id=? AND session_id=? AND term=?',[req.user.schoolId,studentId,subjectId,sessionId,term]);
 if(existing.length&&existing[0].status!=='draft')return res.status(409).json({error:'This result has already been submitted and cannot be overwritten'});
 if(existing.length){if(existing[0].status!=='draft')return res.status(409).json({error:'This result has already been submitted and cannot be overwritten'});const [updated]=await db.execute("UPDATE results SET ca_score=?,exam_score=?,total_score=?,status=?,submitted_by=? WHERE id=? AND school_id=? AND status='draft'",[ca,exam,total,status,req.user.userId,existing[0].id,req.user.schoolId]);if(!updated.affectedRows)return res.status(409).json({error:'This result was submitted or changed by another request. Refresh the result register before editing.'});await audit(req,submit?'result.submitted':'result.draft.updated','result',existing[0].id,{studentId,subjectId,sessionId,term});return res.json({id:existing[0].id,status,message:submit?'Result submitted for review':'Draft saved'});}
 const [created]=await db.execute('INSERT INTO results (school_id,student_id,subject_id,session_id,term,ca_score,exam_score,total_score,status,submitted_by) VALUES (?,?,?,?,?,?,?,?,?,?)',[req.user.schoolId,studentId,subjectId,sessionId,term,ca,exam,total,status,req.user.userId]);
 await audit(req,submit?'result.submitted':'result.draft.created','result',created.insertId,{studentId,subjectId,sessionId,term});res.status(201).json({id:created.insertId,status,message:submit?'Result submitted for review':'Draft saved'});
}catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'A result already exists for this student, subject, session and term'});next(e);}});
router.patch('/results/:id/approve',admin,async(req,res,next)=>{try{const resultId=id(req.params.id);if(!resultId)return res.status(400).json({error:'Invalid result id'});const [r]=await db.execute("UPDATE results SET status='approved',approved_by=? WHERE id=? AND school_id=? AND status='submitted'",[req.user.userId,resultId,req.user.schoolId]);if(!r.affectedRows)return res.status(404).json({error:'Submitted result not found'});await audit(req,'result.approved','result',resultId);res.json({message:'Result approved'});}catch(e){next(e);}});
router.patch('/results/:id/publish',admin,async(req,res,next)=>{try{const resultId=id(req.params.id);if(!resultId)return res.status(400).json({error:'Invalid result id'});const [r]=await db.execute("UPDATE results SET status='published',published_at=NOW() WHERE id=? AND school_id=? AND status='approved'",[resultId,req.user.schoolId]);if(!r.affectedRows)return res.status(409).json({error:'Only approved results can be published'});await audit(req,'result.published','result',resultId);res.json({message:'Result published'});}catch(e){next(e);}});


router.get('/result-pins',admin,async(req,res,next)=>{try{
 const [rows]=await db.execute("SELECT p.id,p.student_id,st.admission_number,st.first_name,st.last_name,ss.name AS session_name,p.term,p.max_uses,p.used_count,p.expires_at,p.revoked_at,p.last_used_at,p.created_at FROM result_access_pins p JOIN students st ON st.id=p.student_id AND st.school_id=p.school_id JOIN academic_sessions ss ON ss.id=p.session_id AND ss.school_id=p.school_id WHERE p.school_id=? ORDER BY p.created_at DESC LIMIT 300",[req.user.schoolId]);
 res.json({pins:rows});
}catch(e){next(e);}});
router.post('/result-pins',admin,async(req,res,next)=>{
 const b=req.body||{},studentId=id(b.studentId),sessionId=id(b.sessionId),term=clean(b.term).toLowerCase(),expiry=clean(b.expiresOn),maxUses=Number(b.maxUses||3);
 if(!studentId||!sessionId||!['first','second','third'].includes(term)||!/^\d{4}-\d{2}-\d{2}$/.test(expiry)||!Number.isInteger(maxUses)||maxUses<1||maxUses>3)return res.status(400).json({error:'Provide a student, session, term, valid expiry date and usage limit from 1 to 3.'});
 const expiresAt=new Date(expiry+'T23:59:59');
 if(Number.isNaN(expiresAt.getTime())||expiresAt.toISOString().slice(0,10)!==expiry||expiresAt<=new Date()||expiresAt>new Date(Date.now()+366*24*60*60*1000))return res.status(400).json({error:'Expiry date must be in the future and within 12 months.'});
 const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [students]=await conn.execute("SELECT id FROM students WHERE id=? AND school_id=? AND status<>'inactive' FOR UPDATE",[studentId,req.user.schoolId]);
  const [sessions]=await conn.execute('SELECT id FROM academic_sessions WHERE id=? AND school_id=?',[sessionId,req.user.schoolId]);
  if(!students.length||!sessions.length){await conn.rollback();return res.status(404).json({error:'Student or academic session not found in this school.'});}
  const [published]=await conn.execute("SELECT COUNT(*) AS total FROM results WHERE school_id=? AND student_id=? AND session_id=? AND term=? AND status='published'",[req.user.schoolId,studentId,sessionId,term]);
  if(!Number(published[0].total)){await conn.rollback();return res.status(409).json({error:'Publish at least one subject result before issuing a parent access PIN.'});}
  await conn.execute('UPDATE result_access_pins SET revoked_at=NOW() WHERE school_id=? AND student_id=? AND session_id=? AND term=? AND revoked_at IS NULL',[req.user.schoolId,studentId,sessionId,term]);
  const plainPin=require('crypto').randomInt(100000,1000000).toString(),hash=await bcrypt.hash(plainPin,12);
  const [created]=await conn.execute('INSERT INTO result_access_pins (school_id,student_id,session_id,term,pin_hash,max_uses,expires_at,created_by) VALUES (?,?,?,?,?,?,?,?)',[req.user.schoolId,studentId,sessionId,term,hash,maxUses,expiresAt,req.user.userId]);
  await conn.commit();
  await audit(req,'result.pin.issued','result_access_pin',created.insertId,{studentId,sessionId,term,maxUses,expiresOn:expiry});
  res.status(201).json({message:'Parent result PIN issued. Copy it now; it will not be displayed again.',pin:plainPin,expiresOn:expiry,maxUses});
 }catch(e){await conn.rollback();next(e);}finally{conn.release();}
});
router.patch('/result-pins/:id/revoke',admin,async(req,res,next)=>{try{
 const pinId=id(req.params.id);if(!pinId)return res.status(400).json({error:'Invalid PIN record.'});
 const [r]=await db.execute('UPDATE result_access_pins SET revoked_at=NOW() WHERE id=? AND school_id=? AND revoked_at IS NULL',[pinId,req.user.schoolId]);
 if(!r.affectedRows)return res.status(404).json({error:'Active PIN record not found.'});
 await audit(req,'result.pin.revoked','result_access_pin',pinId);res.json({message:'Parent result PIN revoked.'});
}catch(e){next(e);}});

module.exports=router;
