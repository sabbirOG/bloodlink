"use strict";
/* Donation room beside the login and registration forms. The bag fills while
   the password is typed. Loaded after app.js. */
(() => {
  const art = document.querySelector(".join-art"), form = document.querySelector("#register-form, #login-form");
  if (!art || !form) return;
  const group = art.querySelector(".group"), caption = art.querySelector(".caption");
  const joining = form.id === "register-form", fields = form.elements;
  const captions = {
    donor: "Fill in your details, fill the bag.",
    requester: "Tell us who needs help.",
    organizer: "Bring your community together.",
  };
  // Ten characters fill the bag. That is the shortest password an account can have.
  const FULL = 10;
  let flow = 0, typed = 0, thanking = false;
  function update() {
    if (thanking) return;
    const email = fields.email.value.trim(), length = fields.password.value.length;
    const showing = fields.password.type === "text", full = length >= FULL;
    const complete = full && form.checkValidity() && !form.querySelector('[aria-invalid="true"]');

    art.style.setProperty("--fill", Math.min(1, length / FULL));
    if (length !== typed) {
      typed = length;
      art.classList.add("flowing");
      clearTimeout(flow);
      flow = setTimeout(() => art.classList.remove("flowing"), 900);
    }
    // Everyone closes their eyes while the password is visible.
    art.classList.toggle("complete", complete || showing);

    const label = (joining && fields.role.value === "donor" && fields.blood_group.value) || "♥";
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
              ? joining ? "Nice to meet you!" : "Now your password."
              : joining ? captions[fields.role.value] : "Good to see you again.";
    if (caption.textContent !== text) caption.textContent = text;
  }
  for (const type of ["input", "change", "click", "submit"]) form.addEventListener(type, update);
  update();

  /* app.js calls this after a successful login or registration and waits before opening the next page. */
  window.campThanks = () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
    thanking = true;
    art.classList.add("complete", "thanking");
    caption.textContent = joining ? "Thank you for joining us!" : "Thank you for coming back!";
    return new Promise((resolve) => setTimeout(resolve, joining ? 1600 : 2700));
  };

  // On large screens the footer slides over the form. Bring a field back when the keyboard reaches it.
  document.querySelector(".auth-layout").addEventListener("focusin", (e) => {
    const field = e.target.getBoundingClientRect(), footer = document.querySelector("footer").getBoundingClientRect();
    if (field.bottom > footer.top && field.top < innerHeight) scrollBy(0, footer.top - field.bottom - 24);
  });

  // Stop scrolling once the end of the form is visible, so the footer slides over it.
  const main = document.querySelector(".auth-layout"), header = document.querySelector(".site-header");
  const stop = () => main.style.setProperty("--stop", Math.min(header.offsetHeight, innerHeight - main.offsetHeight) + "px");
  new ResizeObserver(stop).observe(main);
  addEventListener("resize", stop);
})();
