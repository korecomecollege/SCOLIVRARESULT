const router=require('express').Router();const db=require('../config/db');const bcrypt=require('bcryptjs');const jwt=require('jsonwebtoken');
const rateLimit=require('express-rate-limit');
const studentLoginLimiter=rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:true,legacyHeaders:false,message:{error:'Too many student sign-in attempts. Try again in 15 minutes.'}});const {authenticate,requireRole}=require('../middleware/auth');const audit=require('../lib/audit');
const cleanLogin=s=>typeof s==='string'?s.trim():'';
const slugify=s=>String(s||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);
router.post('/register',async(req,res,next)=>{try{const {schoolName,adminName,adminUsername,password}=req.body||{};const username=cleanLogin(adminUsername);if(!schoolName||!adminName||!username||!password||password.length<10)return res.status(400).json({error:'Provide school name, administrator name, username and a password of at least 10 characters.'});if(!/^[a-zA-Z0-9._-]{3,80}$/.test(username))return res.status(400).json({error:'Username must be 3–80 characters and contain only letters, numbers, dots, underscores or hyphens.'});const slug=slugify(req.body.slug||schoolName);if(!slug)return res.status(400).json({error:'A valid school URL name is required'});const [exists]=await db.execute('SELECT id FROM schools WHERE slug=? LIMIT 1',[slug]);if(exists.length)return res.status(409).json({error:'This school URL is already registered'});const [taken]=await db.execute('SELECT id FROM users WHERE username=? LIMIT 1',[username]);if(taken.length)return res.status(409).json({error:'This username is already in use'});const hash=await bcrypt.hash(password,12);const conn=await db.getConnection();try{await conn.beginTransaction();const [s]=await conn.execute("INSERT INTO schools (name,slug,contact_email,status,subscription_status) VALUES (?,?,NULL,'pending','inactive')",[schoolName.trim(),slug]);await conn.execute("INSERT INTO users (school_id,full_name,email,username,password_hash,role,status) VALUES (?,?,NULL,?,?,'school_admin','pending')",[s.insertId,adminName.trim(),username,hash]);for(const className of ['JSS1','JSS2','JSS3','SS1','SS2','SS3'])await conn.execute('INSERT INTO classes (school_id,name) VALUES (?,?)',[s.insertId,className]);const subjectDefaults=[['Agricultural Science',false],['Biology',true],['Chemistry',false],['Civic',true],['Data Processing',true],['Economics',true],['English 1',true],['English 3',true],['Further Mathematics',false],['Geography',false],['Livestock',false],['Marketing',false],['Mathematics',true],['Physics',false]];for(const [subjectName,compulsory] of subjectDefaults)await conn.execute('INSERT INTO subjects (school_id,name,active,is_compulsory) VALUES (?,?,TRUE,?)',[s.insertId,subjectName,compulsory]);await conn.commit();res.status(201).json({message:'Registration received. Your school will be available after platform-owner approval.',school:{name:schoolName,slug,status:'pending'}});}catch(e){await conn.rollback();throw e;}finally{conn.release();}}catch(e){next(e);}});
router.post('/login',async(req,res,next)=>{try{const {username,password}=req.body||{};const identifier=cleanLogin(username);if(!identifier||!password)return res.status(400).json({error:'Username and password are required'});const [rows]=await db.execute('SELECT u.id,u.school_id,u.full_name,u.username,u.password_hash,u.role,u.status AS user_status,s.name AS school_name,s.slug,s.status AS school_status,s.subscription_status FROM users u LEFT JOIN schools s ON s.id=u.school_id WHERE u.username=? LIMIT 1',[identifier]);const u=rows[0];if(!u||!await bcrypt.compare(password,u.password_hash))return res.status(401).json({error:'Invalid username or password'});if(u.user_status!=='active')return res.status(403).json({error:'This account is awaiting approval or has been disabled'});if(u.role!=='platform_owner'&&u.school_status!=='approved')return res.status(403).json({error:'School registration is awaiting platform-owner approval'});const token=jwt.sign({userId:u.id,role:u.role,schoolId:u.school_id||null,schoolStatus:u.school_status||null,subscriptionStatus:u.subscription_status||null},process.env.JWT_SECRET,{expiresIn:'8h'});res.json({token,user:{id:u.id,name:u.full_name,username:u.username,role:u.role,school:u.school_name||null,slug:u.slug||null,schoolStatus:u.school_status||null,subscriptionStatus:u.subscription_status||null}});}catch(e){next(e);}});
router.get('/me',authenticate,async(req,res,next)=>{try{const [rows]=await db.execute('SELECT id,full_name,username,role,status,school_id FROM users WHERE id=?',[req.user.userId]);if(!rows.length)return res.status(404).json({error:'Account not found'});res.json({user:rows[0]});}catch(e){next(e);}});
router.get('/owner/schools',authenticate,requireRole('platform_owner'),async(_req,res,next)=>{try{const [rows]=await db.execute('SELECT id,name,slug,status,created_at FROM schools ORDER BY created_at DESC');res.json({schools:rows});}catch(e){next(e);}});
router.patch('/owner/schools/:id/approve',authenticate,requireRole('platform_owner'),async(req,res,next)=>{try{const id=Number(req.params.id);if(!Number.isInteger(id)||id<1)return res.status(400).json({error:'Invalid school id'});const [r]=await db.execute("UPDATE schools SET status='approved' WHERE id=? AND status='pending'",[id]);if(!r.affectedRows)return res.status(404).json({error:'Pending school not found'});await db.execute("UPDATE users SET status='active' WHERE school_id=? AND role='school_admin'",[id]);await audit(req,'school.approved','school',id);res.json({message:'School approved. The school can now access its workspace.'});}catch(e){next(e);}});
router.post('/owner/distinction-gate/reset-student-access',authenticate,requireRole('platform_owner'),async(req,res,next)=>{let conn;try{
 conn=await db.getConnection();await conn.beginTransaction();
 const [[school]]=await conn.execute("SELECT id,name FROM schools WHERE LOWER(TRIM(name))='distinction gate school' FOR UPDATE");
 if(!school){await conn.rollback();return res.status(404).json({error:'Distinction Gate School was not found in the registered schools table.'});}
 const [students]=await conn.execute("SELECT id FROM students WHERE school_id=? ORDER BY id FOR UPDATE",[school.id]);
 if(students.length>99999)throw new Error('The school exceeds the five-digit admission-number capacity.');
 const [collisions]=await conn.execute("SELECT id FROM students WHERE school_id<>? AND admission_number REGEXP '^DGS[0-9]{5}$' LIMIT 1",[school.id]);
 if(collisions.length)throw new Error('DGS admission-number range is already in use by another school. No changes were made.');
 for(const st of students)await conn.execute("UPDATE students SET admission_number=? WHERE id=? AND school_id=?",['TMPDGS'+String(st.id),st.id,school.id]);
 let number=1;for(const st of students){await conn.execute("UPDATE students SET admission_number=? WHERE id=? AND school_id=?",['DGS'+String(number++).padStart(5,'0'),st.id,school.id]);}
 const [pins]=await conn.execute("UPDATE student_result_cards SET status='inactive',updated_at=NOW() WHERE school_id=? AND status='active'",[school.id]);
 await audit({...req,user:{...req.user,schoolId:school.id}},'school.student_access_reset','school',school.id,{admissionNumbersUpdated:students.length,pinsDeactivated:pins.affectedRows,prefix:'DGS'});
 await conn.commit();res.json({message:'Distinction Gate student access reset completed.',studentsUpdated:students.length,pinsDeactivated:pins.affectedRows,admissionPrefix:'DGS',firstAdmissionNumber:students.length?'DGS00001':null,lastAdmissionNumber:students.length?'DGS'+String(students.length).padStart(5,'0'):null});
}catch(e){if(conn)try{await conn.rollback();}catch{}next(e);}finally{if(conn)conn.release();}});
router.post('/owner/schools/:id/reset-student-access',authenticate,requireRole('platform_owner'),async(req,res,next)=>{let conn;try{
 const schoolId=Number(req.params.id);if(!Number.isSafeInteger(schoolId)||schoolId<1)return res.status(400).json({error:'Invalid school'});
 conn=await db.getConnection();await conn.beginTransaction();
 const [[school]]=await conn.execute("SELECT id,name FROM schools WHERE id=? FOR UPDATE",[schoolId]);
 if(!school||school.name.trim().toLowerCase()!=='distinction gate school') {await conn.rollback();return res.status(404).json({error:'Distinction Gate School was not found'});}
 const [students]=await conn.execute("SELECT id,admission_number FROM students WHERE school_id=? ORDER BY id FOR UPDATE",[schoolId]);
 if(students.length>99999)throw new Error('The school exceeds the five-digit admission-number capacity.');
 const [collisions]=await conn.execute("SELECT id FROM students WHERE school_id<>? AND admission_number REGEXP '^DGS[0-9]{5}$' LIMIT 1",[schoolId]);
 if(collisions.length)throw new Error('DGS admission-number range is already in use by another school. No changes were made.');
 for(const st of students)await conn.execute("UPDATE students SET admission_number=? WHERE id=? AND school_id=?",[('TMPDGS'+String(st.id)),st.id,schoolId]);
 let number=1;for(const st of students){const admission='DGS'+String(number++).padStart(5,'0');await conn.execute("UPDATE students SET admission_number=? WHERE id=? AND school_id=?",[admission,st.id,schoolId]);}
 const [pins]=await conn.execute("UPDATE student_result_cards SET status='inactive',updated_at=NOW() WHERE school_id=? AND status='active'",[schoolId]);
 await audit({...req,user:{...req.user,schoolId}},'school.student_access_reset','school',schoolId,{admissionNumbersUpdated:students.length,pinsDeactivated:pins.affectedRows,prefix:'DGS'});
 await conn.commit();res.json({message:'All existing Distinction Gate School result PINs have been deactivated and student admission numbers standardised.',studentsUpdated:students.length,pinsDeactivated:pins.affectedRows,admissionPrefix:'DGS',firstAdmissionNumber:students.length?'DGS00001':null,lastAdmissionNumber:students.length?'DGS'+String(students.length).padStart(5,'0'):null});
}catch(e){if(conn)try{await conn.rollback();}catch{}next(e);}finally{if(conn)conn.release();}});
router.get('/owner/schools/:id/students',authenticate,requireRole('platform_owner'),async(req,res,next)=>{try{
 const schoolId=Number(req.params.id);if(!Number.isSafeInteger(schoolId)||schoolId<1)return res.status(400).json({error:'Invalid school'});
 const [schools]=await db.execute("SELECT id,name,status FROM schools WHERE id=?",[schoolId]);if(!schools.length)return res.status(404).json({error:'School not found'});
 const [students]=await db.execute("SELECT st.id,st.class_id,st.admission_number,st.first_name,st.last_name,st.other_names,st.status,cl.name AS class_name FROM students st LEFT JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id WHERE st.school_id=? ORDER BY st.last_name,st.first_name LIMIT 2000",[schoolId]);
 const [sessions]=await db.execute("SELECT id,name,is_active FROM academic_sessions WHERE school_id=? ORDER BY name DESC",[schoolId]);
 const [classes]=await db.execute("SELECT id,name FROM classes WHERE school_id=? ORDER BY name",[schoolId]);
 res.json({school:schools[0],students,sessions,classes});
}catch(e){next(e);}});
router.post('/owner/schools/:id/student-cards',authenticate,requireRole('platform_owner'),async(req,res,next)=>{try{
 const schoolId=Number(req.params.id),studentId=Number(req.body?.studentId),sessionId=Number(req.body?.sessionId),term=typeof req.body?.term==='string'?req.body.term.trim().toLowerCase():'';
 if(!Number.isSafeInteger(schoolId)||schoolId<1||!Number.isSafeInteger(studentId)||studentId<1||!Number.isSafeInteger(sessionId)||sessionId<1||!['first','second','third'].includes(term))return res.status(400).json({error:'Select a valid school, student, academic session and term'});
 const [[school]]=await db.execute("SELECT id,name,status FROM schools WHERE id=?",[schoolId]);if(!school)return res.status(404).json({error:'School not found'});
 const [students]=await db.execute("SELECT id,admission_number FROM students WHERE id=? AND school_id=? AND status='active'",[studentId,schoolId]);
 const [sessions]=await db.execute("SELECT id,name FROM academic_sessions WHERE id=? AND school_id=?",[sessionId,schoolId]);
 if(!students.length||!sessions.length)return res.status(400).json({error:'The selected student or academic session does not belong to this school'});
 const crypto=require('crypto'),pin=String(crypto.randomInt(100000,1000000)),hash=await bcrypt.hash(pin,12);
 const [saved]=await db.execute("INSERT INTO student_result_cards (school_id,student_id,session_id,term,pin_hash,status,created_by,expires_at) VALUES (?,?,?,?,?,'active',?,NULL) ON DUPLICATE KEY UPDATE pin_hash=VALUES(pin_hash),status='active',created_by=VALUES(created_by),expires_at=NULL,last_used_at=NULL,updated_at=NOW()",[schoolId,studentId,sessionId,term,hash,req.user.userId]);
 await audit({...req,user:{...req.user,schoolId}},'student.result_card.issued','student_result_card',saved.insertId||null,{schoolId,studentId,sessionId,term,issuedBy:'platform_owner'});
 res.status(201).json({message:'Result PIN issued. Copy it now; it will not be shown again.',pin,admissionNumber:students[0].admission_number,sessionName:sessions[0].name,term});
}catch(e){next(e);}});


