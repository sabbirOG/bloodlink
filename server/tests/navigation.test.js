const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readdirSync } = require("node:fs");
const path = require("node:path");
const request = require("supertest");
const app = require("../src/app");

const client = path.resolve(__dirname, "../../client");
const pages = readdirSync(path.join(client, "pages")).filter(name => name.endsWith(".html"));
const base = "http://localhost";

test("short page addresses preserve the query and lead to the existing page", async () => {
  for (const file of pages) {
    const name = file.slice(0, -5);
    for (const start of ["/" + name, "/pages/" + name + "/"]) {
      const query = "?group=AB%2B&role=donor";
      await request(app).get(start + query).expect(308).expect("Location", "/pages/" + file + query);
    }
  }
});

test("missing page returns a 404 with usable recovery links", async () => {
  const result = await request(app).get("/no-such-page").set("Accept", "text/html").expect(404);
  assert.match(result.text, /href="\/"/);
  assert.match(result.text, /href="\/pages\/dashboard\.html"/);
});

test("local links, assets and section fragments resolve across the public site", async () => {
  const responses = new Map();
  async function load(pathname) {
    if (!responses.has(pathname)) {
      const response = await request(app).get(pathname).expect(200);
      responses.set(pathname, response.text || "");
    }
    return responses.get(pathname);
  }
  for (const address of ["/", "/404.html", ...pages.map(name => "/pages/" + name)]) {
    const html = await load(address);
    for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
      const url = new URL(match[1].replaceAll("&amp;", "&"), base + address);
      if (url.origin !== base) continue;
      const target = await load(url.pathname + url.search);
      if (url.hash && url.pathname !== "/pages/dashboard.html") {
        assert.ok(target.includes('id="' + url.hash.slice(1) + '"'), address + " links to " + url.href);
      }
    }
  }
});

test("pages hosted by Vercel keep the security headers Express sends", async () => {
  const hosted = require("../../vercel.json").headers[0].headers;
  const { headers } = await request(app).get("/").expect(200);
  // Only production adds HSTS and the HTTPS upgrade rule.
  const plain = value => value.replace(/;upgrade-insecure-requests$/, "");
  for (const { key, value } of hosted) {
    if (key !== "strict-transport-security") assert.equal(plain(value), headers[key], key);
  }
});
