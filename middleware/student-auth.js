const jwt=require('jsonwebtoken');
const db=require('../config/db');
async function authenticateStudent(req,res,next){
 const header=req.headers.authorization||'',token=header.startsWith('Bearer ')?header.slice(7):null;
 if(!token)return res.status(401).json({error:'Student sign-in required'});
 try{
  const claims=jwt.verify(token,process.env.JWT_SECRET);
  if(claims.type!=='student'||!claims.studentId||!claims.schoolId||!claims.cardId)return res.status(401).json({error:'Invalid student session'});
  const [rows]=await db.execute(`SELECT c.id AS card_id,c.student_id,c.school_id,c.session_id,c.term,st.status AS student_status,s.status AS school_status
   FROM student_result_cards c JOIN students st ON st.id=c.student_id AND st.school_id=c.school_id
   JOIN schools s ON s.id=c.school_id
   WHERE c.id=? AND c.student_id=? AND c.school_id=? AND c.status='active' AND (c.expires_at IS NULL OR c.expires_at>NOW()) LIMIT 1`,[claims.cardId,claims.studentId,claims.schoolId]);
  const row=rows[0];if(!row||row.student_status!=='active'||row.school_status!=='approved')return res.status(401).json({error:'Student access is no longer active'});
  req.student={id:row.student_id,schoolId:row.school_id,cardId:row.card_id,sessionId:row.session_id,term:row.term};next();
 }catch(e){if(e.name==='JsonWebTokenError'||e.name==='TokenExpiredError')return res.status(401).json({error:'Student session expired. Sign in again.'});next(e);}
}
module.exports={authenticateStudent};
