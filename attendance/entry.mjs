import {watchAttendance} from './access.mjs';
const home=document.querySelector('#home-checkin');
let stop=()=>{};
firebase.auth().onAuthStateChanged(user=>{
  stop();home.hidden=true;
  stop=watchAttendance(firebase.firestore(),user,allowed=>{home.hidden=!allowed;});
});
