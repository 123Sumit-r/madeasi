const {api,assert,accounts,signin,pass,mail,forgot,reset,secrets,step,finish,fail,ignoreEarlierMessages,wait,compose}=require('./account-qa.cjs')
async function test(){
  await ignoreEarlierMessages()
  for(const index of [6,1,0]){
    const user=accounts[index]
    const original=await signin(user)
    const first=original.accessToken
    assert.equal(original.user.role,user.role)
    const status=await api('auth/verification-status',first)
    assert.equal(status.emailVerificationRequired,false)
    if(!status.emailVerified){
      await api('auth/resend-verification',null,{email:user.email},202)
      const proof=await mail(user.email,'New verification link','verify-email')
      await api('auth/verify-email',first,{token:proof.token},204)
      await mail(user.email,'Email verified')
    }
    assert.equal((await api('auth/verification-status',first)).emailVerified,true)
    assert.equal((await api('auth/me',first)).role,user.role)
    await api('beta/feedback',first,null,index===0?200:403)
    const fresh=pass()
    secrets.push(fresh,user.password,first)
    await forgot(user.email)
    const change=await mail(user.email,'Reset your password','reset-password')
    await api('auth/reset-password',null,reset(change.token,fresh),204)
    try {
      await mail(user.email,'Password changed')
      await api('auth/me',first,null,401)
      await signin(user,401)
      const updated=await signin({...user,password:fresh})
      assert.equal(updated.user.role,user.role)
      assert.equal((await api('auth/verification-status',updated.accessToken)).emailVerified,true)
    } finally {
      // Restore only this synthetic QA staff identity using another single-use flow.
      await forgot(user.email)
      const restore=await mail(user.email,'Reset your password','reset-password')
      await api('auth/reset-password',null,reset(restore.token,user.password),204)
      await mail(user.email,'Password changed')
    }
    assert.equal((await signin(user)).user.role,user.role)
    step(user.role+' login, ownership, role enforcement, reset, old credential and JWT denial, QA roster login restored')
    await wait(3500)
  }
  finish('staff')
}
test().catch(fail)
