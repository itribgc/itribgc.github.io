// Capture early on the dedicated installation page only.
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  window.bgcInstallPrompt = event;
});
window.addEventListener('appinstalled', () => { window.bgcInstallPrompt = null; });
