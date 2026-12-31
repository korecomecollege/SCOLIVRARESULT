document.getElementById('studentLoginForm').addEventListener('submit',async e=>{
 e.preventDefault();const form=e.currentTarget,button=form.querySelector('button'),message=document.getElementById('studentLoginMessage');
 button.disabled=true;message.textContent='Verifying result card…';
 try{
  const payload=Object.fromEntries(new FormData(form));
  const response=await fetch('/api/platform/student-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data=await response.json();if(!response.ok)throw Error(data.error||'Unable to sign in');
  sessionStorage.setItem('scolivra_student_token',data.token);location.href='/student.html';
 }catch(error){message.textContent=error.message;}finally{button.disabled=false;}
});
