/* Theme helper only. All other data lives on the server (see js/api.js). */
const DB={theme(t){if(t){localStorage.setItem('devhelp_theme',t);document.documentElement.dataset.theme=t}return localStorage.getItem('devhelp_theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}};
document.documentElement.dataset.theme=DB.theme();
