require('dotenv').config();
const express=require('express');
const helmet=require('helmet');
const cors=require('cors');

const app=express();
// Vercel terminates the client connection at its proxy and forwards the original IP.
// Trust the single platform proxy so express-rate-limit can safely read X-Forwarded-For.
app.set('trust proxy',1);
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({origin:process.env.APP_URL||'http://localhost:3000'}));
app.use(express.static('public'));
app.get('/',(_req,res)=>res.sendFile(require('path').join(__dirname,'public','index.html')));

if(process.env.PREVIEW_ONLY!=='true'){
  const rateLimit=require('express-rate-limit');
  const platform=require('./routes/platform');
  const school=require('./routes/school');
  const student=require('./routes/student');
  if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32)throw new Error('JWT_SECRET must be set to at least 32 characters');
  app.use(express.json({limit:'100kb'}));
  app.use('/api',rateLimit({windowMs:15*60*1000,limit:120,standardHeaders:true,legacyHeaders:false}));
  app.get('/api/health',(_req,res)=>res.json({ok:true,service:'SCOLIVRA API',version:'0.1.0'}));
  app.use('/api/platform',platform);
  app.use('/api/school',school);
  app.use('/api/student',student);
  app.use((err,_req,res,_next)=>{console.error(err);res.status(500).json({error:'An unexpected server error occurred'});});
}else{
  app.get('/api/health',(_req,res)=>res.json({ok:true,service:'SCOLIVRA preview',database:'not connected'}));
}

const port=Number(process.env.PORT||3000);
app.listen(port,'0.0.0.0',()=>console.log('SCOLIVRA '+(process.env.PREVIEW_ONLY==='true'?'preview':'API')+' listening on '+port));
