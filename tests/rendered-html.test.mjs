import assert from "node:assert/strict";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${path}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`http://localhost${path}`, { headers:{ accept:"text/html" } }), { ASSETS:{ fetch:async()=>new Response("Not found",{status:404}) } }, { waitUntil(){}, passThroughOnException(){} });
}

test("new devices see only sign-in and the privacy link", async () => {
  const response=await render();
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/<title>Forge — Guided Workout Log<\/title>/i);
  assert.match(html,/Continue with Google/);
  assert.match(html,/href="\/privacy"/);
  assert.doesNotMatch(html,/PDF TO GOOGLE SHEETS|Forge sections|Manage access|type="file"/);
  assert.doesNotMatch(html,/>4 DAYS|>6 DAYS|strength4|glute6/);
  assert.doesNotMatch(html,/Building your site/);
});

test("privacy policy describes Google Drive and PDF conversion", async () => {
  const response=await render("/privacy");
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/save source workout PDFs/i);
  assert.match(html,/sends that document to OpenAI/i);
  assert.match(html,/remain in your Google Drive until you delete them/i);
});