router.post('/owner/schools/:id/student-cards/bulk',authenticate,requireRole('platform_owner'),async(req,res,next)=>{let conn;try{
 const schoolId=Number(req.params.id),sessionId=Number(req.body?.sessionId),term=typeof req.body?.term==='string'?req.body.term.trim().toLowerCase():'',classId=req.body?.classId?Number(req.body.classId):null;
 if(!Number.isSafeInteger(schoolId)||schoolId<1||!Number.isSafeInteger(sessionId)||sessionId<1||!['first','second','third'].includes(term)||(classId!==null&&(!Number.isSafeInteger(classId)||classId<1)))return res.status(400).json({error:'Select a valid school, session, term and class filter'});
 const [[school]]=await db.execute("SELECT id,name,status,logo_url,brand_primary,brand_secondary,brand_accent,brand_background FROM schools WHERE id=? AND status='approved'",[schoolId]);if(!school)return res.status(404).json({error:'Approved school not found'});
 const [[session]]=await db.execute("SELECT id,name FROM academic_sessions WHERE id=? AND school_id=?",[sessionId,schoolId]);if(!session)return res.status(400).json({error:'The selected session does not belong to this school'});
 if(classId){const [[cl]]=await db.execute("SELECT id FROM classes WHERE id=? AND school_id=?",[classId,schoolId]);if(!cl)return res.status(400).json({error:'The selected class does not belong to this school'});}
 conn=await db.getConnection();await conn.beginTransaction();
 const sql="SELECT st.id,st.admission_number,st.first_name,st.last_name,st.other_names,cl.name AS class_name,c.id AS card_id,c.status AS card_status FROM students st LEFT JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id LEFT JOIN student_result_cards c ON c.school_id=st.school_id AND c.student_id=st.id AND c.session_id=? AND c.term=? WHERE st.school_id=? AND st.status='active'"+(classId?" AND st.class_id=?":"")+" ORDER BY st.last_name,st.first_name FOR UPDATE";
 const params=classId?[sessionId,term,schoolId,classId]:[sessionId,term,schoolId];const [students]=await conn.execute(sql,params);
 const crypto=require('crypto'),cards=[];let alreadyIssued=0;
 for(const student of students){
  if(student.card_status==='active'){alreadyIssued++;continue;}
  const pin=String(crypto.randomInt(100000,1000000)),hash=await bcrypt.hash(pin,12);
  await conn.execute("INSERT INTO student_result_cards (school_id,student_id,session_id,term,pin_hash,status,created_by,expires_at,last_used_at) VALUES (?,?,?,?,?,'active',?,NULL,NULL) ON DUPLICATE KEY UPDATE pin_hash=VALUES(pin_hash),status='active',created_by=VALUES(created_by),expires_at=NULL,last_used_at=NULL,updated_at=NOW()",[schoolId,student.id,sessionId,term,hash,req.user.userId]);
  cards.push({studentId:student.id,admissionNumber:student.admission_number,studentName:[student.last_name,student.first_name,student.other_names].filter(Boolean).join(' '),className:student.class_name||'',pin});
 }
 await conn.commit();
 await audit({...req,user:{...req.user,schoolId}},'student.result_cards.bulk_issued','student_result_card',null,{schoolId,sessionId,term,classId,generated:cards.length,alreadyIssued,total:students.length});
 res.status(201).json({message:'Bulk PIN generation completed. Existing active PINs were left unchanged.',schoolName:school.name,schoolLogo:school.logo_url||'',brandPrimary:school.brand_primary||'#173B70',brandSecondary:school.brand_secondary||'#2457A6',brandAccent:school.brand_accent||'#D6A743',brandBackground:school.brand_background||'#F3F6FB',sessionName:session.name,term,totalStudents:students.length,alreadyIssued,generated:cards.length,notGenerated:students.length-alreadyIssued-cards.length,cards});
}catch(e){if(conn)try{await conn.rollback();}catch{}next(e);}finally{if(conn)conn.release();}});

