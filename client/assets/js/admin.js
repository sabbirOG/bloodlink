"use strict";
/* Admin panel screens. Loaded before app.js, whose helpers ($, esc, api, btn, table, go…)
   are only used once the dashboard has started. */

const adminIcons = {
  overview: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  requests: "M12 3C9 8 5 11 5 15a7 7 0 0 0 14 0c0-4-4-7-7-12Z",
  camps: "M3 6h18v15H3zM7 3v6m10-6v6M3 11h18",
  history: "M5 4h14v17H5zM9 9h6m-6 4h6m-6 4h3",
  users: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2",
  donors: "M12 20 4 12a5 5 0 0 1 8-6 5 5 0 0 1 8 6Z",
  reports: "M4 20V10m6 10V4m6 16v-7m5 7H2",
  profile: "M4 6h16M4 12h16M4 18h16M9 4v4m6 2v4M8 16v4",
};
const adminSections = [
  ["", [["overview", "Overview"]]],
  ["Operations", [["requests", "Blood requests"], ["camps", "Camps & bookings"], ["history", "Donation records"]]],
  ["People", [["users", "Users"], ["donors", "Donors"]]],
  ["Insights", [["reports", "Reports"]]],
  ["Account", [["profile", "My profile"]]],
];
const adminIcon = (id) =>
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  adminIcons[id] +
  '"/></svg>';

function adminNav() {
  document.body.classList.add("admin");
  $("#dashboard-nav").innerHTML = adminSections
    .map(
      ([name, items]) =>
        (name ? '<p class="nav-group">' + name + "</p>" : "") +
        items
          .map(
            ([id, label]) =>
              '<button data-action="nav" data-id="' + id + '"' +
              (current === id ? ' class="active" aria-current="page"' : "") + ">" +
              adminIcon(id) + "<span>" + esc(label) + "</span>" +
              (id === "requests" ? '<b class="nav-count" hidden></b>' : "") +
              "</button>",
          )
          .join(""),
    )
    .join("");
  adminPendingCount();
}
async function adminPendingCount() {
  try {
    const { pagination } = await api("/admin/requests?verification=pending&limit=1");
    const count = $("#dashboard-nav .nav-count");
    if (!count) return;
    count.textContent = pagination.total;
    count.title = pagination.total + " waiting for verification";
    count.hidden = !pagination.total;
  } catch {
    // The count is a convenience; the page itself reports loading problems.
  }
}

/* Opens a section with filters already applied. */
const adminLink = (view, filters, label, style = "secondary small") =>
  btn(label, "admin-open", view, 'data-query="' + esc(JSON.stringify(filters)) + '"', style);
const adminMoment = (v) =>
  new Date(v).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: zone });

