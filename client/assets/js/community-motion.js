'use strict';
(() => {
 const art=document.querySelector('.community-illustration');
 if(!art||!('IntersectionObserver' in window)||!window.matchMedia)return;
 const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
 let inView=false;
 function sync(){const enabled=!preference.matches;art.classList.toggle('motion-ready',enabled);art.classList.toggle('motion-playing',enabled&&inView&&!document.hidden);}
 const observer=new IntersectionObserver(entries=>{inView=entries[entries.length-1].isIntersecting;sync();},{threshold:.15});observer.observe(art);document.addEventListener('visibilitychange',sync);if(preference.addEventListener)preference.addEventListener('change',sync);else if(preference.addListener)preference.addListener(sync);sync();
})();
