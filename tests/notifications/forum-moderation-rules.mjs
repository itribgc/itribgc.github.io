// Work only on a checked, private copy. Never write the complete rules into the site.
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
const [source,destination]=process.argv.slice(2);
const root=fileURLToPath(new URL('../../',import.meta.url));
assert(source&&destination,'Specify the live backup and a new candidate file outside the site');
const outside=relative(root,resolve(destination));
assert(isAbsolute(outside)||outside.startsWith('..'));
const rules=await readFile(source,'utf8');
const section='    match /comments/{commentId} {';
assert.equal(rules.split(section).length,2);
assert.match(rules,/function cabinAdmin\(\)/);
assert.match(rules,/function signed\(\)/);
assert.doesNotMatch(rules,/forumRemovalAdmin|forumCommentXp|function forum(Comment|Likes|Transfer)\(/);
assert.doesNotMatch(rules.split(section)[1].split('\n    }')[0],/allow (delete|write)/);
const addition=await readFile(new URL('forum-moderation.rules.fragment',import.meta.url),'utf8');
await writeFile(destination,rules.replace(section,()=>addition+'\n'+section),{flag:'wx'});