/* ---------- Overview ---------- */
async function adminOverview(request) {
  const [overview, monthly] = await Promise.all([api("/admin/overview"), api("/admin/reports/monthly")]);
  if (request !== navigation) return;
  const { counts: c, queue, camps, supply, activity } = overview.data;

  const attention = [
    [c.to_verify, "Requests to verify", "requests", { verification: "pending" }],
    [c.critical_open, "Critical requests open", "requests", { scope: "open", urgency: "critical" }],
    [c.overdue_requests, "Requests past their date", "requests", { scope: "overdue" }],
    [c.camps_to_close, "Past camps to close", "camps", { scope: "overdue" }],
  ]
    .map(
      ([n, label, view, filters]) =>
        '<button class="attention' + (n ? " due" : "") + '" data-action="admin-open" data-id="' + view +
        '" data-query="' + esc(JSON.stringify(filters)) + '"><strong>' + n + "</strong><span>" + label +
        "</span><small>" + (n ? "Review →" : "All clear") + "</small></button>",
    )
    .join("");

  const change = c.donations_this_month - c.donations_last_month;
  const figures = [
    ["Donors ready to give", c.ready_donors, "of " + c.active_donors + " active donors"],
    ["Open requests", c.open_requests, "still within their required date"],
    ["Donations this month", c.donations_this_month, (change > 0 ? "+" : "") + change + " compared with last month"],
    ["Active accounts", c.active_users, c.new_users + " joined this month"],
  ]
    .map(([label, value, note]) => '<div class="figure"><span>' + label + "</span><strong>" + value + "</strong><small>" + note + "</small></div>")
    .join("");

  const waiting = queue.length
    ? '<ul class="admin-list">' +
      queue
        .map(
          (r) =>
            '<li><span class="blood">' + esc(r.blood_group) + '</span><div class="grow"><strong>' + esc(r.patient_name) + "</strong><small>" +
            esc(r.hospital_name) + ", " + esc(r.district) + " · " + r.bags + (r.bags === 1 ? " bag" : " bags") +
            "</small><small>" + badge(r.urgency) + " " + (r.overdue ? '<b class="late">Was needed ' : "Needed ") + date(r.required_date) + (r.overdue ? "</b>" : "") +
            '</small></div><div class="actions">' + (r.overdue ? "" : btn("Verify", "verify", r.id, 'data-seen="' + esc(r.updated_at) + '"', "small")) +
            btn("Review", "request-detail", r.id) + "</div></li>",
        )
        .join("") +
      "</ul>"
    : '<p class="quiet">Nothing is waiting. New requests appear here for verification.</p>';

  const upcoming = camps.length
    ? '<ul class="admin-list">' +
      camps
        .map(
          (camp) =>
            '<li><div class="grow"><strong>' + esc(camp.name) + "</strong><small>" + date(camp.date) + " · " + esc(camp.venue) +
            "</small><small>" + camp.booked + " of " + camp.capacity + " places booked</small></div>" + btn("View", "camp-detail", camp.id) + "</li>",
        )
        .join("") +
      "</ul>"
    : '<p class="quiet">No upcoming camps are scheduled.</p>';

  const wording = {
    user: (a) => ["New account", a.subject + " joined as " + a.note],
    request: (a) => ["Blood request", a.note + " needed at " + a.subject],
    verified: (a) => ["Request verified", a.subject + ", by " + a.note],
    rejected: (a) => ["Request rejected", a.subject + ", by " + a.note],
    donation: (a) => ["Donation confirmed", a.subject + " gave " + a.note],
    camp: (a) => ["Camp created", a.subject + ", " + a.note],
  };
  const recent = activity.length
    ? '<ul class="admin-list activity">' +
      activity
        .map((a) => {
          const [label, text] = wording[a.kind](a);
          return '<li class="' + a.kind + '"><div class="grow"><strong>' + label + "</strong><small>" + esc(text) + "</small></div><time>" + adminMoment(a.at) + "</time></li>";
        })
        .join("") +
      "</ul>"
    : '<p class="quiet">No activity yet.</p>';

  $("#workspace").innerHTML =
    heading("Overview", new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: zone }), btn("＋ Create user", "new-user", "", "", "")) +
    '<section aria-label="Needs attention" class="attention-row">' + attention + "</section>" +
    '<section aria-label="Key figures" class="figures">' + figures + "</section>" +
    '<div class="admin-grid wide-left">' +
    adminPanel("Waiting for verification", waiting, queue.length ? adminLink("requests", { verification: "pending" }, "See all") : "") +
    adminPanel("Upcoming camps", upcoming, btn("All camps", "nav", "camps")) +
    "</div>" +
    '<div class="admin-grid">' +
    adminPanel("Activity by month", '<div id="chart-monthly"></div>', btn("Full report", "nav", "reports")) +
    adminPanel("Ready donors and open requests by blood group", '<div id="chart-supply"></div>', btn("Donors", "nav", "donors")) +
    "</div>" +
    adminPanel("Recent activity", recent);

  adminMonthlyChart(monthly.data);
  adminChart($("#chart-supply"), supply.map((s) => ({ label: s.label, name: "Blood group " + s.label, values: [s.open_requests, s.ready_donors] })), ["Open requests", "Ready donors"]);
}
const adminPanel = (name, body, action = "") =>
  '<section class="admin-panel"><header><h2>' + name + "</h2>" + action + "</header>" + body + "</section>";

