'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const front = path.join(__dirname, '../frontend');
function open(values = new Map()) {
  const controls = { 'user-theme': {}, 'user-language': {} };
  const root = { dataset: {} };
  const page = {
    document: { documentElement: root, createTreeWalker: () => ({nextNode: () => false}),
      querySelectorAll: () => [], getElementById: id => controls[id] },
    NodeFilter: {SHOW_TEXT:4}, URL,
    location: {href:'https://example.test/frontend/profile.html', assign(url){ this.href=url; }},
    localStorage: {getItem:key=>values.get(key), setItem:(key,value)=>values.set(key,value)}
  };
  page.window=page;
  for (const name of ['user-preferences','user-strings','localize-page']) {
    vm.runInNewContext(fs.readFileSync(path.join(front,'assets/js',name+'.js'),'utf8'),page);
  }
  return { root, controls, page };
}
test('Preferences persist across documents and language changes preserve settings navigation',()=>{
  const values=new Map();
  const {root, controls, page}=open(values);
  assert.equal(root.lang,'th');
  assert.equal(root.dataset.userTheme,'light');
  controls['user-theme'].value='dark';
  controls['user-theme'].onchange();
  controls['user-language'].value='en';
  controls['user-language'].onchange();
  assert.equal(new URL(page.location.href).searchParams.get('action'),'settings');
  const next=open(values);
  assert.equal(next.root.lang,'en');
  assert.equal(next.root.dataset.userTheme,'dark');
  assert.equal(next.page.UniGoPreferences.t('ค้นหา'),'Search');
  assert.equal(next.page.UniGoPreferences.format(['',''], 'ค้นหา'),'ค้นหา');
  assert.equal(next.page.UniGoPreferences.t('uncatalogued label'),'uncatalogued label');
});
test('Every user page loads preferences before the body and includes the shared theme',()=>{
  for(const file of fs.readdirSync(front).filter(name=>name.endsWith('.html') && name!=='admin.html')){
    const html=fs.readFileSync(path.join(front,file),'utf8');
    assert.ok(html.indexOf('user-preferences.js')>0 && html.indexOf('user-preferences.js')<html.indexOf('<body'),file);
    assert.match(html,/user-theme\.css/);
    assert.match(html,/localize-page\.js/);
  }
});
