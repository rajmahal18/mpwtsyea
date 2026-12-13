import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {THEME_BOOTSTRAP,THEME_KEY,squadColor} from '../src/lib/theme';
test('theme defaults to dark and accepts only light as saved override',()=>{
 for(const value of [null,'light','dark','invalid']){
  const root={dataset:{theme:'initial'}};
  vm.runInNewContext(THEME_BOOTSTRAP,{document:{documentElement:root},localStorage:{getItem:(key:string)=>{assert.equal(key,THEME_KEY);return value;}},window:{addEventListener:()=>{}}});
  assert.equal(root.dataset.theme,value==='light'?'light':'dark');
 }
});
test('theme bootstrap survives blocked storage',()=>{
 const root={dataset:{theme:'initial'}};
 vm.runInNewContext(THEME_BOOTSTRAP,{document:{documentElement:root},localStorage:{getItem:()=>{throw Error('blocked');}},window:{addEventListener:()=>{}}});
 assert.equal(root.dataset.theme,'dark');
});
test('theme updates when storage changes in another tab',()=>{
 const root={dataset:{theme:'initial'}};let preference='light';let listener:(e:{key:string|null})=>void=()=>{};
 vm.runInNewContext(THEME_BOOTSTRAP,{document:{documentElement:root},localStorage:{getItem:()=>preference},window:{addEventListener:(_event:string,fn:typeof listener)=>{listener=fn;}}});
 preference='dark';listener({key:THEME_KEY});assert.equal(root.dataset.theme,'dark');
 preference='light';listener({key:null});assert.equal(root.dataset.theme,'light');
});
test('squad color accepts six-digit hex only, with safe fallback',()=>{
 for(const value of ['#FACC15','#F97316','#9333EA','#DC2626','#2563EB','#EC4899','#A3FF12'])assert.equal(squadColor(value),value);
 for(const value of [null,undefined,'yellow','#123','red; background: url(x)'])assert.equal(squadColor(value),'#64748b');
});
