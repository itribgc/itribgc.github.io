import {watchStaff} from '../officer-center/role.mjs';
const chat=document.querySelector('#officialChatEntry'),center=document.querySelector('#officerCenterEntry');
let unsubscribe=()=>{};
firebase.auth().onAuthStateChanged(user=>{
 unsubscribe();center.hidden=true;chat.hidden=!user||user.isAnonymous;
 unsubscribe=watchStaff(firebase.firestore(),user,allowed=>{center.hidden=!allowed;});
});
