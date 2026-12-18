// Run from the repository root after building the desktop target.
import {createHash} from 'node:crypto';
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {homedir, tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const target=process.argv[2] || 'x86_64-pc-windows-msvc';
assert.match(target,/^x86_64-pc-windows-(gnu|msvc)$/);
const root=resolve('src-tauri','target',target,'release');
const name='KuroCat-Xiaohei';
const staging=mkdtempSync(join(tmpdir(),'kurocat-package-'));
const folder=join(staging,name);
mkdirSync(join(folder,'licenses'),{recursive:true});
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
for(const [src,dest] of [
  ['LICENSE','LICENSE.txt'],
  ['docs/WINDOWS.txt','README.txt'],
  ['src/assets/audio/piano/ATTRIBUTION.txt','licenses/Piano.txt'],
  ['src/assets/dafeiyu/LICENSE-MIT.txt','licenses/BigFish.txt'],
  ['node_modules/three/LICENSE','licenses/Three.txt'],
  ['node_modules/three-webgl1/LICENSE','licenses/Three-WebGL1.txt'],
  ['node_modules/@tauri-apps/api/LICENSE-MIT','licenses/Tauri-API.txt'],
]) copyFileSync(src,join(folder,dest));
const tree=execFileSync('cargo',['tree','--locked','--offline','--manifest-path','src-tauri/Cargo.toml','--target',target,'--edges','normal','--prefix','none','--format','{p}|{l}'],{encoding:'utf8'});
const source=join(process.env.CARGO_HOME||join(homedir(),'.cargo'),'registry','src');
const regs=readdirSync(source).map(n=>join(source,n));
const lines=new Set(tree.split(/\r?\n/).map(s=>s.replace(/ \(\*\)$/,'')));
let notices='Third-party Rust dependencies\n';
for(const line of [...lines].sort()){
  const match=line.match(/^([a-zA-Z0-9_-]+) v([^ |]+)\|(.*)$/);
  if(!match)continue;
  const [,id,version,license]=match;
  const pkg=regs.map(p=>join(p,id+'-'+version)).find(existsSync);
  notices+='\n--- '+id+' '+version+' | '+license+' | https://crates.io/crates/'+id+'/'+version+' ---\n';
  if(!pkg)continue;
  for(const file of readdirSync(pkg).filter(n=>/^(licen[sc]e|copying|notice)([.-](mit|apache(-2.0)?|bsd|isc|zlib))?(\.(md|txt))?$/i.test(n))){
    const text=readFileSync(join(pkg,file),'utf8');
    notices+=text.trim()+'\n';
  }
}
writeFileSync(join(folder,'licenses','Rust.txt'),notices);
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
