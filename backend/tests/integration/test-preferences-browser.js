'use strict';
// Real local HTML, no database connection and no simulated authenticated response.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const express = require('express');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function main() {
  const executable = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (!fs.existsSync(executable)) throw new Error('Set CHROME_PATH to an installed Chrome executable.');
  const app = express(), writes = [];
  app.use('/frontend',express.static(path.resolve(__dirname,'../../../frontend')));
  app.use('/api', (req,res) => { if(req.method !== 'GET') writes.push(req.method); res.status(401).json({success:false}); });
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'unigo-browser-'));
  const chrome=spawn(executable,['--headless=new','--no-first-run','--disable-extensions','--disable-background-networking',
    '--remote-debugging-port=0','--user-data-dir='+dir,'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','about:blank'],{stdio:'ignore',windowsHide:true});
  const closed=once(chrome,'exit');
  let ws;
  try {
    const portFile=path.join(dir,'DevToolsActivePort');
    for(let i=0;i<150 && !fs.existsSync(portFile) && chrome.exitCode===null;i++) await pause(100);
    const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0];
    const [tab]=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    ws=new WebSocket(tab.webSocketDebuggerUrl);
    await once(ws,'open');
    let id=0;
    const pending=new Map();
    ws.onmessage=({data})=>{const r=JSON.parse(data); if(pending.has(r.id)) pending.get(r.id)(r);};
    async function command(method,params={}) {
      const key=++id;
      let timer;
      try {
        return await new Promise((resolve,reject)=>{
          timer=setTimeout(()=>reject(new Error('Browser timeout: '+method)),8000);
          pending.set(key,r=>r.error?reject(new Error(r.error.message)):resolve(r.result));
          ws.send(JSON.stringify({id:key,method,params}));
        });
      } finally {clearTimeout(timer);pending.delete(key);}
    }
    const evaluate=async expression=>(await command('Runtime.evaluate',{expression,returnByValue:true})).result.value;
    async function navigate(page) {
      await command('Page.navigate',{url:origin+'/frontend/'+page});
      for(let i=0;i<100;i++){
        if(await evaluate("location.pathname.endsWith("+JSON.stringify(page.split('#')[0])+") && document.readyState==='complete' && !!window.UniGoPreferences")) return;
        await pause(50);
      }
      throw new Error('Page did not initialize: '+page.split('#')[0]);
    }
    await navigate('index.html');
    assert.equal(await evaluate("document.documentElement.lang === 'th' && !document.querySelector('#login-remember').disabled"),true);
    console.log('PASS Browser login defaults and enabled Remember Me');
    await evaluate("localStorage.setItem('unigo.ui.theme','dark'); localStorage.setItem('unigo.ui.language','en')");
    await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await navigate('verify-email.html');
    assert.equal(await evaluate("document.documentElement.lang"),'en');
    assert.equal(await evaluate("getComputedStyle(document.documentElement).colorScheme"),'dark');
    assert.equal(await evaluate("document.querySelector('#confirm-email').disabled"),true);
    assert.match(await evaluate("document.querySelector('#verification-status').textContent"),/[a-z]/i);
    console.log('PASS Mobile verification page restores preferences and handles missing token');
    await navigate('index.html');
    assert.match(await evaluate("document.querySelector('.login-submit').textContent"),/sign in|log in|login/i);
    await navigate('university.html');
    assert.equal(await evaluate("document.documentElement.lang"),'en');
    assert.match(await evaluate("document.querySelector('.navigation').textContent"),/University|Universities/i);
    console.log('PASS University page dynamically renders English navigation in the same profile');
    assert.deepEqual(writes,[]);
    console.log('PASS Login translation across navigation and zero account mutations');
  } finally {
    ws?.close();
    if(chrome.exitCode===null) chrome.kill();
    await closed;
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200});
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
