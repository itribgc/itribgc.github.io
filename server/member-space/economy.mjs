import {FREE_IDS,DEFAULT_LOOK,validateLook} from '../../admin/member-space-next/catalog.mjs';
export class ApiError extends Error{constructor(code,message,status=400){super(message);this.code=code;this.status=status;}}
export function requestId(value){if(typeof value!=='string'||!/^[A-Za-z0-9_-]{8,80}$/.test(value))throw new ApiError('BAD_REQUEST_ID','交易識別碼不正確。');return value;}
export class Economy{
 constructor(db){this.db=db;}
 async ensure(uid){await this.db.batch([this.db.prepare('INSERT OR IGNORE INTO wallets(uid) VALUES(?)').bind(uid),...FREE_IDS.map(id=>this.db.prepare("INSERT OR IGNORE INTO inventory(uid,item_id,acquired_at) SELECT ?,id,? FROM products WHERE id=? AND price=0 AND active=1").bind(uid,new Date().toISOString(),id)),this.db.prepare('INSERT OR IGNORE INTO profiles(uid,look_json) VALUES(?,?)').bind(uid,JSON.stringify(DEFAULT_LOOK))]);}
 async me(uid){const result=await this.db.batch([this.db.prepare("SELECT balance,revision,EXISTS(SELECT 1 FROM operations o WHERE o.uid=wallets.uid AND kind='opening') AS opening_applied FROM wallets WHERE uid=?").bind(uid),this.db.prepare('SELECT item_id FROM inventory WHERE uid=? ORDER BY item_id').bind(uid),this.db.prepare('SELECT look_json,revision FROM profiles WHERE uid=?').bind(uid),this.db.prepare('SELECT request_id,kind,item_id,amount,balance_after,created_at FROM ledger WHERE uid=? ORDER BY created_at DESC,request_id DESC LIMIT 50').bind(uid)]);if(!result[0].results[0])throw new ApiError('NO_WALLET','正式錢包尚未建立。',404);return {wallet:result[0].results[0],owned:result[1].results.map(r=>r.item_id),profile:{look:JSON.parse(result[2].results[0].look_json),revision:result[2].results[0].revision},transactions:result[3].results};}
 async receipt(uid,id){return this.db.prepare('SELECT request_id,kind,item_id,amount,balance_after,created_at FROM ledger WHERE uid=? AND request_id=?').bind(uid,id).first();}
 async purchase(uid,itemId,id,expectedPrice){
  requestId(id);
  if(typeof itemId!=='string'||itemId.length>100)throw new ApiError('BAD_PRODUCT','商品不正確。');
  const prior=await this.receipt(uid,id);
  if(prior){
   if(prior.kind!=='purchase'||prior.item_id!==itemId)throw new ApiError('REQUEST_CONFLICT','同一交易識別碼不能購買不同商品。',409);
   return {receipt:prior,replayed:true};
  }
  if(!Number.isSafeInteger(expectedPrice)||expectedPrice<0)throw new ApiError('BAD_QUOTE','商品報價不正確。');
  const product=await this.db.prepare('SELECT price,active FROM products WHERE id=?').bind(itemId).first();
  if(!product||!product.active)throw new ApiError('PRODUCT_UNAVAILABLE','商品目前無法購買。',404);
  if(product.price!==expectedPrice)throw new ApiError('PRICE_CHANGED','價格已變更，請重新確認。',409);
  try{
   const result=await this.db.prepare("INSERT INTO operations(uid,request_id,kind,item_id,delta,created_at) SELECT ?,?,'purchase',id,-price,? FROM products WHERE id=? AND price=? AND active=1 AND NOT EXISTS(SELECT 1 FROM operations WHERE uid=? AND request_id=?)").bind(uid,id,new Date().toISOString(),itemId,expectedPrice,uid,id).run();
   const receipt=await this.receipt(uid,id);
   if(!receipt)throw new ApiError('PRICE_CHANGED','商品價格或狀態已變更，請重新確認。',409);
   if(receipt.kind!=='purchase'||receipt.item_id!==itemId)throw new ApiError('REQUEST_CONFLICT','交易識別碼衝突。',409);
   return {receipt,replayed:result.meta.changes===0};
  }catch(e){
   if(e instanceof ApiError)throw e;
   for(const [code,message]of [['ALREADY_OWNED','這件商品已在背包中，沒有再次扣款。'],['INSUFFICIENT_FUNDS','守夜幣不足，沒有扣款。'],['PRODUCT_UNAVAILABLE','商品目前無法購買。'],['PRICE_CHANGED','價格已變更，請重新確認。']])if(String(e.message).includes(code))throw new ApiError(code,message,409);
   throw e;
  }
 }
 async opening(uid){const prior=await this.db.prepare("SELECT request_id FROM operations WHERE uid=? AND kind='opening'").bind(uid).first();if(prior)return {receipt:await this.receipt(uid,prior.request_id),replayed:true};const wallet=await this.db.prepare('SELECT balance FROM wallets WHERE uid=?').bind(uid).first();if(!wallet||wallet.balance>99999)throw new ApiError('OPENING_NOT_APPLICABLE','現有餘額不適用首次入帳。',409);await this.db.prepare("INSERT INTO operations(uid,request_id,kind,item_id,delta,created_at) SELECT ?,'opening-admin-v1','opening',NULL,99999-balance,? FROM wallets WHERE uid=? AND NOT EXISTS(SELECT 1 FROM operations WHERE uid=? AND kind='opening')").bind(uid,new Date().toISOString(),uid,uid).run();return {receipt:await this.receipt(uid,'opening-admin-v1'),replayed:false};}
 async save(uid,look,revision){if(!Number.isSafeInteger(revision)||revision<0)throw new ApiError('BAD_REVISION','外觀版本不正確。');const me=await this.me(uid);let clean;try{clean=validateLook(look,new Set(me.owned));}catch(e){throw new ApiError('INVALID_LOOK',e.message);}const result=await this.db.prepare('UPDATE profiles SET look_json=?,revision=revision+1 WHERE uid=? AND revision=?').bind(JSON.stringify(clean),uid,revision).run();if(!result.meta.changes)throw new ApiError('STALE_PROFILE','另一個頁面已更新外觀，請重新載入。',409);return {look:clean,revision:revision+1};}
}
