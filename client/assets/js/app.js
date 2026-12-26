"use strict";
let user = null,
  navigation = 0,
  current = "overview",
  query = { page: 1 },
  detail = {},
  opening = 0;
const $ = (s, r = document) => r.querySelector(s),
  esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const title = (s) =>
    String(s)
      .replaceAll("_", " ")
      .replace(/(^|[\s-])[a-z]/g, (c) => c.toUpperCase());
/* Dates follow the calendar in Bangladesh, like the server, wherever the visitor's device is. */
const zone = "Asia/Dhaka",
  clock = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, dateStyle: "short", timeStyle: "short" }),
  day = () => clock.format(new Date()).slice(0, 10),
  timeNow = () => clock.format(new Date()).slice(11, 16);
/* Takes a calendar date ("2026-12-26") or a moment ("2026-12-25T20:10:00Z"). */
function date(v) {
  if (!v) return "Never";
  const plain = /^\d{4}-\d{2}-\d{2}$/.test(v);
  return new Date(plain ? v + "T00:00:00Z" : v).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: plain ? "UTC" : zone,
  }).replaceAll(" ", "\u00a0"); // Keeps a date on one line in narrow columns.
}
const groups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
// Suggested while typing. The server accepts the same names (server/src/utils/districts.js).
const districts = [
  "Bagerhat", "Bandarban", "Barguna", "Barishal", "Bhola", "Bogura", "Brahmanbaria", "Chandpur",
  "Chapainawabganj", "Chattogram", "Chuadanga", "Cox's Bazar", "Cumilla", "Dhaka", "Dinajpur", "Faridpur",
  "Feni", "Gaibandha", "Gazipur", "Gopalganj", "Habiganj", "Jamalpur", "Jashore", "Jhalokathi",
  "Jhenaidah", "Joypurhat", "Khagrachhari", "Khulna", "Kishoreganj", "Kurigram", "Kushtia", "Lakshmipur",
  "Lalmonirhat", "Madaripur", "Magura", "Manikganj", "Meherpur", "Moulvibazar", "Munshiganj", "Mymensingh",
  "Naogaon", "Narail", "Narayanganj", "Narsingdi", "Natore", "Netrokona", "Nilphamari", "Noakhali",
  "Pabna", "Panchagarh", "Patuakhali", "Pirojpur", "Rajbari", "Rajshahi", "Rangamati", "Rangpur",
  "Satkhira", "Shariatpur", "Sherpur", "Sirajganj", "Sunamganj", "Sylhet", "Tangail", "Thakurgaon",
];
const badge = (s) =>
  '<span class="badge ' + esc(s) + '">' + esc(title(s)) + "</span>";
const btn = (text, action, id = "", extra = "", style = "secondary small") =>
  '<button class="button ' +
  style +
  '" data-action="' +
  action +
  '" data-id="' +
  esc(id) +
  '" ' +
  extra +
  ">" +
  text +
  "</button>";
/* Only a hint that this browser may be logged in, so visitors do not cause a needless request.
   The session itself is an HttpOnly cookie that scripts cannot read. */
