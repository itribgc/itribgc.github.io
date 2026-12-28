function clear(){
  this.removeAttribute('data-missing-entry');
  this.removeAttribute('aria-invalid');
  this.removeEventListener('input',clear);
  this.removeEventListener('change',clear);
}

// Leave the editable content untouched, including the user's mention ranges.
export function markMissing(field){
  if(!field?.isConnected||field.disabled||!window.BGCEnrollment?.staff?.())return;
  const form=field.closest('.guide-editor')||field.closest('.press-editor');
  form?.querySelectorAll('[data-missing-entry]').forEach(el=>clear.call(el));
  field.setAttribute('aria-invalid','true');
  field.dataset.missingEntry='';
  field.addEventListener('input',clear);
  field.addEventListener('change',clear);
  field.focus({preventScroll:true});
  field.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
