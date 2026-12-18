import {copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {homedir} from 'node:os';

// Include dependencies from both architectures for a universal app.
export function copyLicenses(folder, targets) {
  mkdirSync(join(folder,'licenses'),{recursive:true});
  for(const [src,dest] of [
    ['LICENSE','LICENSE.txt'],
    ['src/assets/audio/piano/ATTRIBUTION.txt','licenses/Piano.txt'],
    ['src/assets/dafeiyu/LICENSE-MIT.txt','licenses/BigFish.txt'],
    ['node_modules/three/LICENSE','licenses/Three.txt'],
    ['node_modules/three-webgl1/LICENSE','licenses/Three-WebGL1.txt'],
    ['node_modules/@tauri-apps/api/LICENSE-MIT','licenses/Tauri-API.txt'],
  ]) copyFileSync(src,join(folder,dest));
  const tree=targets.map(target=>execFileSync('cargo',['tree','--locked','--offline','--manifest-path','src-tauri/Cargo.toml','--target',target,'--edges','normal','--prefix','none','--format','{p}|{l}'],{encoding:'utf8'})).join('\n');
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
}
