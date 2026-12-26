document.getElementById('year').textContent=new Date().getFullYear();
const form=document.getElementById('registerForm');
form.addEventListener('submit',async e=>{
 e.preventDefault();
 const button=form.querySelector('button'),message=document.getElementById('message');
 button.disabled=true;button.textContent='Submitting application…';message.textContent='';
 try{
  const data=Object.fromEntries(new FormData(form));
  const response=await fetch('/api/platform/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||'Registration could not be completed.');
  message.textContent=(result.message||'Your school application has been received.')+' Your preferred portal: /'+result.school.slug;
  form.reset();
 }catch(error){message.textContent=error.message||'Unable to submit application.';}
 finally{button.disabled=false;button.textContent='Submit school application';}
});