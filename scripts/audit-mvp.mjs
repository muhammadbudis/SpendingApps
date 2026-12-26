import { readFileSync, existsSync } from 'node:fs';
import { requiredPlan } from '../js/config/edition.js';
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const origin = 'https://ragad.id';
const live = process.argv.includes('--live');
const warnings = [];
for (const name of ['landing','paket','privasi']) {
  const file = name + '.html';
  const response = live && await fetch(origin + '/' + file, {signal:AbortSignal.timeout(12000)});
  if (live && !response.ok) throw Error(file + ' HTTP ' + response.status);
  const html = live ? await response.text() : read(file);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  const links = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map(m => m[1]);
  console.log(file, live ? response.url : 'local', links.length, 'links/assets');
  for (const id of new Set(ids)) if (ids.indexOf(id) !== ids.lastIndexOf(id)) warnings.push(file+' duplicate #'+id);
  for (const link of new Set(links)) {
    if (link.startsWith('#') && !ids.includes(link.slice(1))) warnings.push(file+' missing '+link);
    if (!live && link.startsWith('./') && !existsSync(new URL('../'+link.split(/[?#]/)[0],import.meta.url)))
      warnings.push(file+' missing '+link);
  }
  if(name === 'privasi') continue;
  for(const key of ['canonical','og:url','og:image']) {
    const value = html.match(new RegExp('(?:rel|property)="'+key+'"[^>]+(?:href|content)="([^"]+)"'))?.[1];
    if(!value?.startsWith(origin+'/')) warnings.push(file+' '+key+' '+value);
  }
}
if (!live) {
  for (const route of ['reports','goals','summary','calendar','family','fitrah']) {
    console.log(route,'legacy:',requiredPlan(route,false)||'open','free:',requiredPlan(route,true)||'open');
  }
  console.log('Local version',JSON.parse(read('version.json')).version);
} else {
  for(const path of ['/','/?start=1','/?demo=1','/version.json','/sitemap.xml']) {
    const res = await fetch(origin+path,{signal:AbortSignal.timeout(12000)});
    console.log(path,res.status,path==='/version.json' ? (await res.json()).version : '');
    if(!res.ok) warnings.push(path+' HTTP '+res.status);
    else if(path!=='/version.json') await res.body?.cancel();
  }
}
for(const issue of warnings) console.warn('REVIEW',issue);
if(warnings.length && process.argv.includes('--strict')) process.exitCode=1;
