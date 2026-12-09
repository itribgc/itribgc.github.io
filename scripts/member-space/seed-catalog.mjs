import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {CATALOG} from '../../admin/member-space-next/catalog.mjs';
const quote=s=>"'"+s.replaceAll("'","''")+"'";
export const seedSQL=CATALOG.map(p=>`INSERT INTO products(id,name,slot,price,active) VALUES(${quote(p.id)},${quote(p.name)},${quote(p.slot)},${p.price},1) ON CONFLICT(id) DO UPDATE SET name=excluded.name,slot=excluded.slot,price=excluded.price,active=excluded.active;`).join('\n');
if(process.argv[1]===fileURLToPath(import.meta.url)){const output=process.argv[2];if(!output)throw Error('Provide an output SQL path; this script never connects to a database.');await writeFile(output,seedSQL+'\n');console.log(`Wrote ${CATALOG.length} products. No database was changed.`);}
