// Public smoke check. No credentials. Refuse downgrades and off-site redirects.
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const origins=['https://mabda.gerdoo.app','https://mabda.m-akbari.ir']
function check(url,path,depth=0){
 if(depth>4)throw Error('Too many redirects')
 const {status,stdout,stderr}=spawnSync('curl',[
  '-q','--silent','--show-error','--proto','=https','--max-time','12',
  '--write-out','\n%{response_code} %{redirect_url}',url.href
 ],{maxBuffer:2*1024*1024})
 if(status!==0)throw Error(stderr.toString().trim())
 const split=stdout.lastIndexOf(10)
 const [code,target]=stdout.subarray(split+1).toString().split(' ')
 if(target){
  const next=new URL(target)
  if(next.protocol!=='https:')throw Error('Insecure redirect to '+next.origin)
  if(!origins.includes(next.origin)||next.username||next.password||next.pathname!==path)
   throw Error('Unexpected redirect for '+path)
  return check(next,path,depth+1)
 }
 if(code!=='200')throw Error('HTTP '+code)
 const body=stdout.subarray(0,split)
 if(path==='/health')assert.equal(JSON.parse(body).ok,1)
 else{
  const file=path==='/app.js'?'app.js':'index.html'
  if(!body.equals(readFileSync(new URL(file,import.meta.url))))throw Error('Content differs from this release: '+file)
 }
 return url.origin
}
for(const origin of origins){
 for(const path of ['/health','/','/app','/app.js']){
  try{console.log('OK',origin+path,'via',check(new URL(path,origin),path))}
  catch(e){
   console.error('FAIL',origin+path,e.message)
   process.exitCode=1
   break
  }
 }
}
