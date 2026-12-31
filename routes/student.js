const router=require('express').Router();
const db=require('../config/db');
const jwt=require('jsonwebtoken');
const {authenticateStudent}=require('../middleware/student-auth');

router.use(authenticateStudent);

router.get('/me',async(req,res,next)=>{try{
 const [rows]=await db.execute(`SELECT st.id,st.admission_number,st.first_name,st.last_name,st.other_names,st.department,st.status,cl.name AS class_name,s.name AS school_name,s.slug,ac.name AS session_name,c.term
 FROM students st
 JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id
 JOIN schools s ON s.id=st.school_id
 JOIN student_result_cards c ON c.student_id=st.id AND c.school_id=st.school_id
 JOIN academic_sessions ac ON ac.id=c.session_id AND ac.school_id=c.school_id
 WHERE st.id=? AND st.school_id=? AND c.id=? AND c.status='active' LIMIT 1`,[req.student.id,req.student.schoolId,req.student.cardId]);
 if(!rows.length)return res.status(401).json({error:'Student access is no longer active'});
 res.json({student:rows[0]});
}catch(e){next(e);}});

router.get('/result',async(req,res,next)=>{try{
 const [cards]=await db.execute(`SELECT c.session_id,c.term,ac.name AS session_name,st.id AS student_id,st.admission_number,st.first_name,st.last_name,st.other_names,st.department,cl.name AS class_name,s.name AS school_name,s.contact_email,s.address,s.contact_phone,s.logo_url
 FROM student_result_cards c
 JOIN students st ON st.id=c.student_id AND st.school_id=c.school_id
 JOIN classes cl ON cl.id=st.class_id AND cl.school_id=st.school_id
 JOIN academic_sessions ac ON ac.id=c.session_id AND ac.school_id=c.school_id
 JOIN schools s ON s.id=c.school_id
 WHERE c.id=? AND c.student_id=? AND c.school_id=? AND c.status='active' AND (c.expires_at IS NULL OR c.expires_at>NOW()) LIMIT 1`,[req.student.cardId,req.student.id,req.student.schoolId]);
 const card=cards[0];if(!card)return res.status(401).json({error:'This result card has expired or been revoked'});
 const [subjects]=await db.execute(`SELECT su.id,su.name FROM student_subjects ss JOIN subjects su ON su.id=ss.subject_id AND su.school_id=ss.school_id WHERE ss.school_id=? AND ss.student_id=? ORDER BY su.name`,[req.student.schoolId,req.student.id]);
 const [results]=await db.execute(`SELECT r.id,r.subject_id,su.name AS subject_name,r.ca_score,r.exam_score,r.total_score,r.status
 FROM results r JOIN subjects su ON su.id=r.subject_id AND su.school_id=r.school_id
 WHERE r.school_id=? AND r.student_id=? AND r.session_id=? AND r.term=? AND r.status='published'
 ORDER BY su.name`,[req.student.schoolId,req.student.id,card.session_id,card.term]);
 const [comments]=await db.execute(`SELECT comment_text FROM class_teacher_comments WHERE school_id=? AND student_id=? AND session_id=? AND term=? LIMIT 1`,[req.student.schoolId,req.student.id,card.session_id,card.term]);
 const [rules]=await db.execute("SELECT rule_type,min_score,max_score,grade_label,grade_remark,principal_comment FROM school_result_rules WHERE school_id=? AND active=1 ORDER BY min_score DESC",[req.student.schoolId]);
 const grades=rules.filter(x=>x.rule_type==='grade');
 const principalRules=rules.filter(x=>x.rule_type==='principal_comment');
 const gradedResults=results.map(r=>{const band=grades.find(x=>Number(r.total_score)>=Number(x.min_score)&&Number(r.total_score)<=Number(x.max_score));return {...r,grade:band?.grade_label||null,grade_remark:band?.grade_remark||null};});
 const total=results.reduce((sum,r)=>sum+Number(r.total_score||0),0);
 const average=results.length?Number((total/results.length).toFixed(2)):null;
 const principal=average===null?null:(principalRules.find(x=>average>=Number(x.min_score)&&average<=Number(x.max_score))?.principal_comment||null);
 await db.execute('UPDATE student_result_cards SET last_used_at=NOW() WHERE id=? AND school_id=?',[req.student.cardId,req.student.schoolId]);
 res.json({student:card,subjects,results:gradedResults,overall_total:results.length?Number(total.toFixed(2)):null,overall_average:average,class_teacher_comment:comments[0]?.comment_text||null,principal_comment:principal});
}catch(e){next(e);}});
module.exports=router;
