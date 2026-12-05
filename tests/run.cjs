// Optional offline fixture runner, Node 20+ and Chromium (no npm dependencies).
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {pathToFileURL} = require('node:url'), {spawn} = require('node:child_process');
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(f=>fs.existsSync(f));
if(!chrome)throw Error('请设置 CHROME_PATH 指向 Chrome 或 Edge 程序文件。');
const tempRoot=fs.realpathSync(os.tmpdir()), profile=fs.mkdtempSync(path.join(tempRoot,'tb-fixture-'));
const targetURL=pathToFileURL(path.join(__dirname,'fixture.html')).href;
const proc=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--disable-extensions','--disable-gpu',
  '--disable-background-networking','--disable-component-update','--disable-sync','--allow-file-access-from-files',
  '--host-resolver-rules=MAP * ~NOTFOUND','--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],
  {stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
let buf='', seq=0;const waits=new Map();
proc.stdio[4].setEncoding('utf8');
proc.stdio[4].on('data',chunk=>{buf+=chunk;let pos;while((pos=buf.indexOf('\0'))>=0){
  const msg=JSON.parse(buf.slice(0,pos));buf=buf.slice(pos+1);
  const item=waits.get(msg.id); if(item){clearTimeout(item.timer);waits.delete(msg.id);if(msg.error)item.reject(Error(msg.error.message));else item.resolve(msg.result);}
}});
function cmd(method,params={},sessionId){return new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{waits.delete(id);reject(Error('等待浏览器超时：'+method));},12000);
  waits.set(id,{resolve,reject,timer});proc.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
});}
(async()=>{try{
  const {targetId}=await cmd('Target.createTarget',{url:targetURL});
  const {sessionId}=await cmd('Target.attachToTarget',{targetId,flatten:true});
  let result='';
  for(let i=0;i<100;i++){
    const resp=await cmd('Runtime.evaluate',{expression:"document.getElementById('result')?.textContent || ''",returnByValue:true},sessionId);
    result=resp.result?.value||'';if(/^(PASS|FAIL)/.test(result))break;
    await new Promise(r=>setTimeout(r,100));
  }
  console.log(result||'没有收到验证结果');if(!result.startsWith('PASS'))process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=1;}finally{
  try{await cmd('Browser.close');}catch{proc.kill();}
}})();
proc.on('close',()=>{
  if(path.dirname(profile)===tempRoot && path.basename(profile).startsWith('tb-fixture-')){
    try { fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}); } catch {/* Chromium may still be finishing cleanup. */}
  }
});
