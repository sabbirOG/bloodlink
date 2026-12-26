"use strict";
/* Pages anyone can use without an account. Loaded after app.js and uses its helpers. */
const publicDate = (v) =>
  new Date(v + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });

function publicList(url, card, empty) {
  const box = $("#public-list"), more = $("#public-more"), form = $("#public-filters");
  // The filters of the last search. "Show more" must not mix in text typed since then.
  let page = 1, latest = 0, chosen = [...new FormData(form)];
  async function load() {
    const turn = ++latest, first = page === 1;
    const p = new URLSearchParams({ page, limit: 9 });
    for (const [k, v] of chosen) if (v.trim()) p.set(k, v.trim());
    if (first) box.innerHTML = '<p class="loading" role="status">Loading…</p>';
    more.hidden = true;
    try {
      const r = await api(url + "?" + p);
      if (turn !== latest) return;
      const html = r.data.map(card).join("");
      if (first) box.innerHTML = html || '<div class="empty"><p class="empty-title">' + empty + "</p><p>Try another filter, or check again soon.</p></div>";
      else box.insertAdjacentHTML("beforeend", html);
      more.hidden = page >= r.pagination.pages;
    } catch (error) {
      if (turn !== latest) return;
      if (first) {
        box.innerHTML = '<div class="error-panel" role="alert"><p>' + esc(error.message) + '</p><button type="button" class="button secondary small">Try again</button></div>';
        $("button", box).addEventListener("click", load);
      }
      else {
        page--;
        more.hidden = false;
        toast(error.message, true);
      }
    }
  }
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    chosen = [...new FormData(form)];
    page = 1;
    load();
  });
  more.addEventListener("click", () => {
    page++;
    load();
  });
  load();
}

if (page === "camps")
  publicList(
    "/public/camps",
    (c) =>
      '<article class="card public-card"><p class="when">' + publicDate(c.date) + "</p><h2>" + esc(c.name) + "</h2><p>" + esc(c.venue) + ", " + esc(c.district) + "<br>" +
      esc(c.start_time.slice(0, 5)) + " to " + esc(c.end_time.slice(0, 5)) + "</p>" + (c.description ? '<p class="notes">' + esc(c.description) + "</p>" : "") +
      '<div class="foot"><span>' + (!c.slots ? "Booking opens soon" : c.places_left > 0 ? c.places_left + (c.places_left === 1 ? " place left" : " places left") : "No places left") + "</span>" +
      (c.places_left > 0 ? '<a class="button small" href="/pages/dashboard.html#camps">Log in to book</a>' : "") + "</div></article>",
    "No upcoming camps found.",
  );

if (page === "requests") {
  publicList(
    "/public/requests",
    (r) =>
      '<article class="card public-card request"><span class="blood">' + esc(r.blood_group) + "</span><div><h2>" + r.bags_needed + (r.bags_needed === 1 ? " bag" : " bags") +
      " needed in " + esc(r.district) + "</h2><p>" + badge(r.urgency) + " By " + publicDate(r.required_date) + "</p></div></article>",
    "No open requests found.",
  );
  const pick = $("#checker select"), result = $("#checker-result");
  const chips = (list) => '<span class="chips">' + list.map((g) => "<b>" + g + "</b>").join("") + "</span>";
  api("/public/compatibility")
    .then(({ data }) => {
      const show = () => {
        const g = pick.value;
        result.innerHTML =
          "<div><h3>" + g + " can give to</h3>" + chips(groups.filter((to) => data[to].includes(g))) + "</div><div><h3>" + g + " can receive from</h3>" + chips(groups.filter((from) => data[g].includes(from))) + "</div>";
      };
      pick.addEventListener("change", show);
      show();
    })
    .catch((error) => (result.textContent = error.message));
}
