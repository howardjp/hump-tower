import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";

test("control room boots, builds eight routes, and starts a shift", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const page = new JSDOM(html, {
    url: "https://queen-city-yard.test/",
    pretendToBeVisual: true
  });

  globalThis.window = page.window;
  globalThis.document = page.window.document;
  globalThis.localStorage = page.window.localStorage;
  globalThis.HTMLElement = page.window.HTMLElement;
  globalThis.SVGElement = page.window.SVGElement;
  globalThis.requestAnimationFrame = () => 0;

  await import(`../src/main.js?ui-smoke=${Date.now()}`);

  assert.equal(document.querySelectorAll(".block-button").length, 8);
  assert.equal(document.querySelectorAll(".classification-rail").length, 8);
  assert.match(document.querySelector("#next-car").textContent, /BLOCK FOR/);

  document.querySelector("#start-button").click();
  assert.equal(document.querySelector("#intro-overlay").classList.contains("active"), false);

  document.querySelector('[data-track="6"].block-button').click();
  assert.equal(document.querySelector('[data-track="6"].block-button').getAttribute("aria-checked"), "true");
  assert.equal(document.querySelectorAll(".block-button.active").length, 1);

  page.window.close();
});
