'use strict';
(() => {
 const stage=document.querySelector('.donation-stage');
 if(!stage||!('IntersectionObserver' in window)||!window.matchMedia)return;
 const preference=window.matchMedia('(prefers-reduced-motion: reduce)');let visible=false;
 function sync(){const enabled=!preference.matches;stage.classList.toggle('flow-enabled',enabled);stage.classList.toggle('flow-playing',enabled&&visible&&!document.hidden);}
 const observer=new IntersectionObserver(entries=>{visible=entries[entries.length-1].isIntersecting;sync();},{threshold:.1});observer.observe(stage);document.addEventListener('visibilitychange',sync);if(preference.addEventListener)preference.addEventListener('change',sync);else if(preference.addListener)preference.addListener(sync);sync();
})();