/* ---------- Charts ---------- */
function adminMonthlyChart(rows) {
  adminChart(
    $("#chart-monthly"),
    rows.map((m) => {
      const month = new Date(m.month + "-01T00:00:00");
      return {
        label: month.toLocaleDateString("en-GB", { month: "short" }),
        name: month.toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
        values: [m.requests, m.donations],
      };
    }),
    ["Requests", "Donations"],
  );
}
/* Two-series column chart. Redraws to fit its panel, so labels stay readable on phones. */
function adminChart(box, rows, names) {
  box.className = "admin-chart";
  box.innerHTML =
    '<div class="legend">' + names.map((n, i) => '<span class="series-' + i + '">' + esc(n) + "</span>").join("") + '</div><div class="plot"></div><div class="tip" hidden></div>';
  const plot = $(".plot", box), tip = $(".tip", box);
  const max = Math.max(...rows.flatMap((r) => r.values), 0);
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].find((s) => max / s <= 4) || Math.ceil(max / 4);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const H = 220, left = 30, base = H - 26, head = 10;
  const y = (v) => base - (v / top) * (base - head);
  function draw() {
    const W = Math.round(plot.clientWidth);
    if (!W) return;
    const band = (W - left) / rows.length, bar = Math.min(24, Math.max(3, (band * 0.62 - 2) / 2));
    const every = Math.ceil(30 / band);
    let svg = "";
    for (let v = 0; v <= top; v += step)
      svg += '<line class="grid" x1="' + left + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="tick" x="' + (left - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + "</text>";
    rows.forEach((r, i) => {
      const middle = left + band * (i + 0.5);
      svg += '<g class="band" tabindex="0" data-i="' + i + '" role="img" aria-label="' + esc(r.name + ": " + names.map((n, k) => r.values[k] + " " + n.toLowerCase()).join(", ")) + '"><rect class="hit" x="' + (middle - band / 2) + '" y="' + head + '" width="' + band + '" height="' + (base - head) + '"/>';
      r.values.forEach((v, k) => {
        if (!v) return;
        const x = k ? middle + 1 : middle - 1 - bar, h = base - y(v), c = Math.min(4, bar / 2, h);
        svg += '<path class="series-' + k + '" d="M' + x + " " + base + "v" + -(h - c) + "q0 " + -c + " " + c + " " + -c + "h" + (bar - 2 * c) + "q" + c + " 0 " + c + " " + c + "v" + (h - c) + 'z"/>';
      });
      svg += "</g>";
      if (i % every === 0) svg += '<text class="tick" x="' + middle + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(r.label) + "</text>";
    });
    plot.innerHTML = '<svg width="' + W + '" height="' + H + '" role="group" aria-label="' + esc(names.join(" and ")) + '">' + svg + "</svg>";
  }
  function show(e) {
    const g = e.target.closest?.(".band");
    if (!g) return hide();
    const r = rows[g.dataset.i];
    tip.innerHTML = "<b>" + esc(r.name) + "</b>" + names.map((n, k) => '<span class="series-' + k + '"><strong>' + r.values[k] + "</strong> " + esc(n) + "</span>").join("");
    tip.hidden = false;
    const hit = $(".hit", g).getBoundingClientRect(), frame = box.getBoundingClientRect();
    const x = hit.left - frame.left + hit.width / 2 - tip.offsetWidth / 2;
    tip.style.left = Math.max(0, Math.min(x, frame.width - tip.offsetWidth)) + "px";
  }
  const hide = () => (tip.hidden = true);
  plot.addEventListener("pointermove", show);
  plot.addEventListener("pointerdown", show);
  plot.addEventListener("focusin", show);
  plot.addEventListener("pointerleave", hide);
  plot.addEventListener("focusout", hide);
  draw();
  let width = plot.clientWidth;
  new ResizeObserver(() => {
    if (plot.clientWidth === width) return;
    width = plot.clientWidth;
    hide();
    draw();
  }).observe(plot);
}

