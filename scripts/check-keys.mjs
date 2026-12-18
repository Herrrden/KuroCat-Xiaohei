// Simulate Windows scan-code mapping and both input paths without an OS hook.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {buildSync} from 'esbuild';
const code = buildSync({
  stdin: {contents: `
    export { resolveKeyByVk } from "./src/keyboardLayout";
    export { XhKeyboard, xhHit, xhCapId } from "./src/xiaoheiKeyboard";
    export { Xiaohei } from "./src/xiaohei";
  `, resolveDir: process.cwd()},
  format: 'iife', globalName: 'api', bundle: true, write: false,
}).outputFiles[0].text;
const {resolveKeyByVk, xhHit, xhCapId, Xiaohei} =
  vm.runInNewContext(code + '\napi', {navigator: {platform:'Win32'}});
const fixture = [
  ...Array.from({length:26}, (_,i) => [65+i, String.fromCharCode(97+i)]),
  [0xa0,'lshift'], [0xa1,'rshift'], [13,'enter'], [0x10d,'enter'],
  [32,'space'], [8,'bs'], [9,'tab'],
];
const base = {
  lookX:0, lookY:0, sleepAmount:0, blinkProgress:0, scruffAmount:0,
  leftTapTarget:0, rightTapTarget:0, petEnergy:0, privacyMode:false
};
let hits = 0;
for (const layout of ['65','98','108']) {
  for (const cat of [false,true]) {
    for (const moving of [false,true]) {
      const pet = new Xiaohei();
      pet.setActive(true);
      let now = 2000;
      const tick = age => pet.step({...base, xhNow:now, xhCat:cat, xhAge:age, xhMove:moving?0:10000});
      for (let n=0;n<32;n++,now+=12) tick(10000);
      for (const [vk, id] of fixture) {
        const spec = resolveKeyByVk(vk,layout);
        assert.ok(spec, layout+' / VK '+vk);
        assert.equal(xhCapId(spec.id),id);
        pet.keys.push(spec.id,now,cat);
        let reached = false;
        for (let age=0;age<252;age+=12,now+=12) {
          const z = tick(age);
          for (const tip of moving ? [z.armL,z.armR] : [z.stroke]) {
            if (tip.key?.id!==id || tip.depth < .97) continue;
            assert.equal(xhHit(tip.x, tip.y + 18, cat), id);
            assert.ok(moving ? z.arms>.99 && z.mix>.95 : z.reach>.96 && z.mix<.05);
            reached = true;
          }
        }
        assert.ok(reached, layout+' / '+id+' / '+(moving?'paw':'tail'));
        hits++;
      }
    }
  }
}
for (const id of ['p','q','space']) {
  const pet = new Xiaohei();
  pet.setActive(true);
  pet.keys.push(id,1000,true);
  for (let t=0;t<=1700;t+=10) {
    const z = pet.step({...base,xhNow:1000+t,xhCat:true,xhAge:t,
      xhMove:t<280?10000:Math.max(0,t-740),xhHeld:new Set(t<1360?[id]:[])});
    if(t===200 || t===1260) assert.ok(z.stroke.key?.id===id && z.stroke.depth>.95 && z.arms===0);
    if(t===660) assert.ok(z.mix>.95 && z.stroke.depth<.01 &&
      [z.armL,z.armR].some(arm=>arm.key?.id===id && arm.depth>.95));
    if(t===1670) assert.ok([z.stroke,z.armL,z.armR].every(tip=>tip.depth===0));
  }
}
console.log('Passed',hits,'Windows key contacts, 3 held-key round trips.');
