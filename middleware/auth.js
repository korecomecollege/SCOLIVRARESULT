const jwt=require('jsonwebtoken');
const db=require('../config/db');
async function authenticate(req,res,next){
  const header=req.headers.authorization||'',token=header.startsWith('Bearer ')?header.slice(7):null;
  if(!token)return res.status(401).json({error:'Authentication required'});
  try{
    const claims=jwt.verify(token,process.env.JWT_SECRET);
    const [rows]=await db.execute("SELECT u.id,u.school_id,u.full_name,u.email,u.role,u.token_version,u.status AS user_status,s.status AS school_status,s.subscription_status,s.subscription_ends_at FROM users u LEFT JOIN schools s ON s.id=u.school_id WHERE u.id=? LIMIT 1",[claims.userId]);
    const u=rows[0];if(!u||u.user_status!=='active')return res.status(401).json({error:'Account is unavailable'});if(Number(claims.tokenVersion??0)!==Number(u.token_version||0))return res.status(401).json({error:'This session has been revoked. Sign in again.'});
    req.user={userId:u.id,schoolId:u.school_id||null,name:u.full_name,email:u.email,role:u.role,schoolStatus:u.school_status||null,subscriptionStatus:u.subscription_status||null,subscriptionEndsAt:u.subscription_ends_at||null};next();
  }catch(e){if(e.name==='JsonWebTokenError'||e.name==='TokenExpiredError')return res.status(401).json({error:'Invalid or expired session'});next(e);}
}
function requireRole(...roles){return(req,res,next)=>roles.includes(req.user?.role)?next():res.status(403).json({error:'Insufficient permission'});}
function requireActiveSchool(req,res,next){
  if(req.user?.role==='platform_owner')return next();
  if(!req.user?.schoolId)return res.status(403).json({error:'School context missing'});
  if(req.user.schoolStatus!=='approved')return res.status(403).json({error:'School approval is pending'});
  const ends=req.user.subscriptionEndsAt?new Date(req.user.subscriptionEndsAt):null;
  if(req.user.subscriptionStatus!=='active'||!ends||ends<=new Date())return res.status(402).json({error:'School subscription is inactive or expired. Records are retained; renew access to continue.'});
  next();
}
module.exports={authenticate,requireRole,requireActiveSchool};
