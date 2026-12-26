"use strict";
/* The login form is on an ambulance. Its siren answers a failed login, and it drives off after a
   successful one. The same answer for a wrong password and an unknown email keeps account
   addresses private. Loaded after donation-room.js. */
(() => {
  const ambulance = document.querySelector(".ambulance"), form = document.querySelector("#login-form");
  if (!ambulance || !form) return;
  const caption = document.querySelector(".join-art .caption"), thanks = window.campThanks;
  let siren = 0, audio = null, sound = null;
  /* A soft two-tone siren made in the browser, so there is no sound file to load. */
  function hush() {
    if (!sound) return;
    const { volume, parts } = sound, now = audio.currentTime;
    sound = null;
    volume.gain.cancelScheduledValues(now);
    volume.gain.setTargetAtTime(0, now, .05);
    for (const part of parts) part.stop(now + .4);
  }
  function wail(seconds, leaving) {
    hush();
    if (!audio || audio.state === "closed") return;
    const now = audio.currentTime, volume = audio.createGain(), tone = audio.createOscillator(), sweep = audio.createOscillator(), depth = audio.createGain(), soft = audio.createBiquadFilter();
    tone.type = "triangle"; tone.frequency.value = 760;
    sweep.type = "sine"; sweep.frequency.value = 1.25; depth.gain.value = 190;
    soft.type = "lowpass"; soft.frequency.value = 1800;
    sweep.connect(depth).connect(tone.frequency);
    tone.connect(soft).connect(volume).connect(audio.destination);
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(.11, now + .12);
    // Driving away: the pitch drops and the sound fades with the ambulance.
    if (leaving) tone.frequency.linearRampToValueAtTime(610, now + seconds);
    volume.gain.setValueAtTime(.11, now + seconds * (leaving ? .45 : .85));
    volume.gain.linearRampToValueAtTime(0, now + seconds);
    for (const part of [tone, sweep]) { part.start(now); part.stop(now + seconds + .1); }
    sound = { volume, parts: [tone, sweep] };
  }
  const quiet = () => { clearTimeout(siren); hush(); ambulance.classList.remove("alarm"); };
  window.campAlarm = () => {
    quiet();
    ambulance.getBoundingClientRect(); // Lets the shake run again.
    ambulance.classList.add("alarm");
    caption.textContent = "That didn’t match. Please try again.";
    wail(4);
    siren = setTimeout(quiet, 4000);
  };
  window.campThanks = () => {
    const wait = thanks();
    if (wait) { quiet(); ambulance.classList.add("go"); wail(2.6, true); }
    return wait;
  };
  form.addEventListener("input", quiet);

  /* Clicking into the email starts the engine. It keeps running until the form is left empty. */
  const { email, password } = form.elements;
  let cranking = 0;
  email.addEventListener("focus", () => {
    if (ambulance.classList.contains("running")) return;
    ambulance.classList.add("running", "starting");
    cranking = setTimeout(() => ambulance.classList.remove("starting"), 1500);
  });
  form.addEventListener("focusout", (e) => {
    if (form.contains(e.relatedTarget) || email.value || password.value) return;
    clearTimeout(cranking);
    ambulance.classList.remove("running", "starting");
  });

  // Browsers only allow sound after the visitor clicks or presses a key.
  form.addEventListener("submit", () => {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio) audio ??= new Audio();
    audio?.resume();
  });
})();
