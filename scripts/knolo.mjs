// Pin every tool to this checkout. No npx, shell, registry or user-level configs.
import { spawn, execFile } from 'node:child_process';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtemp, mkdir, writeFile, readFile, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { buildBox, exportBox } from '@knolo/box';
import { mountKnowledgeImageV5, verifyKnowledgeImageV5 } from '@knolo/core';

export const root = dirname(dirname(fileURLToPath(import.meta.url)));
const bin = (pkg, base) => join(root, 'node_modules', '@knolo', pkg, 'bin', base+'.mjs');
const run = promisify(execFile);
export const read = async file => JSON.parse(await readFile(file,'utf8'));
export const json = (file, obj) => writeFile(file, JSON.stringify(obj,null,2)+'\n', {flag:'wx'});
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export async function inScratch(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'deskrelay '));
  try { return await fn(dir); }
  finally { await rm(dir, {recursive:true, force:true, maxRetries:4, retryDelay:125}); }
}

function environment(cwd) {
  const env = { HOME:cwd, USERPROFILE:cwd, TMPDIR:cwd, TMP:cwd, TEMP:cwd };
  for (const k of ['SystemRoot','WINDIR','LANG','LC_ALL','PATH']) {
    if (process.env[k]) env[k]=process.env[k];
  }
  return { env, cwd, windowsHide:true };
}

export async function cli(cwd, ...args) {
  try {
    const {stdout} = await run(process.execPath, [bin('cli','knolo'),...args],
      {...environment(cwd),timeout:30000,maxBuffer:8*1024*1024});
    return stdout.trim();
  } catch (error) {
    throw Error('knolo '+args.slice(0,2).join(' ')+' failed: '+(error.stderr||error.message).trim());
  }
}

// Only the small explicit manifest enters Box. No filesystem discovery.
export async function build(home, files, dest, license='Apache-2.0') {
  const source = join(home,'cards');
  await mkdir(source,{recursive:true});
  for (const [name, text] of Object.entries(files)) {
    assert.match(name, /^[a-z][a-z0-9-]*\.md$/);
    await writeFile(join(source,name), text.replaceAll('\r\n','\n'), {flag:'wx'});
  }
  const config = {grokHome:home, output:join(home,'box'), agentId:'publisher',
    agents:['publisher'], autoRebuild:false, scopes: {
      files:{roots:[source]}, skills:{roots:[]}, memory:{roots:[]}, transcripts:{roots:[]}
    }};
  const pins=await buildBox(config);
  assert.deepEqual(Object.keys(pins.scopes),['files']);
  assert.deepEqual(pins.skipped,[]);
  const out=join(home,'export');
  await mkdir(out);
  const report=await exportBox({config,out,scopes:['files'],license});
  assert.equal(report.ok,true);
  assert.deepEqual(report.findings,[]);
  assert.deepEqual(report.overrides,[]);
  assert.equal(report.images.length,1);
  await mkdir(dest,{recursive:true});
  await copyFile(join(out,'files.v5'),join(dest,'pack.v5'));
  await copyFile(join(config.output,'policy.json'),join(dest,'policy.json'));
  const {sha256,stateRoot}=pins.scopes.files;
  await json(join(dest,'pin.json'),{sha256,stateRoot});
  return {sha256,stateRoot};
}

export async function checkedImage(image, pin) {
  const bytes=await readFile(image);
  assert.equal(digest(bytes),pin.sha256,'Wrong image bytes for the declared pin');
  verifyKnowledgeImageV5(bytes);
  const view=mountKnowledgeImageV5(bytes);
  assert.equal(view.stateRoot,pin.stateRoot,'Wrong state root for the declared pin');
  return view;
}

export async function mount(cwd, image, policy, pin) {
  await checkedImage(image,pin);
  const config=join(cwd,'knolo-mcp.json');
  const audit=join(cwd,'audit');
  await mkdir(audit);
  await cli(cwd,'mount','add','sha256:'+pin.sha256,'--config',config,'--policy',policy,
    '--path',image,'--id','desk','--agent','reviewer','--audit-dir',audit);
  return config;
}

// MCP over stdio. Only one small server per release. Reject stalled or truncated replies.
export async function withServer(cwd, config, fn) {
  const child=spawn(process.execPath,[bin('mcp','knolo-mcp'),'--config',config],{
    ...environment(cwd),stdio:['pipe','pipe','pipe']});
  let next=0, failure, stderr='';
  const waiting=new Map();
  const lines=createInterface({input:child.stdout,crlfDelay:Infinity});
  const closed=new Promise(resolve=>child.once('close',resolve));
  function abort(e) {
    failure=e;
    for (const task of waiting.values()) task.reject(e);
    waiting.clear();
  }
  child.stderr.on('data',b=>{stderr=(stderr+b).slice(-1200);});
  child.on('error',abort);
  child.stdin.on('error',abort);
  child.on('close',code=>abort(Error('MCP stopped ('+code+'): '+stderr)));
  lines.on('line',line=>{
    try {
      const msg=JSON.parse(line), entry=waiting.get(msg.id);
      if(!entry) return;
      waiting.delete(msg.id);
      if(msg.error) entry.reject(Error(msg.error.message));
      else entry.resolve(msg.result);
    } catch(e) {abort(e);}
  });
  const send=message=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...message})+'\n');
  async function request(method,params) {
    if(failure) throw failure;
    const id=++next;
    let alarm;
    try {
      return await new Promise((resolve,reject)=>{
        waiting.set(id,{resolve,reject});
        alarm=setTimeout(()=>reject(Error('Timeout: '+method)),25000);
        send({id,method,params});
      });
    } finally { clearTimeout(alarm); waiting.delete(id); }
  }
  async function call(name,args={}) {
    const result=await request('tools/call',{name,arguments:args});
    const body=result.content?.find(c=>c.type==='text')?.text;
    if(result.isError) throw Error(name+': '+body);
    return result.structuredContent??JSON.parse(body);
  }
  try {
    await request('initialize',{protocolVersion:'2025-11-25',capabilities:{},
      clientInfo:{name:'deskrelay',version:'1.0.0'}});
    send({method:'notifications/initialized',params:{}});
    return await fn(call);
  } finally {
    child.stdin.end();
    const timer=setTimeout(()=>child.kill(),1500);
    await closed;
    clearTimeout(timer);
    lines.close();
  }
}

export async function receipt(cwd,image,bundle) {
  const verify=JSON.parse(await cli(cwd,'receipt','verify',bundle,'--pack',image));
  const cite=JSON.parse(await cli(cwd,'receipt','cite',bundle,'--pack',image));
  return {verify,cite};
}
