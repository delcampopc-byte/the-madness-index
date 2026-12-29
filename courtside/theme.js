'use strict';
// Apply the saved choice before the first view paints, even during an offline load.
const CourtsideTheme=(()=>{
  const key='mi-courtside', system=matchMedia('(prefers-color-scheme: dark)');
  let preference, draw;
  function read(){
    try{preference=localStorage.getItem(key)}catch{}
  }
  function apply(){
    const dark=preference==='dark'||(preference!=='light'&&system.matches);
    document.body.classList.toggle('dark',dark);
    document.documentElement.style.colorScheme=dark?'dark':'light';
    document.querySelector('meta[name="theme-color"]').content=dark?'#090f18':'#101a2b';
    draw?.(dark);
  }
  function toggle(){
    preference=document.body.classList.contains('dark')?'light':'dark';
    try{localStorage.setItem(key,preference)}catch{}
    apply();
  }
  read();
  apply();
  system.addEventListener('change',apply);
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null){read();apply()}});
  window.addEventListener('pageshow',e=>{if(e.persisted){read();apply()}});
  return {
    bind(button,icon){
      draw=dark=>{
        button.innerHTML=icon(dark?'sun':'moon');
        button.dataset.tip=dark?'Light mode':'Dark mode';
        button.setAttribute('aria-label','Switch to '+button.dataset.tip.toLowerCase());
      };
      button.addEventListener('click',toggle);
      apply();
    }
  };
})();
