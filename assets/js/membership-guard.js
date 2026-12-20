(function(){
  const auth=firebase.auth(),db=firebase.firestore();
  let stop=()=>{};
  auth.onAuthStateChanged(user=>{
    stop();
    if(!user||user.isAnonymous)return;
    const access=db.collection('clubAccess').doc(user.uid);
    async function exit(reason){
      if(auth.currentUser?.uid!==user.uid)return;
      window.BGCAccessRevoked=true;
      window.BGCWatchfire?.cancel?.();
      stop();
      document.documentElement.style.visibility='hidden';
      try{await auth.signOut();}
      finally{location.replace('/login/?access='+reason);}
    }
    stop=access.onSnapshot({includeMetadataChanges:true},doc=>{
      if(doc.metadata.fromCache||doc.metadata.hasPendingWrites||auth.currentUser?.uid!==user.uid)return;
      if(doc.data()?.enabled===false)exit('disabled');
      else window.BGCWatchfire?.allowed?.(user.uid);
    },()=>exit('unavailable'));
  });
})();
