import {DatabaseSync} from 'node:sqlite';
export function sqliteD1(filename=':memory:'){
 const sqlite=new DatabaseSync(filename);sqlite.exec('PRAGMA foreign_keys=ON;');
 function statement(sql,args=[]){return {sql,args,bind(...values){return statement(sql,values);},async first(){return sqlite.prepare(sql).get(...args)||null;},async all(){return {results:sqlite.prepare(sql).all(...args),success:true,meta:{changes:0}};},async run(){const r=sqlite.prepare(sql).run(...args);return {results:[],success:true,meta:{changes:Number(r.changes)}};}};}
 return {sqlite,prepare:statement,async batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{const out=[];for(const s of statements){const isRows=/^\s*(SELECT|WITH)\b/i.test(s.sql);out.push(await (isRows?s.all():s.run()));}sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}},close(){sqlite.close();}};
}