const signedIn = {
  set(on) {
    try {
      if (on) localStorage.setItem("bloodlink-signed-in", "1");
      else localStorage.removeItem("bloodlink-signed-in");
    } catch {} // Storage can be switched off; logging in works without it.
  },
  get() {
    try {
      return localStorage.getItem("bloodlink-signed-in") === "1";
    } catch {
      return false;
    }
  },
};
function toast(text, error = false) {
  const t = $("#toast");
  t.textContent = text;
  t.className = (error ? "error " : "") + "visible";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.className = ""), 5000);
  // An open dialog covers the page, so the message has to be shown inside it.
  const dialog = $("#modal");
  (dialog?.open ? dialog : document.body).append(t);
}
async function api(url, method = "GET", data) {
  const r = await fetch("/api" + url, {
    method,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => {
    throw Error("BloodLink cannot be reached. Check your internet connection and try again.");
  });
  const b = await r
    .json()
    .catch(() => ({ error: { message: "Something went wrong. Please try again." } }));
  if (!r.ok) {
    if (r.status === 401 && user) {
      signedIn.set(false);
      location.replace(loginPath(current, "expired"));
    }
    const details = (b.error?.details || []).map(
      (d) => (d.field ? title(d.field) + ": " : "") + d.message.replace(/\.?$/, "."),
    );
    throw Object.assign(Error(details.join(" ") || b.error?.message), {
      status: r.status,
      fields: b.error?.details || [],
    });
  }
  return b;
}
const field = (n, t, type = "text", v = "", required = true, attrs = "") =>
  "<label>" +
  t +
  '<input name="' +
  n +
  '" type="' +
  type +
  '" value="' +
  esc(v) +
  '" ' +
  (required ? "required" : "") +
  " " +
  (limits[n] || "") +
  " " +
  attrs +
  "></label>";
// The same limits the server checks, so a problem shows before anything is sent.
const limits = {
  name: 'minlength="2" maxlength="120"',
  patient_name: 'minlength="2" maxlength="120" autocomplete="off"',
  hospital_name: 'minlength="2" maxlength="160"',
  hospital_address: 'minlength="2" maxlength="300"',
  venue: 'minlength="2" maxlength="240"',
  district: 'maxlength="80" list="districts" autocomplete="off"',
  phone: 'maxlength="20" placeholder="01712345678"',
  contact_phone: 'maxlength="20" placeholder="01712345678"',
};
/* The browser offers the district names while the visitor types. */
function districtList() {
  if ($("#districts")) return;
  const options = document.createElement("datalist");
  options.id = "districts";
  options.innerHTML = districts.map((d) => '<option value="' + esc(d) + '">').join("");
  document.body.append(options);
  for (const input of document.querySelectorAll('input[name="district"]')) {
    input.setAttribute("list", "districts");
    input.autocomplete = "off";
  }
}
const select = (n, t, options, v) =>
  "<label>" +
  t +
  '<select name="' +
  n +
  '">' +
  options
    .map(
      (o) =>
        '<option value="' +
        esc(o) +
        '" ' +
        (o === v ? "selected" : "") +
        ">" +
        esc(title(o)) +
        "</option>",
    )
    .join("") +
  "</select></label>";
const form = (kind, html, id = "") =>
  '<form data-form="' +
  kind +
  '" data-id="' +
  esc(id) +
  '">' +
  html +
  '<div class="form-error" role="alert"></div><button class="button">Save changes →</button></form>';
function modal(t, html) {
  const dialog = $("#modal"), heading = $("#modal-title"), changed = !dialog.open || heading.textContent !== t;
  heading.textContent = t;
  $("#modal-body").innerHTML = '<div class="form-error" role="alert" hidden></div>' + html;
  if (!dialog.open) dialog.showModal();
  if (!changed) return;
  dialog.scrollTop = 0;
  // Start in the first field of a form (not on phones, where the keyboard would cover it).
  const first = $("#modal-body form :is(input, select, textarea)");
  (first && matchMedia("(pointer: fine)").matches ? first : heading).focus({ preventScroll: true });
}
const emptyBox = (name, text, action = "") =>
  '<div class="empty"><p class="empty-title">' + name + "</p><p>" + text + "</p>" + action + "</div>";
function table(head, rows, empty = "") {
  return rows.length
    ? '<div class="table-wrap"><table role="table"><thead><tr role="row">' +
        head.map((h) => '<th scope="col">' + esc(h) + "</th>").join("") +
        "</tr></thead><tbody>" +
        rows
          .map(
            (row) =>
              '<tr role="row">' + row.map((v, i) => '<td role="cell" data-label="' + esc(head[i] || "") + '">' + v + "</td>").join("") + "</tr>",
          )
          .join("") +
        "</tbody></table></div>"
    : empty || emptyBox("Nothing here yet.", "Records will appear here as your community gets involved.");
}
function pager(p, action = "page", extra = "") {
  return (
    '<div class="pagination"><span>' +
    p.total +
    (p.total === 1 ? " record" : " records") +
    " · Page " +
    p.page +
    " / " +
    Math.max(1, p.pages) +
    "</span>" +
    btn(
      "← Previous",
      action,
      "",
      'data-page="' +
        (p.page - 1) +
        '" ' +
        extra +
        (p.page <= 1 ? " disabled" : ""),
    ) +
    btn(
      "Next →",
      action,
      "",
      'data-page="' +
        (p.page + 1) +
        '" ' +
        extra +
        (p.page >= p.pages ? " disabled" : ""),
    ) +
    "</div>"
  );
}
const details = (v, keys) =>
  '<dl class="details">' +
  keys
    .map(
      (k) =>
        "<div><dt>" +
        esc(title(k)) +
        "</dt><dd>" +
        esc(!v[k] && v[k] !== 0 ? "—" : /date$/.test(k) ? date(v[k]) : /_time$/.test(k) ? v[k].slice(0, 5) : v[k]) +
        "</dd></div>",
    )
    .join("") +
  "</dl>";
const tabs = {
  donor: [
    ["overview", "Overview"],
    ["matching", "Matching requests"],
    ["responses", "My responses"],
    ["history", "Donation history"],
    ["camps", "Donation camps"],
    ["bookings", "My bookings"],
    ["profile", "My profile"],
  ],
  requester: [
    ["overview", "Overview"],
    ["requests", "My blood requests"],
    ["camps", "Donation camps"],
    ["profile", "My profile"],
  ],
  organizer: [
    ["overview", "Overview"],
    ["camps", "My donation camps"],
    ["profile", "My profile"],
  ],
  admin: [
    ["overview", "Overview"],
    ["requests", "Blood requests"],
    ["users", "Users"],
    ["donors", "Donors"],
    ["camps", "Camps & bookings"],
    ["history", "Donation records"],
    ["reports", "Reports"],
    ["profile", "My profile"],
  ],
};
function nav() {
  $("#user-label").textContent = user.name + " · " + title(user.role);
  if (user.role === "admin") {
    adminNav();
    return mobileNav();
  }
  $("#dashboard-nav").innerHTML = tabs[user.role]
    .map(
      ([id, t], i) =>
        '<button data-action="nav" data-id="' +
        id +
        '"' +
        (current === id ? ' class="active" aria-current="page"' : '') +
        '>' +
        String(i + 1).padStart(2, "0") +
        " &nbsp; " +
        t +
        "</button>",
    )
    .join("");
  mobileNav();
}

// Mobile navigation uses the same role permissions and actions as the desktop sidebar.
function mobileNav() {
  let bar = $('#mobile-nav');
  if (!bar) { bar = document.createElement('nav'); bar.id = 'mobile-nav'; bar.setAttribute('aria-label', 'Mobile workspace navigation'); document.body.append(bar); }
  const items = tabs[user.role], visible = items.length > 4 ? items.slice(0, 3) : items;
  const names = {overview:'Home',matching:'Requests',requests:'Requests',camps:'Camps',history:'History',profile:'Profile',users:'Users'};
  const paths = {overview:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',matching:'M5 4h14v17H5zM9 2v4m6-4v4M8 11h8m-8 4h5',requests:'M5 4h14v17H5zM9 2v4m6-4v4M8 11h8m-8 4h5',camps:'M3 6h18v15H3zM7 3v6m10-6v6M3 11h18',profile:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2',users:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2',history:'M4 4v6h6M4 10a8 8 0 1 1 0 5m8-8v5l3 2'};
  const icon = id => '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[id] || paths.matching)+'"/></svg>';
  bar.innerHTML = visible.map(([id,t]) => '<button data-action="nav" data-id="'+id+'" '+(current===id?'aria-current="page"':'')+'>'+icon(id)+'<span>'+(names[id] || t)+'</span></button>').join('') + (items.length>4?'<button data-action="mobile-more" '+(!visible.some(([id])=>id===current)?'aria-current="page"':'')+'><svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg><span>More</span></button>':'');
}

const heading = (t, s, a = "") =>
  '<div class="page-heading"><div><div class="eyebrow">' +
  user.role.toUpperCase() +
  " WORKSPACE</div><h1>" +
  esc(t) +
  "</h1><p>" +
  esc(s) +
  '</p></div><div class="actions">' +
  a +
  "</div></div>";
function knownSection(value) {
  return Object.values(tabs).some(items => items.some(([id]) => id === value));
}
function loginPath(section, reason = "") {
  const p = new URLSearchParams();
  if (knownSection(section) && section !== "overview") p.set("next", section);
  if (reason) p.set(reason, "1");
  return "/pages/login.html" + (p.size ? "?" + p : "");
}
function currentSection() {
  const section = location.hash.slice(1);
  return tabs[user.role].some(([id]) => id === section) ? section : "overview";
}
/* focus: where the keyboard continues after the page has been redrawn. */
async function go(view, reset = true, push = false, focus = "#workspace") {
  const request = ++navigation;
  current = view;
  if (reset) query = { page: 1 };
  // Filters and page number are kept in the history, so Back and Reload return to the same list.
  const target = location.pathname + (view === "overview" ? "" : "#" + view);
  if (push && location.pathname + location.search + location.hash !== target) history.pushState({ query }, "", target);
  else history.replaceState({ query }, "", target);
  document.title = tabs[user.role].find(([id]) => id === view)[1] + " | BloodLink";
  nav();
  $("#workspace").innerHTML =
    '<p class="loading" role="status">Loading ' + esc(title(view)) + "…</p>";
  try {
    if (view === "overview")
      await (user.role === "admin" ? adminOverview(request) : overview(request));
    else if (view === "profile") await profile(request);
    else if (view === "reports") await adminReports(request);
    else await listing(request);
  } catch (e) {
    if (request !== navigation) return;
    $("#workspace").innerHTML =
      '<div class="error-panel" role="alert"><p>' + esc(e.message) + "</p>" +
      '<div class="actions">' + btn("Try again", "retry") + (filtered() ? btn("Clear filters", "clear-filters") : "") + "</div></div>";
  }
  if (request === navigation && focus && !$("#modal").open) $(focus)?.focus({ preventScroll: true });
}
const filtered = () => Object.entries(query).some(([k, v]) => k !== "page" && v);
async function overview(request) {
  const [stats, me] = await Promise.all([api("/dashboard"), api("/auth/me")]);
  if (request !== navigation) return;
  user = me.data;
  nav();
  let html =
    heading(
      "Welcome back, " + user.name + ".",
      "Here’s what’s happening in your network today.",
    ) +
    '<div class="stats">' +
    Object.entries(stats.data)
      .map(
        ([k, v]) =>
          '<div class="stat"><span>' +
          esc(title(k)) +
          "</span><strong>" +
          esc(v) +
          "</strong></div>",
      )
      .join("") +
    "</div>";
  if (user.role === "donor")
    html +=
      '<section class="eligibility-panel"><div><h2 class="card-title">' +
      badge(user.eligible ? "eligible" : "ineligible") +
      " Your donation readiness</h2><p>" +
      esc(user.message) +
      "</p><p>Last donation: " +
      date(user.last_donation_date) +
      " · Blood group: " +
      esc(user.blood_group) +
      '</p></div><label><input id="availability" type="checkbox" ' +
      (user.available ? "checked" : "") +
      '> Available to donate</label></section><div class="notice">Eligibility and red-cell matching are preliminary. Medical professionals must screen donors and confirm compatibility. Availability is separate from eligibility.</div>';
  const target =
    user.role === "donor"
      ? "matching"
      : user.role === "organizer"
        ? "camps"
        : "requests";
  html +=
    '<div class="grid two"><article class="card"><div class="feature-icon">♥</div><h2 class="card-title">Your next connection starts here.</h2><p class="helper">Explore your community, coordinate donation opportunities, and keep an accurate record of every completed donation.</p>' +
    btn("Open " + tabs[user.role].find(([id]) => id === target)[1].toLowerCase() + " →", "nav", target, "", "") +
    '</article><article class="card"><h2 class="card-title">Clear records. Thoughtful care.</h2><p class="helper">An accepted response or camp booking does not count as a donation. Record actual donations only after they take place.</p>' +
    btn("View your profile →", "nav", "profile") +
    "</article></div>";
  $("#workspace").innerHTML = html;
}
async function profile(request) {
  const me = await api("/users/me");
  if (request !== navigation) return;
  user = me.data;
  nav();
  $("#workspace").innerHTML =
    heading("Your profile", "Keep your contact information up to date.") +
    '<div class="grid two"><section class="card"><h2 class="card-title">Personal information</h2>' +
    form(
      "profile",
      field("name", "Name", "text", user.name, true, 'autocomplete="name"') +
        field("phone", "Phone", "tel", user.phone, true, 'autocomplete="tel"') +
        field("district", "District", "text", user.district),
    ) +
    '<p class="helper">Email: ' +
    esc(user.email) +
    " · Role: " +
    title(user.role) +
    "</p>" +
    (user.role === "donor"
      ? '<p class="helper">Blood group: ' +
        esc(user.blood_group) +
        " · Last donation: " +
        date(user.last_donation_date) +
        '</p><p class="helper">Confirmed donations update your donation date automatically. Contact the administrator for record correction.</p>'
      : "") +
    '</section><section class="card"><h2 class="card-title">Change password</h2>' +
    form(
      "password",
      field(
        "current_password",
        "Current password",
        "password",
        "",
        true,
        'autocomplete="current-password"',
      ) +
        field(
          "new_password",
          "New password",
          "password",
          "",
          true,
          'minlength="10" maxlength="72" autocomplete="new-password"',
        ),
    ) +
    '<p class="helper">Changing your password logs out all existing sessions.</p></section></div>';
  passwordToggles($("#workspace"));
}
function config() {
  return {
    matching: {
      url: "/donors/me/matching-requests",
      name: "Someone nearby needs you.",
      sub: "Compatible, eligible, available, and in your district.",
    },
    responses: {
      url: "/donors/me/responses",
      name: "Your donor responses",
      sub: "Track your commitments and request progress.",
    },
    requests: {
      url: user.role === "admin" ? "/admin/requests" : "/requests",
      name: user.role === "admin" ? "Blood requests" : "Your blood requests",
      sub: "Coordinate requests from first connection to completed donation.",
      mine: user.role !== "admin",
      create: user.role === "requester" ? "request" : "",
    },
    camps: {
      url: "/camps",
      name:
        user.role === "organizer" ? "Your donation camps" : "Donation camps",
      sub: "Community events, coordinated with care.",
      mine: user.role === "organizer",
      create: user.role === "organizer" ? "camp" : "",
    },
    bookings: {
      url: "/bookings/me",
      name: "Your camp bookings",
      sub: "Your upcoming visits and attendance history.",
    },
    history: {
      url:
        user.role === "admin"
          ? "/admin/reports/donations"
          : "/donors/me/donations",
      name: "Donation records",
      sub: "Actual, confirmed donations with traceable sources.",
    },
    users: {
      url: "/admin/users",
      name: "Users",
      sub: "Create accounts, update details and control access.",
      create: "user",
    },
    donors: {
      url: "/donors",
      name: "Donors",
      sub: "Eligibility follows the required waiting period after each donation.",
    },
  }[current];
}
function toolbar() {
  if (user.role === "admin") return adminToolbar();
  const hint = { matching: "Search by hospital", requests: "Search patient or hospital", camps: "Search camp or venue" }[current];
  let h = '<form id="filters" class="toolbar">';
  if (["matching", "requests", "camps"].includes(current))
    h +=
      '<input type="search" name="q" maxlength="120" aria-label="' + hint + '" placeholder="' + hint + '" value="' +
      esc(query.q) +
      '">';
  if (["requests", "camps", "history"].includes(current))
    h +=
      '<input name="district" list="districts" maxlength="80" aria-label="District" placeholder="District" value="' +
      esc(query.district) +
      '">';
  if (["requests", "history"].includes(current))
    h +=
      '<select name="blood_group" aria-label="Blood group"><option value="">All blood groups</option>' +
      groups
        .map(
          (g) =>
            "<option " +
            (g === query.blood_group ? "selected" : "") +
            ">" +
            g +
            "</option>",
        )
        .join("") +
      "</select>";
  if (current === "camps")
    h +=
      '<input name="date" type="date" aria-label="Camp date" value="' +
      esc(query.date) +
      '">';
  if (current === "requests")
    h +=
      '<select name="status" aria-label="Status"><option value="">All statuses</option>' +
      ["pending", "verified", "in_progress", "completed", "closed", "rejected"]
        .map(
          (s) =>
            '<option value="' +
            s +
            '" ' +
            (s === query.status ? "selected" : "") +
            ">" +
            title(s) +
            "</option>",
        )
        .join("") +
      "</select>";
  return (
    h +
    '<button class="button secondary">Search</button>' +
    (filtered() ? btn("Clear filters", "clear-filters", "", 'type="button"', "text") : "") +
    "</form>"
  );
}
async function listing(request) {
  const c = config(),
    p = new URLSearchParams({ limit: 12 });
  for (const [k, v] of Object.entries(query)) if (v) p.set(k, v);
  if (c.mine) p.set("mine", "true");
  if (current === "camps" && user.role === "donor") p.set("status", "upcoming");
  const [r, me] = await Promise.all([
    api(c.url + "?" + p),
    // Why there are no matches depends on the donor's latest date and availability.
    current === "matching" ? api("/auth/me") : null,
  ]);
  if (request !== navigation) return;
  if (me) user = me.data;
  if (!r.data.length && query.page > 1 && r.pagination.total) {
    // The last record of the last page is gone, so show the page before it.
    query.page = Math.max(1, r.pagination.pages);
    history.replaceState({ query }, "");
    return listing(request);
  }
  $("#workspace").innerHTML =
    heading(
      c.name,
      c.sub,
      c.create
        ? btn("＋ Create " + c.create, "new-" + c.create, "", "", "")
        : "",
    ) +
    (!["responses", "bookings"].includes(current) ? toolbar() : "") +
    rowsTable(r.data) +
    pager(r.pagination);
}
function emptyList() {
  if (filtered())
    return emptyBox("No results for these filters.", "Try a different search, or clear the filters.", btn("Clear filters", "clear-filters"));
  if (current === "matching" && !user.available)
    return emptyBox("You are not available to donate.", "Turn on “Available to donate” in your overview to see requests you match.", btn("Open overview", "nav", "overview"));
  if (current === "matching" && !user.eligible)
    return emptyBox("You are still in the waiting period.", esc(user.message) + " Your next possible date is " + date(user.next_eligible_date) + ".");
  if (current === "matching")
    return emptyBox("No matching requests in " + esc(user.district) + " right now.", "New requests appear here when someone in your district needs your blood group.");
  return "";
}
function rowsTable(rows) {
  const adminTable = user.role === "admin" && adminRows(rows);
  if (adminTable) return adminTable;
  if (["matching", "requests"].includes(current))
    return table(
      [
        current === "matching" ? "Hospital" : "Patient / Hospital",
        "Group",
        "District",
        "Required",
        "Progress",
        "Status",
        "",
      ],
      rows.map((r) => [
        current === "matching" ? esc(r.hospital_name) : esc(r.patient_name) + "<small>" + esc(r.hospital_name) + "</small>",
        '<span class="blood">' + esc(r.blood_group) + "</span>",
        esc(r.district),
        date(r.required_date),
        r.fulfilled_bags + "\u00a0/\u00a0" + r.bags + "\u00a0bags",
        '<span class="badges">' +
          badge(r.status) +
          badge(r.urgency) +
          (r.response_status ? '<span class="badge">You: ' + esc(title(r.response_status)) + "</span>" : "") +
          "</span>",
        btn("View details →", "request-detail", r.id),
      ]),
      emptyList(),
    );
  if (current === "camps")
    return table(
      ["Camp / Venue", "District", "Date", "Status", ""],
      rows.map((c) => [
        esc(c.name) + "<small>" + esc(c.venue) + "</small>",
        esc(c.district),
        date(c.date) +
          "<small>" +
          esc(c.start_time.slice(0, 5)) +
          " – " +
          esc(c.end_time.slice(0, 5)) +
          "</small>",
        badge(c.status),
        btn("View camp →", "camp-detail", c.id),
      ]),
      emptyList(),
    );
  if (current === "responses")
    return table(
      ["Hospital", "Group", "Required", "Response", "Request", ""],
      rows.map((r) => [
        esc(r.hospital_name),
        esc(r.blood_group),
        date(r.required_date),
        badge(r.status),
        badge(r.request_status),
        '<div class="actions">' +
          btn("Details", "request-detail", r.request_id) +
          answerButtons(r, openRequest(r.request_status, r.required_date)) +
          "</div>",
      ]),
    );
  if (current === "bookings")
    return table(
      ["Camp", "Date / Slot", "Status", "Attended", ""],
      rows.map((b) => [
        esc(b.camp_name) + "<small>" + esc(b.venue) + "</small>",
        date(b.date) +
          "<small>" +
          esc(b.start_time.slice(0, 5)) +
          " – " +
          esc(b.end_time.slice(0, 5)) +
          "</small>",
        badge(b.status),
        b.attended ? "Yes" : "No",
        b.status === "booked" && b.camp_status === "upcoming" && b.date >= day()
          ? btn("Cancel booking", "cancel-booking", b.id)
          : "—",
      ]),
    );
  if (current === "history")
    return table(
      ["Donor", "Group", "Date", "District", "Source", "Confirmed"],
      rows.map((d) => [
        esc(d.donor_name),
        esc(d.blood_group),
        date(d.donation_date),
        esc(d.district),
        esc(title(d.source)),
        date(d.confirmed_at),
      ]),
      emptyList(),
    );
}
const openRequest = (status, needed) =>
  ["pending", "verified", "in_progress"].includes(status) && needed >= day();
/* Only the answers the server would accept for this response. */
function answerButtons(response, open) {
  if (!open || !["pending", "accepted", "declined"].includes(response.status)) return "";
  return (
    (response.status === "accepted" ? "" : btn("Accept", "accept", response.id)) +
    (response.status === "declined" ? "" : btn("Decline", "decline", response.id)) +
    btn("Cancel", "cancel-response", response.id)
  );
}
function requestForm(r = {}) {
  return form(
    "request",
    (r.verification_status === "verified"
      ? '<div class="notice">Saving changes sends this request back to an admin for a new check. Until then visitors do not see it.</div>'
      : "") +
    '<div class="grid two">' +
      field("patient_name", "Patient name", "text", r.patient_name || "") +
      select(
        "blood_group",
        "Patient blood group",
        groups,
        r.blood_group || "A+",
      ) +
      field(
        "bags",
        "Required bags",
        "number",
        r.bags || 1,
        true,
        'min="1" max="100"',
      ) +
      select(
        "urgency",
        "Urgency",
        ["normal", "urgent", "critical"],
        r.urgency || "normal",
      ) +
      field("hospital_name", "Hospital name", "text", r.hospital_name || "") +
      field(
        "hospital_address",
        "Hospital address",
        "text",
        r.hospital_address || "",
      ) +
      field("district", "District", "text", r.district || user.district) +
      field(
        "required_date",
        "Required date",
        "date",
        r.required_date || day(),
        true,
        'min="' + day() + '"',
      ) +
      field(
        "contact_phone",
        "Contact phone",
        "tel",
        r.contact_phone || user.phone,
      ) +
      '</div><label>Additional details<textarea name="description" maxlength="3000">' +
      esc(r.description || "") +
      "</textarea></label>",
    r.id || "",
  );
}
async function requestDetail(id, section = "", page = 1) {
  if (detail.id !== id || detail.type !== "request")
    detail = { id, type: "request", matches: 1, responses: 1 };
  if (section) detail[section] = page;
  const turn = ++opening;
  const r = (await api("/requests/" + id)).data,
    manage = user.role === "admin" || r.requester_id === user.id,
    open = ["pending", "verified", "in_progress"].includes(r.status),
    checked = r.verification_status === "verified",
    seen = 'data-seen="' + esc(r.updated_at) + '"';
  let h =
    '<div class="actions">' +
    badge(r.status) +
    badge(r.urgency) +
    // Progress and verification are separate, so mention verification when the status does not say it.
    (open && r.status !== "pending" && !checked ? badge("not_verified") : "") +
    (checked && r.status !== "verified" ? badge("verified") : "") +
    "</div>" +
    details(r, [
      ...(manage ? ["patient_name"] : []),
      "blood_group",
      "bags",
      "fulfilled_bags",
      "hospital_name",
      "hospital_address",
      "district",
      "required_date",
      ...(r.contact_phone ? ["contact_phone"] : []),
    ]) +
    (r.description ? '<p class="helper notes">' + esc(r.description) + "</p>" : "");
  if (manage) {
    const [m, s, v] = await Promise.all([
      api(
        "/requests/" +
          id +
          "/matching-donors?page=" +
          detail.matches +
          "&limit=10",
      ),
      api(
        "/requests/" + id + "/responses?page=" + detail.responses + "&limit=10",
      ),
      api("/requests/" + id + "/verifications"),
    ]);
    const answered = s.pagination.total > 0;
    h +=
      '<div class="actions">' +
      (open
        ? (answered ? "" : btn("Edit request", "edit-request", id)) +
          btn("Close request", "close-request", id)
        : "") +
      (r.status === "pending" && r.verification_status === "pending" && !answered && !v.data.length
        ? btn("Delete request", "delete-request", id, "", "danger small")
        : "") +
      (user.role === "admin" && open
        ? (checked ? "" : btn("Verify", "verify", id, seen)) + btn("Reject", "reject", id)
        : "") +
      "</div>" +
      (open && !checked && user.role !== "admin"
        ? '<div class="notice">An admin has to verify this request first. Donor names and phone numbers appear here after that, and donations can be confirmed.</div>'
        : "") +
      "<h3>Matching donors</h3>" +
      table(
        ["Donor", "Group", "District"],
        m.data.map((d) => [
          d.name ? esc(d.name) : '<span class="quiet">Hidden until verified</span>',
          esc(d.blood_group),
          esc(d.district),
        ]),
        emptyBox("No matching donors right now.", "Donors appear when they are in the same district, compatible, eligible and available."),
      ) +
      pager(
        m.pagination,
        "request-section",
        'data-section="matches" data-request="' + id + '"',
      );
    h +=
      "<h3>Donor responses</h3>" +
      table(
        ["Donor", "Phone", "Status", ""],
        s.data.map((s) => [
          esc(s.name),
          s.phone ? '<a href="tel:' + esc(s.phone) + '">' + esc(s.phone) + "</a>" : "—",
          badge(s.status),
          s.status === "accepted" && open && (checked || user.role === "admin")
            ? btn("Confirm donation", "confirm", s.id)
            : "—",
        ]),
        emptyBox("No responses yet.", "Donors who answer this request are listed here."),
      ) +
      pager(
        s.pagination,
        "request-section",
        'data-section="responses" data-request="' + id + '"',
      );
    h +=
      "<h3>Verification history</h3>" +
      table(
        ["Decision", "Admin", "Date", "Reason"],
        v.data.map((v) => [
          badge(v.status),
          esc(v.admin_name),
          date(v.created_at),
          esc(v.reason || "—"),
        ]),
        emptyBox("Not checked yet.", "Every decision by an admin is recorded here."),
      );
  } else if (user.role === "donor" && open && r.required_date >= day()) {
    const mine = (await api("/requests/" + id + "/my-response")).data;
    h +=
      "<h3>Your response</h3>" +
      (mine
        ? badge(mine.status) +
          '<div class="actions">' +
          answerButtons(mine, true) +
          "</div>"
        : '<div class="actions">' +
          btn("Accept request", "respond", id, 'data-status="accepted"', "") +
          btn("Decline request", "respond", id, 'data-status="declined"') +
          "</div>") +
      '<div class="notice">' +
      (r.contact_phone
        ? "Call the contact number to agree on the time. The hospital screens every donor."
        : mine?.status === "cancelled"
          ? "You cancelled this response, so it can no longer be changed."
          : "Accept the request to see the contact number. The hospital screens every donor.") +
      "</div>";
  }
  if (turn !== opening) return;
  modal("Blood request", h);
}
function campForm(c = {}) {
  return form(
    "camp",
    field("name", "Camp name", "text", c.name || "") +
      '<label>Description<textarea name="description" maxlength="3000">' +
      esc(c.description || "") +
      '</textarea></label><div class="grid two">' +
      field("venue", "Venue / Place", "text", c.venue || "") +
      field("district", "District", "text", c.district || user.district) +
      field(
        "date",
        "Camp date",
        "date",
        c.date || day(),
        true,
        'min="' + day() + '"',
      ) +
      field(
        "start_time",
        "Start time",
        "time",
        c.start_time?.slice(0, 5) || "09:00",
      ) +
      field(
        "end_time",
        "End time",
        "time",
        c.end_time?.slice(0, 5) || "16:00",
      ) +
      "</div>",
    c.id || "",
  );
}
async function campDetail(id, page = 1) {
  detail = { type: "camp", id, page };
  const turn = ++opening;
  const [cr, sr, visits] = await Promise.all([
      api("/camps/" + id),
      api("/camps/" + id + "/slots"),
      user.role === "donor" ? api("/bookings/me?limit=100") : null,
    ]),
    c = cr.data,
    place = visits?.data.find((b) => b.status !== "cancelled" && sr.data.some((s) => s.id === b.slot_id)),
    manage = user.role === "admin" || c.organizer_id === user.id;
  let h =
    badge(c.status) +
    details(c, [
      "name",
      "venue",
      "district",
      "date",
      "start_time",
      "end_time",
      "organizer_name",
      "organizer_phone",
    ]) +
    (c.description ? '<p class="helper notes">' + esc(c.description) + "</p>" : "");
  if (manage && c.status === "upcoming")
    h +=
      '<div class="actions">' +
      (c.date >= day() ? btn("Edit camp", "edit-camp", id) + btn("Add time slot", "new-slot", id) : "") +
      btn("Cancel camp", "cancel-camp", id) +
      (c.date <= day() ? btn("Complete camp", "complete-camp", id) : "") +
      "</div>";
  h +=
    "<h3>Time slots</h3>" +
    table(
      ["Time", "Capacity", "Booked", "Remaining", ""],
      sr.data.map((s) => [
        esc(s.start_time.slice(0, 5)) + " – " + esc(s.end_time.slice(0, 5)),
        s.capacity,
        s.booked,
        s.remaining,
        slotAction(c, s, place),
      ]),
      emptyBox("No time slots yet.", manage ? "Donors can book as soon as you add a time slot." : "The organizer has not opened any time slots."),
    );
  if (manage) {
    const b = await api(
      "/camps/" + id + "/bookings?page=" + page + "&limit=10",
    );
    h +=
      "<h3>Bookings & attendance</h3>" +
      table(
        ["Donor / Phone", "Group", "Time", "Status", "Attended", ""],
        b.data.map((b) => [
          esc(b.donor_name) + (b.phone ? "<small>" + esc(b.phone) + "</small>" : ""),
          esc(b.blood_group),
          esc(b.start_time.slice(0, 5)),
          badge(b.status),
          b.attended ? "Yes" : "No",
          c.status === "upcoming" &&
          c.date <= day() &&
          !["cancelled", "donated"].includes(b.status)
            ? btn(
                "Record attendance",
                "attendance",
                b.id,
                'data-date="' + c.date + '"',
              )
            : "—",
        ]),
        emptyBox("No bookings yet.", "Donors who book a place are listed here."),
      ) +
      pager(b.pagination, "camp-section", 'data-camp="' + id + '"');
  }
  if (turn !== opening) return;
  modal(c.name, h);
}
/* The last column of a time slot, as a donor sees it. place is the donor's own booking in this camp. */
function slotAction(c, s, place) {
  if (user.role !== "donor" || c.status !== "upcoming" || c.date < day()) return "—";
  if (place) return place.slot_id === s.id ? badge("your_place") : "—";
  if (c.date === day() && s.end_time.slice(0, 5) <= timeNow()) return "Ended";
  return s.remaining ? btn("Book this slot", "book", s.id, 'data-camp="' + c.id + '"') : "Full";
}
const addHour = (t) => String(Math.min(23, Number(t.slice(0, 2)) + 1)).padStart(2, "0") + t.slice(2, 5);
async function action(el) {
  const a = el.dataset.action,
    id = el.dataset.id;
  if (a === "mobile-more") return modal("Your workspace", '<div class="mobile-menu-list">'+tabs[user.role].map(([key,name])=>btn(esc(name),'nav',key,'','secondary')).join('')+'</div>');
  if (user.role === "admin" && (await adminAction(a, el))) return;
  if (a === "nav") {
    if ($("#modal").open) $("#modal").close();
    return go(id, true, true);
  }
  if (a === "page") {
    query.page = Number(el.dataset.page);
    scrollTo(0, 0);
    return go(current, false);
  }
  if (a === "retry") return go(current, false);
  if (a === "clear-filters") return go(current);
  if (a === "request-detail") return requestDetail(id);
  if (a === "camp-detail") return campDetail(id);
  if (a === "request-section")
    return requestDetail(
      el.dataset.request,
      el.dataset.section,
      Number(el.dataset.page),
    );
  if (a === "camp-section")
    return campDetail(el.dataset.camp, Number(el.dataset.page));
  if (a === "new-request")
    return modal("Create a blood request", requestForm());
  if (a === "edit-request")
    return modal(
      "Edit blood request",
      requestForm((await api("/requests/" + id)).data),
    );
  if (a === "new-camp") return modal("Create a donation camp", campForm());
  if (a === "edit-camp")
    return modal("Edit camp", campForm((await api("/camps/" + id)).data));
  if (a === "new-slot") {
    // Suggest the hour after the last slot, within the camp's own hours.
    const [camp, slots] = await Promise.all([api("/camps/" + id), api("/camps/" + id + "/slots")]);
    const closes = camp.data.end_time.slice(0, 5);
    let start = (slots.data.at(-1)?.end_time || camp.data.start_time).slice(0, 5);
    if (start >= closes) start = camp.data.start_time.slice(0, 5);
    const end = addHour(start) > start && addHour(start) < closes ? addHour(start) : closes;
    return modal(
      "Add time slot",
      form(
        "slot",
        '<p class="helper">The camp is open from ' + esc(camp.data.start_time.slice(0, 5)) + " to " + esc(closes) + ".</p>" +
        field("start_time", "Start time", "time", start) +
          field("end_time", "End time", "time", end) +
          field(
            "capacity",
            "Capacity",
            "number",
            5,
            true,
            'min="1" max="1000"',
          ),
        id,
      ),
    );
  }
  if (a === "confirm")
    return modal(
      "Confirm an actual donation",
      '<p class="helper">Record only a donation that actually took place. This permanently records a donation and updates eligibility.</p>' +
        form(
          "confirmation",
          field(
            "donation_date",
            "Actual donation date",
            "date",
            day(),
            true,
            'max="' + day() + '"',
          ),
          id,
        ),
    );
  if (a === "attendance")
    return modal(
      "Record attendance & donation",
      form(
        "attendance",
        select("attended", "Did the donor attend?", ["yes", "no"], "yes") +
          select(
            "donated",
            "Did an actual donation take place?",
            ["no", "yes"],
            "no",
          ) +
          field(
            "donation_date",
            "Actual donation date",
            "date",
            el.dataset.date,
            false,
            'max="' + day() + '"',
          ) +
          '<p class="helper">Attendance alone never counts as a donation.</p>',
        id,
      ),
    );
  if (a === "reject")
    return modal(
      "Reject invalid request",
      form(
        "rejection",
        '<label>Reason<textarea name="reason" minlength="5" maxlength="2000" required></textarea></label>',
        id,
      ),
    );
  let url,
    method = "PATCH",
    data,
    ask = false;
  if (a === "respond") {
    url = "/requests/" + id + "/responses";
    method = "POST";
    data = { status: el.dataset.status };
  }
  if (["accept", "decline", "cancel-response"].includes(a)) {
    url = "/responses/" + id + "/" + (a === "cancel-response" ? "cancel" : a);
    ask = a === "cancel-response";
  }
  if (a === "close-request") {
    url = "/requests/" + id + "/close";
    ask = true;
  }
  if (a === "delete-request") {
    url = "/requests/" + id;
    method = "DELETE";
    ask = true;
  }
  if (a === "verify") {
    url = "/admin/requests/" + id + "/verify";
    data = { seen: el.dataset.seen };
  }
  if (a === "cancel-camp") {
    url = "/camps/" + id + "/cancel";
    ask = true;
  }
  if (a === "complete-camp") {
    url = "/camps/" + id + "/complete";
    ask = true;
  }
  if (a === "cancel-booking") {
    url = "/bookings/" + id;
    method = "DELETE";
    ask = true;
  }
  if (a === "book") {
    url = "/slots/" + id + "/bookings";
    method = "POST";
  }
  if (a === "status-user") {
    url = "/admin/users/" + id + "/status";
    data = { is_active: el.dataset.active !== "true" };
    ask = true;
  }
  if (!url) return;
  const question = {
    "close-request":
      "Close this request? It stops matching donors. If a donation already took place, confirm it first, because it cannot be recorded afterwards.",
    "cancel-response":
      "Cancel this response for good? You cannot answer this request again. Choose Decline if you may change your mind.",
    "delete-request": "Delete this request permanently?",
    "cancel-camp": "Cancel this camp? Its open bookings are cancelled too.",
    "complete-camp": "Mark this camp as completed? Attendance can no longer be recorded.",
    "cancel-booking": "Cancel this booking?",
    "status-user":
      el.dataset.active === "true"
        ? "Deactivate this account? The user is logged out and cannot log in."
        : "Reactivate this account? The user can log in again.",
  }[a];
  if (ask && !confirm(question)) return;
  await api(url, method, data);
  if (a === "book") {
    await campDetail(el.dataset.camp);
    return toast("Your place is booked.");
  }
  toast("Changes saved.");
  if (
    ["respond", "accept", "decline", "cancel-response", "verify"].includes(a) &&
    $("#modal").open &&
    detail.type === "request"
  ) {
    await go(current, false);
    return requestDetail(detail.id);
  }
  $("#modal").close();
  return go(current, false);
}
async function submit(f) {
  const kind = f.dataset.form,
    id = f.dataset.id,
    data = Object.fromEntries(new FormData(f));
  let url,
    method = "PUT";
  if (kind === "profile") url = "/users/me";
  if (kind === "password") url = "/users/me/password";
  if (kind === "request") {
    data.bags = Number(data.bags);
    url = "/requests" + (id ? "/" + id : "");
    method = id ? "PUT" : "POST";
  }
  if (kind === "camp") {
    url = "/camps" + (id ? "/" + id : "");
    method = id ? "PUT" : "POST";
  }
  if (kind === "slot") {
    data.capacity = Number(data.capacity);
    url = "/camps/" + id + "/slots";
    method = "POST";
  }
  if (kind === "confirmation") {
    url = "/responses/" + id + "/confirm-donation";
    method = "PATCH";
  }
  if (kind === "attendance") {
    data.attended = data.attended === "yes";
    data.donated = data.donated === "yes";
    if (!data.donated) delete data.donation_date;
    url = "/bookings/" + id + "/record-donation";
    method = "PATCH";
  }
  if (kind === "rejection") {
    url = "/admin/requests/" + id + "/reject";
    method = "PATCH";
  }
  const saved = kind.startsWith("admin-")
    ? await api(...adminSubmission(kind, id, data))
    : await api(url, method, data);
  if (kind === "password") {
    signedIn.set(false);
    user = null;
    location.replace(loginPath("", "changed"));
    return;
  }
  toast("Saved successfully.");
  await go(current, false);
  // Go back to the camp or request the form was opened from, so the next step is one click away.
  if (kind === "camp") return campDetail(id || saved.data.id);
  if (["slot", "attendance"].includes(kind)) return campDetail(detail.id, kind === "slot" ? 1 : detail.page);
  if (["confirmation", "rejection"].includes(kind) || (kind === "request" && id)) return requestDetail(detail.id);
  $("#modal").close();
}
async function boot() {
  bind();
  try {
    const response = await fetch("/api/auth/me", { credentials: "same-origin" });
    if (response.status === 401) {
      signedIn.set(false);
      location.replace(loginPath(location.hash.slice(1)));
      return;
    }
    if (!response.ok) throw Error();
    user = (await response.json()).data;
    signedIn.set(true);
    query = history.state?.query || query;
    await go(currentSection(), false, false, "");
  } catch {
    $("#workspace").innerHTML =
      '<div class="error-panel" role="alert"><p>Your dashboard could not be loaded. Check your internet connection and try again.</p><button class="button secondary small reload">Try again</button></div>';
    $(".reload").addEventListener("click", () => location.reload());
  }
}
function bind() {
  window.addEventListener("popstate", () => {
    if (!user) return;
    if ($("#modal").open) $("#modal").close();
    query = history.state?.query || { page: 1 };
    go(currentSection(), false);
  });
  // A page restored by the Back button may belong to a session that has ended.
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });
  $("#modal-close").addEventListener("click", () => $("#modal").close());
  $("#modal").addEventListener("close", () => {
    opening++; // Details that are still loading must not reopen a dialog the visitor has closed.
    document.body.append($("#toast"));
    // The button that opened the dialog may have been redrawn, which would send the keyboard to the top.
    if (document.activeElement === document.body) $("#workspace").focus({ preventScroll: true });
  });
  $("#logout").addEventListener("click", async () => {
    try {
      await api("/auth/logout", "POST");
      signedIn.set(false);
      user = null;
      location.replace("/pages/login.html");
    } catch (error) {
      toast(error.message, true);
    }
  });
  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || el.disabled) return;
    el.disabled = true;
    try {
      await action(el);
    } catch (error) {
      if ($("#modal").open) {
        const feedback = $("#modal-body > .form-error");
        feedback.hidden = false;
        feedback.textContent = error.message;
        feedback.scrollIntoView({ block: "nearest" });
      } else {
        toast(error.message, true);
      }
    } finally {
      el.disabled = false;
    }
  });
  document.addEventListener("change", async (e) => {
    if (e.target.id === "availability") {
      try {
        await api("/donors/me/availability", "PUT", {
          available: e.target.checked,
        });
        toast("Availability updated.");
        await go("overview");
      } catch (error) {
        e.target.checked = !e.target.checked;
        toast(error.message, true);
      }
    }
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target;
    if (f.id === "filters") {
      e.preventDefault();
      const typed = [...new FormData(f)].map(([k, v]) => [k, v.trim()]);
      query = { ...Object.fromEntries(typed), page: 1 };
      return go(current, false, false, "#filters .button");
    }
    if (!f.dataset.form) return;
    e.preventDefault();
    const b = $('button:not([type="button"])', f);
    b.disabled = true;
    clearProblems(f);
    $(".form-error", f).textContent = "";
    try {
      await submit(f);
    } catch (error) {
      showProblems(f, error);
    } finally {
      b.disabled = false;
    }
  });
}
/* Writes each problem under its own field and moves there. What belongs to no field goes above the button. */
function showProblems(f, error) {
  clearProblems(f);
  const other = [];
  let first = null;
  for (const { field: name, message } of error.fields || []) {
    const found = f.elements[name], input = found instanceof RadioNodeList ? found[0] : found;
    if (!input) {
      other.push(message + ".");
      continue;
    }
    const note = document.createElement("span");
    note.className = "field-error";
    note.id = "problem-" + name;
    note.textContent = message;
    input.closest(input.type === "radio" ? "fieldset" : "label").append(note);
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", note.id);
    first ||= input;
  }
  $(".form-error", f).textContent = error.fields?.length ? other.join(" ") : error.message;
  first?.focus();
}
function clearProblems(f, name = "") {
  for (const note of f.querySelectorAll(name ? "#problem-" + name : ".field-error")) note.remove();
  for (const input of f.querySelectorAll('[aria-invalid="true"]')) {
    if (name && input.name !== name) continue;
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-describedby");
  }
}
/* Shows that the form is being sent. Returns a function that puts the button back. */
function busy(button, text) {
  const before = button.textContent;
  button.disabled = true;
  button.textContent = text;
  return () => {
    button.disabled = false;
    button.textContent = before;
  };
}
/* Adds a Show/Hide button to each password box inside root. */
function passwordToggles(root = document) {
  for (const input of root.querySelectorAll('input[type="password"]')) {
    const name = input.closest("label").firstChild.textContent.trim();
    const box = document.createElement("span"), button = document.createElement("button");
    box.className = "password-box";
    button.type = "button";
    const show = (visible) => {
      input.type = visible ? "text" : "password";
      button.textContent = visible ? "Hide" : "Show";
      button.setAttribute("aria-label", (visible ? "Hide " : "Show ") + name.toLowerCase());
    };
    input.setAttribute("aria-label", name);
    const hint = input.closest("label").querySelector("small");
    if (hint) input.setAttribute("aria-description", hint.textContent);
    input.spellcheck = false;
    input.autocapitalize = "none";
    input.replaceWith(box);
    box.append(input, button);
    button.addEventListener("click", () => show(input.type === "password"));
    // Hide it again before sending, so browsers still offer to save the password.
    input.form.addEventListener("submit", () => show(false));
    show(false);
  }
}
const page = document.body.dataset.page;
passwordToggles();
districtList();
if (page === "dashboard") boot();
const params = new URLSearchParams(location.search);
const nextSection = params.get("next");
if ((page === "register" || page === "login") && knownSection(nextSection)) {
  const other = page === "register" ? "/pages/login.html" : "/pages/register.html";
  for (const link of document.querySelectorAll('a[href="' + other + '"]')) {
    link.search = "?next=" + nextSection;
  }
}
if (page === "login")
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, ready = busy($('button:not([type="button"])', f), "Logging in…");
    $(".form-error", f).textContent = "";
    try {
      const session = await api("/auth/session", "POST", Object.fromEntries(new FormData(f)));
      await window.campThanks?.();
      const allowed = tabs[session.data.user.role].some(([id]) => id === nextSection);
      location.replace("/pages/dashboard.html" + (allowed ? "#" + nextSection : ""));
      return;
    } catch (error) {
      $(".form-error", f).textContent = error.message;
      // The siren means the details were wrong, not that the connection failed.
      if (error.status === 401) window.campAlarm?.();
      ready();
    }
  });
