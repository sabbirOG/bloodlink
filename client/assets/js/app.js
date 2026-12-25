"use strict";
let user = null,
  navigation = 0,
  current = "overview",
  query = { page: 1 },
  detail = {};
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
      .replace(/\b\w/g, (c) => c.toUpperCase()),
  day = () => new Date().toISOString().slice(0, 10),
  date = (v) => (v ? String(v).slice(0, 10) : "Never");
const groups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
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
function toast(text, error = false) {
  const t = $("#toast");
  t.textContent = text;
  t.className = (error ? "error " : "") + "visible";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.className = ""), 5000);
}
async function api(url, method = "GET", data) {
  const r = await fetch("/api" + url, {
    method,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const b = await r
    .json()
    .catch(() => ({ error: { message: "Unable to read server response." } }));
  if (!r.ok) {
    if (r.status === 401 && user) {
      location.replace(loginPath(current));
    }
    throw Error(
      [
        b.error?.message,
        ...(b.error?.details || []).map((d) => d.field + ": " + d.message),
      ].join(" "),
    );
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
  attrs +
  "></label>";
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
  $("#modal-title").textContent = t;
  $("#modal-body").innerHTML = '<div class="form-error" role="alert" hidden></div>' + html;
  if (!$("#modal").open) $("#modal").showModal();
}
function table(head, rows) {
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
    : '<div class="empty"><h3>Nothing here yet.</h3><p>Records will appear here as your community gets involved.</p></div>';
}
function pager(p, action = "page", extra = "") {
  return (
    '<div class="pagination"><span>' +
    p.total +
    " records · Page " +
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
        esc(v[k] ?? "—") +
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
    ["users", "User management"],
    ["requests", "Blood requests"],
    ["donors", "Donor directory"],
    ["history", "Donation records"],
    ["camps", "Camps & bookings"],
    ["reports", "Reports & insights"],
    ["profile", "My profile"],
  ],
};
function nav() {
  $("#user-label").textContent = user.name + " · " + title(user.role);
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
  title(user.role) +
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
function loginPath(section) {
  return "/pages/login.html" + (knownSection(section) && section !== "overview" ? "?next=" + section : "");
}
function currentSection() {
  const section = location.hash.slice(1);
  return tabs[user.role].some(([id]) => id === section) ? section : "overview";
}
async function go(view, reset = true, push = false) {
  const request = ++navigation;
  current = view;
  const target = location.pathname + (view === "overview" ? "" : "#" + view);
  if (location.pathname + location.search + location.hash !== target) {
    if (push) history.pushState(null, "", target);
    else history.replaceState(null, "", target);
  }
  if (reset) query = { page: 1 };
  nav();
  $("#workspace").innerHTML =
    '<p class="loading" role="status">Loading ' + esc(title(view)) + "…</p>";
  try {
    if (view === "overview") await overview(request);
    else if (view === "profile") await profile(request);
    else if (view === "reports") await reports(request);
    else await listing(request);
  } catch (e) {
    if (request !== navigation) return;
    $("#workspace").innerHTML =
      '<div class="error-panel" role="alert">' + esc(e.message) + "</div>";
  }
}
async function overview(request) {
  const [stats, me] = await Promise.all([api("/dashboard"), api("/auth/me")]);
  if (request !== navigation) return;
  user = me.data;
  nav();
  let html =
    heading(
      "Welcome back, " + user.name.split(" ")[0] + ".",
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
      '<section class="eligibility-panel"><div><h3>' +
      badge(user.eligible ? "eligible" : "ineligible") +
      " Your donation readiness</h3><p>" +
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
    '<div class="grid two"><article class="card"><div class="feature-icon">♥</div><h3>Your next connection starts here.</h3><p class="helper">Explore your community, coordinate donation opportunities, and keep an accurate record of every completed donation.</p>' +
    btn("Open " + title(target) + " →", "nav", target, "", "") +
    '</article><article class="card"><h3>Clear records. Thoughtful care.</h3><p class="helper">An accepted response or camp booking does not count as a donation. Record actual donations only after they take place.</p>' +
    btn("View your profile →", "nav", "profile") +
    "</article></div>";
  $("#workspace").innerHTML = html;
}
async function profile(request) {
  const me = await api("/users/me");
  if (request !== navigation) return;
  user = me.data;
  $("#workspace").innerHTML =
    heading("Your profile", "Keep your contact information up to date.") +
    '<div class="grid two"><section class="card"><h3>Personal information</h3>' +
    form(
      "profile",
      field("name", "Name", "text", user.name) +
        field("phone", "Phone", "tel", user.phone) +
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
    '</section><section class="card"><h3>Change password</h3>' +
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
      name: "User management",
      sub: "Manage accounts and access across the network.",
    },
    donors: {
      url: "/donors",
      name: "Donor directory",
      sub: "Eligibility is calculated from the configured donation gap.",
    },
  }[current];
}
function toolbar() {
  let h = '<form id="filters" class="toolbar">';
  if (["matching", "requests", "camps", "users"].includes(current))
    h +=
      '<input type="search" name="q" aria-label="Search" placeholder="' + (current === "matching" ? "Search by hospital" : "Search by name") + '" value="' +
      esc(query.q) +
      '">';
  if (["requests", "camps", "history", "donors"].includes(current))
    h +=
      '<input name="district" aria-label="District" placeholder="District" value="' +
      esc(query.district) +
      '">';
  if (["requests", "donors", "history"].includes(current))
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
  if (current === "users")
    h +=
      '<select name="role" aria-label="Role"><option value="">All roles</option>' +
      ["donor", "requester", "organizer", "admin"]
        .map(
          (r) =>
            "<option " +
            (r === query.role ? "selected" : "") +
            ">" +
            r +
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
            "<option " +
            (s === query.status ? "selected" : "") +
            ">" +
            s +
            "</option>",
        )
        .join("") +
      "</select>";
  return h + '<button class="button secondary">Search</button></form>';
}
async function listing(request) {
  const c = config(),
    p = new URLSearchParams({ limit: 12 });
  for (const [k, v] of Object.entries(query)) if (v) p.set(k, v);
  if (c.mine) p.set("mine", "true");
  if (current === "camps" && user.role === "donor") p.set("status", "upcoming");
  const r = await api(c.url + "?" + p);
  if (request !== navigation) return;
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
function rowsTable(rows) {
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
        r.fulfilled_bags + " / " + r.bags + " bags",
        badge(r.status) + " " + badge(r.urgency),
        btn("View details →", "request-detail", r.id),
      ]),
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
          (!["confirmed", "donated", "cancelled"].includes(r.status)
            ? btn("Accept", "accept", r.id) +
              btn("Decline", "decline", r.id) +
              btn("Cancel", "cancel-response", r.id)
            : "") +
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
    );
  if (current === "users")
    return table(
      ["Name / Email", "Role", "District", "Account", ""],
      rows.map((u) => [
        esc(u.name) + "<small>" + esc(u.email) + "</small>",
        badge(u.role),
        esc(u.district),
        badge(u.is_active ? "active" : "inactive"),
        u.role !== "admin"
          ? '<div class="actions">' +
            btn(
              "Edit",
              "edit-user",
              u.id,
              'data-user="' +
                esc(
                  JSON.stringify({
                    name: u.name,
                    phone: u.phone,
                    district: u.district,
                  }),
                ) +
                '"',
            ) +
            btn(
              u.is_active ? "Deactivate" : "Activate",
              "status-user",
              u.id,
              'data-active="' + u.is_active + '"',
            ) +
            "</div>"
          : "—",
      ]),
    );
  if (current === "donors")
    return table(
      [
        "Donor",
        "Group",
        "District",
        "Last donation",
        "Eligibility",
        "Availability",
        "Account",
      ],
      rows.map((d) => [
        esc(d.name) + "<small>" + esc(d.phone) + "</small>",
        esc(d.blood_group),
        esc(d.district),
        date(d.last_donation_date),
        badge(d.eligible ? "eligible" : "ineligible"),
        d.available ? "Available" : "Unavailable",
        d.is_active ? "Active" : "Inactive",
      ]),
    );
}
function requestForm(r = {}) {
  return form(
    "request",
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
  const r = (await api("/requests/" + id)).data,
    manage = user.role === "admin" || r.requester_id === user.id,
    open = ["pending", "verified", "in_progress"].includes(r.status);
  let h =
    '<div class="actions">' +
    badge(r.status) +
    badge(r.urgency) +
    badge(r.verification_status) +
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
    '<p class="helper">' +
    esc(r.description) +
    "</p>";
  if (manage) {
    h +=
      '<div class="actions">' +
      (open
        ? btn("Edit request", "edit-request", id) +
          btn("Close request", "close-request", id)
        : "") +
      (r.status === "pending"
        ? btn("Delete request", "delete-request", id, "", "danger small")
        : "") +
      (user.role === "admin" && open
        ? btn("Verify", "verify", id) + btn("Reject", "reject", id)
        : "") +
      "</div>";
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
    h +=
      "<h3>Matching donors</h3>" +
      table(
        ["Donor", "Group", "District"],
        m.data.map((d) => [
          esc(d.name),
          esc(d.blood_group),
          esc(d.district),
        ]),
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
          esc(s.phone || "-"),
          badge(s.status),
          s.status === "accepted" && open
            ? btn("Confirm donation", "confirm", s.id)
            : "—",
        ]),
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
      );
  } else if (user.role === "donor" && open && r.required_date >= day()) {
    const mine = (await api("/requests/" + id + "/my-response")).data;
    h +=
      "<h3>Your response</h3>" +
      (mine
        ? badge(mine.status) +
          '<div class="actions">' +
          (!["confirmed", "donated", "cancelled"].includes(mine.status)
            ? btn("Accept", "accept", mine.id) +
              btn("Decline", "decline", mine.id)
            : "") +
          "</div>"
        : '<div class="actions">' +
          btn("Accept request", "respond", id, 'data-status="accepted"', "") +
          btn("Decline request", "respond", id, 'data-status="declined"') +
          "</div>") +
      '<div class="notice">Accept the request to see the contact number. Confirm timing and screening with the hospital.</div>';
  }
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
  detail = { type: "camp", id };
  const [cr, sr] = await Promise.all([
      api("/camps/" + id),
      api("/camps/" + id + "/slots"),
    ]),
    c = cr.data,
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
    '<p class="helper">' +
    esc(c.description) +
    "</p>";
  if (manage && c.status === "upcoming")
    h +=
      '<div class="actions">' +
      btn("Edit camp", "edit-camp", id) +
      btn("Add time slot", "new-slot", id) +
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
        user.role === "donor" && c.status === "upcoming" && c.date >= day()
          ? btn(
              "Book this slot",
              "book",
              s.id,
              'data-camp="' + id + '"' + (!s.remaining ? " disabled" : ""),
            )
          : "—",
      ]),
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
          esc(b.donor_name) + "<small>" + esc(b.phone) + "</small>",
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
      ) +
      pager(b.pagination, "camp-section", 'data-camp="' + id + '"');
  }
  modal(c.name, h);
}
async function reports(request) {
  const [d, b, m] = await Promise.all([
    api("/admin/reports/districts"),
    api("/admin/reports/blood-groups"),
    api("/admin/reports/monthly"),
  ]);
  if (request !== navigation) return;
  let h = heading(
    "Network reports",
    "Live SQL reports, grouped by district, blood group, and month.",
  );
  for (const [t, r] of [
    ["District overview", d],
    ["Blood group overview", b],
  ])
    h +=
      '<section class="report-section"><h2>' +
      t +
      "</h2>" +
      table(
        [
          "Group",
          "Donors",
          "Eligible active",
          "Available active",
          "Requests",
          "Donations",
        ],
        r.data.map((r) => [
          esc(title(r.label)),
          r.total_donors,
          r.eligible_donors,
          r.available_donors,
          r.blood_requests,
          r.completed_donations,
        ]),
      ) +
      "</section>";
  h +=
    '<section class="report-section"><h2>Monthly activity · Last 12 months</h2>' +
    table(
      ["Month", "Requests created", "Completed donations", "Scheduled camps"],
      m.data.map((r) => [esc(r.month), r.requests, r.donations, r.camps]),
    ) +
    "</section>";
  $("#workspace").innerHTML = h;
}
async function action(el) {
  const a = el.dataset.action,
    id = el.dataset.id;
  if (a === "mobile-more") return modal("Your workspace", '<div class="mobile-menu-list">'+tabs[user.role].map(([key,name])=>btn(esc(name),'nav',key,'','secondary')).join('')+'</div>');
  if (a === "nav") {
    if ($("#modal").open) $("#modal").close();
    return go(id, true, true);
  }
  if (a === "page") {
    query.page = Number(el.dataset.page);
    return go(current, false);
  }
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
  if (a === "new-slot")
    return modal(
      "Add time slot",
      form(
        "slot",
        field("start_time", "Start time", "time", "09:00") +
          field("end_time", "End time", "time", "10:00") +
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
  if (a === "edit-user") {
    const u = JSON.parse(el.dataset.user);
    return modal(
      "Edit user information",
      form(
        "admin-profile",
        field("name", "Name", "text", u.name) +
          field("phone", "Phone", "tel", u.phone) +
          field("district", "District", "text", u.district),
        id,
      ),
    );
  }
  let url,
    method = "PATCH",
    data,
    ask = false;
  if (a === "respond") {
    url = "/requests/" + id + "/responses";
    method = "POST";
    data = { status: el.dataset.status };
  }
  if (["accept", "decline", "cancel-response"].includes(a))
    url = "/responses/" + id + "/" + (a === "cancel-response" ? "cancel" : a);
  if (a === "close-request") {
    url = "/requests/" + id + "/close";
    ask = true;
  }
  if (a === "delete-request") {
    url = "/requests/" + id;
    method = "DELETE";
    ask = true;
  }
  if (a === "verify") url = "/admin/requests/" + id + "/verify";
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
  if (ask && !confirm("Continue with this action?")) return;
  await api(url, method, data);
  toast("Changes saved.");
  if (a === "book") return campDetail(el.dataset.camp);
  if (
    ["respond", "accept", "decline", "cancel-response", "verify"].includes(a) &&
    $("#modal").open &&
    detail.type === "request"
  )
    return requestDetail(detail.id);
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
  if (kind === "admin-profile") url = "/admin/users/" + id;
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
  await api(url, method, data);
  toast("Saved successfully.");
  if (kind === "password") {
    user = null;
    location.href = "/pages/login.html";
    return;
  }
  $("#modal").close();
  await go(current, false);
}
async function boot() {
  try {
    const response = await fetch("/api/auth/me", { credentials: "same-origin" });
    if (response.status === 401) {
      location.replace(loginPath(location.hash.slice(1)));
      return;
    }
    if (!response.ok) throw Error("Unable to load your session. Please reload.");
    user = (await response.json()).data;
    bind();
    await go(currentSection());
  } catch (error) {
    $("#workspace").innerHTML = '<div class="error-panel" role="alert">' + esc(error.message) + '</div>';
  }
}
function bind() {
  window.addEventListener("popstate", () => {
    if ($("#modal").open) $("#modal").close();
    go(currentSection());
  });
  $("#modal-close").addEventListener("click", () => $("#modal").close());
  $("#logout").addEventListener("click", async () => {
    try {
      await api("/auth/logout", "POST");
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
      query = { ...Object.fromEntries(new FormData(f)), page: 1 };
      return go(current, false);
    }
    if (!f.dataset.form) return;
    e.preventDefault();
    const b = $("button", f);
    b.disabled = true;
    $(".form-error", f).textContent = "";
    try {
      await submit(f);
    } catch (error) {
      $(".form-error", f).textContent = error.message;
    } finally {
      b.disabled = false;
    }
  });
}
const page = document.body.dataset.page;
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
    const f = e.target,
      b = $("button", f);
    b.disabled = true;
    $(".form-error", f).textContent = "";
    try {
      const session = await api("/auth/session", "POST", Object.fromEntries(new FormData(f)));
      const allowed = tabs[session.data.user.role].some(([id]) => id === nextSection);
      location.replace("/pages/dashboard.html" + (allowed ? "#" + nextSection : ""));
      return;
    } catch (error) {
      $(".form-error", f).textContent = error.message;
    } finally {
      b.disabled = false;
    }
  });
if (page === "register") {
  const f = $("#register-form"),
    r = $("[name=role]", f);
  r.value = new URLSearchParams(location.search).get("role") || "donor";
  if (!r.value) r.value = "donor";
  if (r.value === "donor" && groups.includes(params.get("group"))) {
    f.elements.blood_group.value = params.get("group");
  }
  const update = () => ($("#donor-fields").hidden = r.value !== "donor");
  r.addEventListener("change", update);
  update();
  $("[name=last_donation_date]", f).max = day();
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = $("button", f);
    b.disabled = true;
    $(".form-error", f).textContent = "";
    try {
      const data = Object.fromEntries(new FormData(f));
      if (data.role !== "donor") {
        delete data.blood_group;
        delete data.last_donation_date;
      } else data.last_donation_date = data.last_donation_date || null;
      await api("/auth/register", "POST", data);
      const target = new URL(loginPath(nextSection), location.origin);
      target.searchParams.set("registered", "1");
      location.href = target.href;
    } catch (error) {
      $(".form-error", f).textContent = error.message;
    } finally {
      b.disabled = false;
    }
  });
}
if (page === "login" && new URLSearchParams(location.search).has("registered"))
  toast("Account created. Log in to continue.");
