const db=require('../config/db');
async function audit(req,action,entityType,entityId,details={}){
 const payload=JSON.stringify(details);
 try{
  await db.execute('INSERT INTO audit_logs (school_id,user_id,action,entity_type,entity_id,details,ip_address) VALUES (?,?,?,?,?,?,?)',[req.user?.schoolId||null,req.user?.userId||null,action,entityType,entityId||null,payload,req.ip||null]);
 }catch(error){
  // Preserve the primary operation response; surface audit-write failures in server logs for monitoring.
  console.error('SCOLIVRA audit write failed:',error.message);
 }
}
module.exports=audit;
