'use strict';
(() => {
 const art=document.querySelector('.community-illustration');
 const button=document.querySelector('.community-motion-toggle');
 if(!art||!button||!('IntersectionObserver' in window)||!window.matchMedia)return;
 const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
 let inView=false,paused=false;
 function sync(){const enabled=!preference.matches;art.classList.toggle('motion-ready',enabled);art.classList.toggle('motion-playing',enabled&&inView&&!document.hidden&&!paused);button.hidden=!enabled;button.textContent=paused?'Play animation':'Pause animation';button.setAttribute('aria-pressed',String(paused));}
 const observer=new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;sync();},{threshold:.15});observer.observe(art);button.addEventListener('click',()=>{paused=!paused;sync();});document.addEventListener('visibilitychange',sync);if(preference.addEventListener)preference.addEventListener('change',sync);else if(preference.addListener)preference.addListener(sync);sync();
})();
