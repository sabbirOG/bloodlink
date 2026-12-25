"use strict";
/* Fills the bag as the registration form is completed. Loaded after app.js. */
(() => {
  const art = document.querySelector(".join-art"), form = document.querySelector("#register-form");
  if (!art || !form) return;
  const flow = art.querySelector(".flow"), group = art.querySelector(".group"), caption = art.querySelector(".caption"), pause = art.querySelector("button");
  const captions = {
    donor: "Fill in your details, fill the bag.",
    requester: "Tell us who needs help.",
    organizer: "Bring your community together.",
  };
  const required = ["name", "email", "phone", "district", "password"];
  let done = 0;
  const restart = (el, name) => {
    el.classList.remove(name);
    el.getBoundingClientRect(); // Lets the same animation run again.
    el.classList.add(name);
  };
  function update() {
    const fields = form.elements, count = required.filter((n) => fields[n].value.trim() && fields[n].validity.valid).length;
    art.style.setProperty("--fill", count / required.length);
    if (count > done) restart(flow, "go");
    done = count;
    const complete = count === required.length;
    art.classList.toggle("complete", complete);
    const label = fields.role.value === "donor" ? fields.blood_group.value : "♥";
    if (group.textContent !== label) {
      group.textContent = label;
      restart(group, "swap");
    }
    const text = complete ? "All set. Welcome to the network!" : captions[fields.role.value];
    if (caption.textContent !== text) caption.textContent = text;
  }
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  pause.addEventListener("click", () => {
    const paused = art.classList.toggle("paused");
    pause.textContent = paused ? "Play animation" : "Pause animation";
  });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sync = () => (pause.hidden = reduced.matches);
  reduced.addEventListener("change", sync);
  sync();
  update();
})();
