// Run from the repository root after building the desktop target.
import {createHash} from 'node:crypto';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

import {copyLicenses} from './licenses.mjs';

const target=process.argv[2] || 'x86_64-pc-windows-msvc';
assert.match(target,/^x86_64-pc-windows-(gnu|msvc)$/);
const root=resolve('src-tauri','target',target,'release');
const name='KuroCat-Xiaohei';
const staging=mkdtempSync(join(tmpdir(),'kurocat-package-'));
const folder=join(staging,name);
mkdirSync(folder);
function checkPe(path,dll){
  const data=readFileSync(path);
  assert.equal(data.toString('ascii',0,2),'MZ');
  const nt=data.readUInt32LE(60);
  assert.equal(data.readUInt32LE(nt),0x4550);
  assert.equal(data.readUInt16LE(nt+4),0x8664,'expected AMD64');
  assert.equal(data.readUInt16LE(nt+24),0x20b,'expected PE32+');
  assert.equal(Boolean(data.readUInt16LE(nt+22)&0x2000),dll);
  if (!dll) {
    assert.equal(data.readUInt16LE(nt+24+68),2,'expected Windows GUI');
    assert.ok(data.includes('lxh-heixiu-tail-2d'),'missing embedded skin');
    assert.ok(data.includes('KuroCat-Xiaohei'),'missing independent app data directory');
  }
}
for (const [src,dest] of [
  ['KuroCat.exe',name+'.exe'],
  ...(target.endsWith('-gnu') ? [['WebView2Loader.dll','WebView2Loader.dll']] : []),
]){
  checkPe(join(root,src),src.endsWith('.dll'));
  copyFileSync(join(root,src),join(folder,dest));
}
copyLicenses(folder, [target]);
copyFileSync('docs/WINDOWS.txt',join(folder,'README.txt'));
if(process.env.LLVM_MINGW_LICENSE && target.endsWith('-gnu')){
  copyFileSync(process.env.LLVM_MINGW_LICENSE,join(folder,'licenses','LLVM-MinGW.txt'));
}
const out=resolve('release');
mkdirSync(out,{recursive:true});
const file=name+'-windows-x64.zip';
const temp=join(staging,file);
if(process.platform==='win32') execFileSync('tar.exe',['-a','-cf',temp,name],{cwd:staging});
else execFileSync('zip',['-q','-X','-r',temp,name],{cwd:staging,env:{...process.env,COPYFILE_DISABLE:'1'}});
copyFileSync(temp,join(out,file));
const hash=createHash('sha256').update(readFileSync(temp)).digest('hex');
writeFileSync(join(out,file+'.sha256'),hash+'  '+file+'\n');
console.log(hash,file);
