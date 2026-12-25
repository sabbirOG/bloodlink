'use strict';
(() => {
 const stage=document.querySelector('.donation-stage'),button=document.querySelector('.blood-flow-toggle');
 if(!stage||!button||!('IntersectionObserver' in window)||!window.matchMedia)return;
 const preference=window.matchMedia('(prefers-reduced-motion: reduce)');let visible=false,paused=false;
 function sync(){const enabled=!preference.matches;stage.classList.toggle('flow-enabled',enabled);stage.classList.toggle('flow-playing',enabled&&visible&&!document.hidden&&!paused);button.hidden=!enabled;button.textContent=paused?'Play animation':'Pause animation';button.setAttribute('aria-pressed',String(paused));}
 const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();},{threshold:.1});observer.observe(stage);button.addEventListener('click',()=>{paused=!paused;sync()});document.addEventListener('visibilitychange',sync);if(preference.addEventListener)preference.addEventListener('change',sync);else if(preference.addListener)preference.addListener(sync);sync();
})();
