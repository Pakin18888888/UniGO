'use strict';
const assert = require('node:assert/strict');
const { DAY, startLifetime, fixCookie, withAbsoluteExpiry } = require('../../src/config/session-lifetime');
const { validateSecurityAction: validate } = require('../../src/validators/auth.validator');
const token = 'a'.repeat(64);
let passed = 0;
function check(name, run) { run(); console.log('PASS', name); passed++; }
check('Normalize a single mailbox', () => assert.equal(validate('requestEmail',{currentPassword:'current',newEmail:'  Me@Example.TEST '}).email,'me@example.test'));
for (const email of ['one@example.test,two@example.test','Name <one@example.test>','invalid','a@b.test\r\nBcc: x@y.test']) {
  check('Reject invalid mailbox', () => assert.equal(validate('requestEmail',{currentPassword:'current',newEmail:email}).ok,false));
}
check('Reject client identity',()=>assert.equal(validate('deactivate',{currentPassword:'p',confirm:true,userId:'2'}).status,400));
check('Require explicit boolean confirmation',()=>assert.equal(validate('deactivate',{currentPassword:'p',confirm:'true'}).ok,false));
check('Consume only fixed-size hex token',()=>assert.equal(validate('confirmEmail',{token}).ok,true));
check('Reject invalid token',()=>assert.equal(validate('confirmEmail',{token:'?'}).ok,false));
class Store {
  set(id,s,done){this.saved=s;done();}
  get(id,done){done(null,this.saved);}
}
for(const remember of [false,true]){
  check('Absolute deadline matches store and cookie ('+remember+')',()=>{
    const session={cookie:{}};
    startLifetime(session,remember);
    const deadline=session.expiresAt;
    assert.ok(Math.abs(deadline-Date.now()-(remember?30:1)*DAY)<1100);
    const store=new (withAbsoluteExpiry(Store))();
    store.set('test',session,()=>{});
    assert.equal(+store.saved.cookie.expires,deadline);
    store.get('test',(err,data)=>{fixCookie(data);data.touch();assert.equal(data.cookie.expires && +data.cookie.expires,remember?deadline:null);});
    store.saved.expiresAt=Date.now()-1;
    store.get('test',(err,data)=>assert.equal(data,null));
  });
}
console.log('SECURITY_POLICY_TOTAL|'+passed+'|0');