router.get('/owner/audit',authenticate,requireRole('platform_owner'),async(_req,res,next)=>{try{const [rows]=await db.execute('SELECT al.id,al.school_id,s.name AS school_name,al.user_id,u.full_name AS actor,al.action,al.entity_type,al.entity_id,al.details,al.ip_address,al.created_at FROM audit_logs al LEFT JOIN schools s ON s.id=al.school_id LEFT JOIN users u ON u.id=al.user_id ORDER BY al.created_at DESC LIMIT 500');res.json({events:rows});}catch(e){next(e);}});

router.post('/student-login',studentLoginLimiter,async(req,res,next)=>{try{
 const admission=typeof req.body?.admissionNumber==='string'?req.body.admissionNumber.trim():'';const pin=typeof req.body?.pin==='string'?req.body.pin.trim():'';
 if(!admission||!/^\d{6}$/.test(pin))return res.status(400).json({error:'Enter a valid admission number and result-card PIN'});
 const [cards]=await db.execute("SELECT c.id,c.pin_hash,c.student_id,c.school_id,c.session_id,c.term FROM student_result_cards c JOIN students st ON st.id=c.student_id AND st.school_id=c.school_id JOIN schools s ON s.id=c.school_id WHERE st.admission_number=? AND c.status='active' AND (c.expires_at IS NULL OR c.expires_at>NOW()) AND st.status='active' AND s.status='approved' ORDER BY c.created_at DESC LIMIT 12",[admission]);
 let match=null;for(const card of cards){if(await bcrypt.compare(pin,card.pin_hash)){match=card;break;}}
 if(!match)return res.status(401).json({error:'Admission number or result-card PIN is incorrect, expired or inactive'});
 const token=jwt.sign({type:'student',studentId:match.student_id,schoolId:match.school_id,cardId:match.id},process.env.JWT_SECRET,{expiresIn:'12h'});
 res.json({token,term:match.term,sessionId:match.session_id});
}catch(e){next(e);}});

module.exports=router;
