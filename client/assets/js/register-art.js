"use strict";
/* Donation room beside the login and registration forms. The bag fills as the
   form is completed. Loaded after app.js. */
(() => {
  const art = document.querySelector(".join-art"), form = document.querySelector("#register-form, #login-form");
  if (!art || !form) return;
  const flow = art.querySelector(".flow"), group = art.querySelector(".group"), caption = art.querySelector(".caption"), pause = art.querySelector("button");
  const joining = form.id === "register-form", fields = form.elements;
  const captions = {
    donor: "Fill in your details, fill the bag.",
    requester: "Tell us who needs help.",
    organizer: "Bring your community together.",
  };
  const required = joining ? ["name", "email", "phone", "district", "password"] : ["email", "password"];
  // Returning members have already helped, so their bag starts half full.
  const start = joining ? 0 : 0.5;
  let done = 0;
  const restart = (el, name) => {
    el.classList.remove(name);
    el.getBoundingClientRect(); // Lets the same animation run again.
    el.classList.add(name);
  };
  function update() {
    const count = required.filter((n) => fields[n].value.trim() && fields[n].validity.valid).length;
    art.style.setProperty("--fill", start + (1 - start) * (count / required.length));
    if (count > done) restart(flow, "go");
    done = count;
    const complete = count === required.length, showing = fields.password.type === "text";
    // Everyone closes their eyes while the password is visible.
    art.classList.toggle("complete", complete || showing);
    const label = joining && fields.role.value === "donor" ? fields.blood_group.value : "♥";
    if (group.textContent !== label) {
      group.textContent = label;
      restart(group, "swap");
    }
    const text = showing
      ? "Eyes closed. We’re not looking!"
      : complete
        ? joining ? "All set. Welcome to the network!" : "Ready when you are."
        : joining ? captions[fields.role.value] : "Good to see you again.";
    if (caption.textContent !== text) caption.textContent = text;
  }
  for (const type of ["input", "change", "click", "submit"]) form.addEventListener(type, update);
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
