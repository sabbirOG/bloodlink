"use strict";
/* Donation room beside the login and registration forms. The nurse walks in when
   an email is typed, and the bag fills while the password is typed. Loaded after app.js. */
(() => {
  const art = document.querySelector(".join-art"), form = document.querySelector("#register-form, #login-form");
  if (!art || !form) return;
  const group = art.querySelector(".group"), caption = art.querySelector(".caption"), pause = art.querySelector("button");
  const joining = form.id === "register-form", fields = form.elements;
  const captions = {
    donor: "Fill in your details, fill the bag.",
    requester: "Tell us who needs help.",
    organizer: "Bring your community together.",
  };
  const required = joining ? ["name", "email", "phone", "district", "password"] : ["email", "password"];
  // Ten characters fill the bag. That is the shortest password an account can have.
  const FULL = 10;
  let walk = 0, flow = 0, typed = 0;
  function update() {
    const email = fields.email.value.trim(), length = fields.password.value.length;
    const showing = fields.password.type === "text", full = length >= FULL;
    const complete = full && required.every((n) => fields[n].value.trim() && fields[n].validity.valid);

    const here = Boolean(email || length);
    if (here !== art.classList.contains("here")) {
      art.classList.toggle("here", here);
      art.classList.add("walking");
      clearTimeout(walk);
      walk = setTimeout(() => art.classList.remove("walking"), 1900);
    }
    art.style.setProperty("--fill", Math.min(1, length / FULL));
    if (length !== typed) {
      typed = length;
      art.classList.add("flowing");
      clearTimeout(flow);
      flow = setTimeout(() => art.classList.remove("flowing"), 900);
    }
    // Everyone closes their eyes while the password is visible.
    art.classList.toggle("complete", complete || showing);

    const label = joining && fields.role.value === "donor" ? fields.blood_group.value : "♥";
    if (group.textContent !== label) {
      group.textContent = label;
      group.classList.remove("swap");
      group.getBoundingClientRect(); // Lets the same animation run again.
      group.classList.add("swap");
    }
    const text = showing
      ? "Eyes closed. We’re not looking!"
      : complete
        ? joining ? "All set. Welcome to the network!" : "Ready when you are."
        : full
          ? "The bag is full. Check the other boxes."
          : length
            ? "Keep typing, the bag is filling."
            : email
              ? "Here comes the nurse!"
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