/* ---------- Lists ---------- */
function adminToolbar() {
  const pick = (name, label, options) =>
    '<select name="' + name + '" aria-label="' + label + '"><option value="">' + label + "</option>" +
    options.map(([v, t]) => '<option value="' + esc(v) + '"' + (query[name] === v ? " selected" : "") + ">" + esc(t) + "</option>").join("") +
    "</select>";
  const search = (hint) => '<input type="search" name="q" aria-label="' + hint + '" placeholder="' + hint + '" maxlength="120" value="' + esc(query.q) + '">';
  const district = '<input name="district" list="districts" maxlength="80" aria-label="District" placeholder="District" value="' + esc(query.district) + '">';
  const blood = pick("blood_group", "All blood groups", groups.map((g) => [g, g]));
  const named = (list) => list.map((v) => [v, title(v)]);
  const controls = {
    requests:
      search("Search patient or hospital") + district + blood +
      pick("urgency", "Any urgency", named(["critical", "urgent", "normal"])) +
      pick("status", "All statuses", named(["pending", "verified", "in_progress", "completed", "closed", "rejected"])) +
      pick("verification", "Checked or not", [["pending", "Not checked yet"], ["verified", "Verified"], ["rejected", "Rejected"]]) +
      pick("scope", "Any date", [["open", "Open and in date"], ["overdue", "Past required date"]]),
    camps:
      search("Search camp or venue") + district +
      pick("status", "All statuses", named(["upcoming", "completed", "cancelled"])) +
      pick("scope", "Any date", [["open", "Still to come"], ["overdue", "Past, not closed"]]) +
      '<input name="date" type="date" aria-label="Camp date" value="' + esc(query.date) + '">',
    history: district + blood,
    users:
      search("Search name or email") +
      pick("role", "All roles", named(["donor", "requester", "organizer", "admin"])) +
      pick("active", "Any account status", [["true", "Active"], ["false", "Deactivated"]]),
    donors:
      search("Search name, email or phone") + district + blood +
      pick("eligible", "Any eligibility", [["true", "Eligible"], ["false", "Waiting period"]]) +
      pick("available", "Any availability", [["true", "Available"], ["false", "Unavailable"]]),
  }[current];
  return '<form id="filters" class="toolbar">' + controls + '<button class="button secondary">Apply</button>' +
    (filtered() ? btn("Clear filters", "clear-filters", "", 'type="button"', "text") : "") + "</form>";
}
/* Returns null for sections that use the shared table. */
function adminRows(rows) {
  const manage = (id) => btn("Manage →", "admin-user", id);
  if (current === "requests")
    return table(
      ["Patient / Hospital", "Group", "District", "Required", "Progress", "Status", ""],
      rows.map((r) => {
        const live = ["pending", "verified", "in_progress"].includes(r.status), late = live && r.required_date < day();
        return [
          esc(r.patient_name) + "<small>" + esc(r.hospital_name) + "</small>",
          '<span class="blood">' + esc(r.blood_group) + "</span>",
          esc(r.district),
          date(r.required_date) + (late ? '<small class="late">Past its date</small>' : ""),
          r.fulfilled_bags + "\u00a0/\u00a0" + r.bags + "\u00a0bags",
          '<span class="badges">' + badge(r.status) + badge(r.urgency) + (live && r.status !== "pending" && r.verification_status === "pending" ? badge("not_verified") : "") + "</span>",
          '<div class="actions">' + btn("Review →", "request-detail", r.id) + (live && r.verification_status === "pending" && !late ? btn("Verify", "verify", r.id, 'data-seen="' + esc(r.updated_at) + '"', "small") : "") + "</div>",
        ];
      }),
      emptyList(),
    );
  if (current === "users")
    return table(
      ["Name / Email", "Role", "District", "Joined", "Account", ""],
      rows.map((u) => [
        esc(u.name) + "<small>" + esc(u.email) + "</small>",
        esc(title(u.role)),
        esc(u.district),
        date(u.created_at),
        badge(u.is_active ? "active" : "deactivated"),
        manage(u.id),
      ]),
      emptyList(),
    );
  if (current === "donors")
    return table(
      ["Donor / Phone", "Group", "District", "Last donation", "Eligibility", "Availability", ""],
      rows.map((d) => [
        esc(d.name) + "<small>" + esc(d.phone) + "</small>",
        '<span class="blood">' + esc(d.blood_group) + "</span>",
        esc(d.district),
        d.last_donation_date ? date(d.last_donation_date) : "Never",
        badge(d.eligible ? "eligible" : "waiting"),
        d.is_active ? (d.available ? "Available" : "Unavailable") : badge("deactivated"),
        manage(d.id),
      ]),
      emptyList(),
    );
  return null;
}

