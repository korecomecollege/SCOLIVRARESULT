require('dotenv').config();
const express=require('express');
const helmet=require('helmet');
const cors=require('cors');
const path=require('path');

const app=express();
app.disable('x-powered-by');
app.set('trust proxy',1);
app.use(helmet());

const allowedOrigins = new Set([
  process.env.APP_URL || 'http://localhost:3000',
  process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : null
].filter(Boolean));

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  }
}));

app.use(express.static(path.join(__dirname,'public')));

if(process.env.PREVIEW_ONLY!=='true'){
  const rateLimit=require('express-rate-limit');
  const platform=require('./routes/platform');
  const school=require('./routes/school');
  if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32)throw new Error('JWT_SECRET must be set to at least 32 characters');
  app.use(express.json({limit:'100kb'}));
  app.use('/api',rateLimit({windowMs:15*60*1000,limit:120,standardHeaders:true,legacyHeaders:false}));
  app.use('/api/platform/login',rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:true,legacyHeaders:false,message:{error:'Too many sign-in attempts. Try again in 15 minutes.'}}));
  app.use('/api/platform/public/result-check',rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:true,legacyHeaders:false,message:{error:'Too many result-check attempts. Try again later.'}}));
  app.get('/api/health',async(_req,res)=>{
    try{
      const db=require('./config/db');
      await db.query('SELECT 1');
      return res.json({ok:true,service:'SCOLIVRA API',version:'0.1.0',database:'connected'});
    }catch(error){
      console.error('SCOLIVRA database health check failed:',error.code||error.message);
      return res.status(503).json({ok:false,service:'SCOLIVRA API',version:'0.1.0',database:'unavailable'});
    }
  });
  app.use('/api/platform',platform);
  app.use('/api/school',school);
  app.use((err,_req,res,_next)=>{console.error(err);res.status(500).json({error:'An unexpected server error occurred'});});
}else{
  app.get('/api/health',(_req,res)=>res.json({ok:true,service:'SCOLIVRA preview',database:'not connected'}));
}

app.get('/:schoolSlug',async(req,res,next)=>{
 const slug=String(req.params.schoolSlug||'').toLowerCase();
 const reserved=new Set(['api','register','login.html','dashboard.html','preview.html','result-check.html','tenant.html','favicon.ico','robots.txt','sitemap.xml']);
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||reserved.has(slug))return res.status(404).send('Page not found');
 if(process.env.PREVIEW_ONLY==='true')return res.sendFile(path.join(__dirname,'public','tenant.html'));
 try{
  const db=require('./config/db');
  const [rows]=await db.execute("SELECT id FROM schools WHERE slug=? AND status='approved' AND subscription_status='active' AND subscription_ends_at>NOW() LIMIT 1",[slug]);
  if(!rows.length)return res.status(404).send('This school portal is unavailable. The school may still be awaiting approval or subscription activation.');
  return res.sendFile(path.join(__dirname,'public','tenant.html'));
 }catch(error){next(error);}
});

const port=Number(process.env.PORT||3000);
if(require.main===module){
  app.listen(port,'0.0.0.0',()=>console.log('SCOLIVRA '+(process.env.PREVIEW_ONLY==='true'?'preview':'API')+' listening on '+port));
}

module.exports=app;
