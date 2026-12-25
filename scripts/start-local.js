// Start the local demo in the background without opening extra windows.
const fs=require('node:fs'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');require('dotenv').config({path:path.join(root,'.env'),quiet:true});
const port=Number(process.env.PORT||3000),url='http://localhost:'+port;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function healthy(){try{return (await fetch(url+'/api/health',{signal:AbortSignal.timeout(1500)})).ok;}catch{return false;}}
function launch(executable,args){const child=spawn(executable,args,{cwd:root,detached:true,stdio:'ignore',windowsHide:true});child.on('error',e=>console.error('Unable to start: '+e.message));child.unref();}
// pg_ctl runs in one hidden console that PostgreSQL's processes share. Starting postgres.exe detached opens a window per connection.
function startDatabase(bin,port){const data=process.env.LOCAL_PG_DATA;const result=spawnSync(path.join(bin,'pg_ctl.exe'),['start','-D',data,'-l',path.join(data,'server.log'),'-o','-p '+port+' -h 127.0.0.1','-w','-t','30'],{stdio:'ignore',windowsHide:true});if(result.error)throw result.error;if(result.status!==0)throw Error('PostgreSQL did not start. See '+path.join(data,'server.log'));}
(async()=>{
 if(await healthy()){console.log('BloodLink is running: '+url);return;}
 if(process.env.LOCAL_PG_DATA){
  const {Pool}=require('pg');const pool=new Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:1500});let ready=false;
  try{await pool.query('SELECT 1');ready=true;}catch{}finally{await pool.end();}
  if(!ready){const bin=process.env.LOCAL_PG_BIN;if(!bin||!fs.existsSync(path.join(bin,'postgres.exe')))throw Error('Set LOCAL_PG_BIN to your PostgreSQL bin folder.');const db=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(db.hostname))throw Error('LOCAL_PG_DATA is only supported for a local database.');startDatabase(bin,db.port||'5432');}
 }
 let listening=false;try{await fetch(url,{signal:AbortSignal.timeout(1500)});listening=true;}catch{}
 if(!listening)launch(process.execPath,[path.join(root,'server/src/server.js')]);
 for(let i=0;i<15;i++){if(await healthy()){console.log('BloodLink is ready: '+url);return;}await delay(500);}
 throw Error('Could not start BloodLink. Check .env and make sure PostgreSQL is running.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