/* ---------- Reports ---------- */
let adminReportData = {};
async function adminReports(request) {
  const [districts, blood, monthly] = await Promise.all([
    api("/admin/reports/districts"),
    api("/admin/reports/blood-groups"),
    api("/admin/reports/monthly"),
  ]);
  if (request !== navigation) return;
  const totals = ["Donors", "Eligible", "Available", "Requests", "Donations"];
  const grouped = (rows) => rows.map((r) => [r.label, r.total_donors, r.eligible_donors, r.available_donors, r.blood_requests, r.completed_donations]);
  adminReportData = {
    monthly: [["Month", "Requests", "Donations", "Camps"], ...monthly.data.map((m) => [m.month, m.requests, m.donations, m.camps])],
    "blood-groups": [["Blood group", ...totals], ...grouped(blood.data)],
    districts: [["District", ...totals], ...grouped(districts.data)],
  };
  const show = (key) => {
    const [head, ...rows] = adminReportData[key];
    return table(head, rows.map((r) => r.map(esc)));
  };
  const save = (key) => btn("Download CSV", "admin-csv", key);
  $("#workspace").innerHTML =
    heading("Reports", "Live figures from the database. Eligible and available count active donors only.") +
    adminPanel("Last 12 months", '<div id="chart-monthly"></div>' + show("monthly"), save("monthly")) +
    adminPanel("By blood group", show("blood-groups"), save("blood-groups")) +
    adminPanel("By district", show("districts"), save("districts"));
  adminMonthlyChart(monthly.data);
}
function adminDownload(key) {
  // Districts are typed by users, so stop spreadsheets from running them as formulas.
  const cell = (v) => {
    const text = String(v), safe = typeof v !== "number" && /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const csv = "\ufeff" + adminReportData[key].map((r) => r.map(cell).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "bloodlink-" + key + "-" + day() + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/* ---------- People ---------- */
function adminPassword() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  // 56 characters: values from 224 up are skipped so each one is equally likely.
  let out = "";
  while (out.length < 14)
    for (const n of crypto.getRandomValues(new Uint8Array(20))) if (n < 224 && out.length < 14) out += letters[n % 56];
  return out;
}
const adminPasswordField = (label) =>
  field("password", label, "text", adminPassword(), true, 'minlength="10" maxlength="72" autocomplete="off" spellcheck="false"') +
  '<p class="helper">Copy this now and share it privately. It cannot be shown again.</p>';

async function adminUser(id) {
  const u = (await api("/admin/users/" + id)).data;
  detail = { type: "user", id, user: u };
  const facts = [
    ["Email", u.email],
    ["Phone", u.phone],
    ["District", u.district],
    ["Joined", date(u.created_at)],
    ...(u.role === "donor"
      ? [
          ["Blood group", u.blood_group],
          ["Last donation", u.last_donation_date ? date(u.last_donation_date) : "Never"],
          ["Eligibility", u.message],
          ["Availability", u.available ? "Available to donate" : "Not available"],
        ]
      : []),
  ];
  modal(
    u.name,
    '<div class="badges">' + badge(u.role) + badge(u.is_active ? "active" : "deactivated") + "</div>" +
      '<dl class="details">' + facts.map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + esc(v) + "</dd></div>").join("") + "</dl>" +
      (Object.keys(u.totals).length
        ? '<div class="figures compact">' + Object.entries(u.totals).map(([k, v]) => '<div class="figure"><span>' + esc(title(k)) + "</span><strong>" + v + "</strong></div>").join("") + "</div>"
        : "") +
      (u.role === "admin"
        ? '<div class="notice">Admin accounts are protected and cannot be changed here. Update your own details in My profile.</div>'
        : '<div class="actions">' +
          btn("Edit contact details", "admin-edit", id) +
          (u.role === "donor" ? btn("Correct donor record", "admin-donor", id) : "") +
          btn("Reset password", "admin-password", id) +
          btn(u.is_active ? "Deactivate account" : "Reactivate account", "status-user", id, 'data-active="' + u.is_active + '"', u.is_active ? "danger small" : "small") +
          "</div>"),
  );
}
function adminNewUser() {
  modal(
    "Create a user",
    form(
      "admin-create",
      '<div class="grid two">' +
        select("role", "Role", ["donor", "requester", "organizer"], "donor") +
        field("name", "Full name / Organization") +
        field("email", "Email", "email", "", true, 'autocomplete="off"') +
        field("phone", "Phone", "tel") +
        field("district", "District") +
        '<div class="donor-only">' + select("blood_group", "Blood group", groups, "A+") + "</div>" +
        '<div class="donor-only">' + field("last_donation_date", "Last donation (leave empty if never)", "date", "", false, 'max="' + day() + '"') + "</div>" +
        "</div>" +
        adminPasswordField("Temporary password"),
    ),
  );
  const f = $("#modal-body form");
  f.elements.role.addEventListener("change", () => {
    for (const el of f.querySelectorAll(".donor-only")) {
      el.hidden = f.elements.role.value !== "donor";
      el.querySelector("input, select").disabled = el.hidden;
    }
  });
}
/* Handles admin-only buttons. Returns true when the click has been dealt with. */
async function adminAction(a, el) {
  const id = el.dataset.id, u = detail.user;
  if (a === "admin-open") {
    query = { ...JSON.parse(el.dataset.query), page: 1 };
    await go(id, false, true);
  } else if (a === "admin-csv") adminDownload(id);
  else if (a === "admin-user") await adminUser(id);
  else if (a === "new-user") adminNewUser();
  else if (a === "admin-edit")
    modal("Edit " + u.name, form("admin-profile", field("name", "Name", "text", u.name) + field("phone", "Phone", "tel", u.phone) + field("district", "District", "text", u.district), id));
  else if (a === "admin-password")
    modal("Reset password for " + u.name, form("admin-password", adminPasswordField("New password") + '<p class="helper">Saving logs the user out everywhere.</p>', id));
  else if (a === "admin-donor")
    modal(
      "Correct donor record for " + u.name,
      form(
        "admin-donor",
        '<div class="grid two">' +
          select("blood_group", "Blood group", groups, u.blood_group) +
          field("last_donation_date", "Last donation (empty if never)", "date", u.last_donation_date || "", false, 'max="' + day() + '"') +
          select("available", "Available to donate", ["yes", "no"], u.available ? "yes" : "no") +
          '</div><p class="helper">This changes who the donor is matched with. Donations already confirmed keep their original blood group.</p>',
        id,
      ),
    );
  else return false;
  return true;
}
/* Turns an admin form into an API call. */
function adminSubmission(kind, id, data) {
  if (kind === "admin-profile") return ["/admin/users/" + id, "PUT", data];
  if (kind === "admin-password") return ["/admin/users/" + id + "/password", "PUT", { new_password: data.password }];
  if (kind === "admin-donor")
    return ["/admin/users/" + id + "/donor", "PUT", { ...data, last_donation_date: data.last_donation_date || null, available: data.available === "yes" }];
  if (data.role !== "donor") {
    delete data.blood_group;
    delete data.last_donation_date;
  } else data.last_donation_date = data.last_donation_date || null;
  return ["/admin/users", "POST", data];
}