if (page === "register") {
  const f = $("#register-form"), { role, blood_group: blood } = f.elements;
  if (["donor", "requester", "organizer"].includes(params.get("role"))) role.value = params.get("role");
  if (groups.includes(params.get("group"))) blood.value = params.get("group");
  const nameLabels = { donor: "Full name", requester: "Your name or hospital", organizer: "Organization name" };
  // Hidden fields are switched off too, or a wrong date in one would silently block the form.
  const update = () => {
    for (const part of f.querySelectorAll(".donor-only")) {
      part.hidden = role.value !== "donor";
      for (const input of part.querySelectorAll("input")) input.disabled = part.hidden;
    }
    $("#name-label").textContent = nameLabels[role.value];
  };
  f.addEventListener("input", (e) => clearProblems(f, e.target.name));
  f.addEventListener("change", (e) => e.target.name === "role" && update());
  update();
  $("[name=last_donation_date]", f).max = day();
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ready = busy($('button:not([type="button"])', f), "Creating your account…");
    clearProblems(f);
    $(".form-error", f).textContent = "";
    try {
      const data = Object.fromEntries(new FormData(f));
      if (data.role === "donor") data.last_donation_date ||= null;
      await api("/auth/register", "POST", data);
      await window.campThanks?.();
      const target = new URL(loginPath(nextSection), location.origin);
      target.searchParams.set("registered", "1");
      location.href = target.href;
    } catch (error) {
      // The only conflict here is an email address that already has an account.
      if (error.status === 409) error.fields = [{ field: "email", message: error.message }];
      showProblems(f, error);
      f.dispatchEvent(new Event("change")); // Updates the caption under the picture.
      ready();
    }
  });
}
if (page === "login") {
  const notes = {
    registered: "Account created. Log in to continue.",
    changed: "Password changed. Log in with your new password.",
    expired: "Your session has ended. Please log in again.",
  };
  const note = Object.keys(notes).find((name) => params.has(name));
  if (note) toast(notes[note]);
  // Someone who is still logged in goes straight to the dashboard.
  else if (signedIn.get())
    api("/auth/me")
      .then(() => location.replace("/pages/dashboard.html" + (knownSection(nextSection) ? "#" + nextSection : "")))
      .catch(() => signedIn.set(false));
}
