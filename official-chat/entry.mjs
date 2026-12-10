const entry=document.querySelector('#officialChatEntry');
firebase.auth().onAuthStateChanged(user=>{entry.hidden=!user||user.isAnonymous;});
