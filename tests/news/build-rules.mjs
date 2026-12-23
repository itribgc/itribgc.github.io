import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

// Regenerate privately from the verified live rules, without a copy in Pages.
const [from,to]=process.argv.slice(2);
assert(from&&to&&resolve(from)!==resolve(to),'usage: node build-rules.mjs existing.rules candidate.rules');
const previous=readFileSync(from,'utf8').replaceAll('\r\n','\n');
assert.equal(createHash('sha256').update(previous).digest('hex'),'1ba98cc60abc9c674206527788cb2cfadc2b7dbb0c37672eabf5ffb0a0a7c59d','review the new production baseline');
const fragment=readFileSync(new URL('activity.rules.fragment',import.meta.url),'utf8').trimEnd();
const mark='    match /clubNews/{id} {';
assert.equal(previous.split(mark).length,2);
writeFileSync(to,previous.replace(mark,()=>fragment+'\n'+mark));
