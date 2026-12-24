import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("local preview uses the actual UI without Cloudflare or production APIs", async () => {
  const pkg=JSON.parse(await readFile(new URL("../package.json",import.meta.url),"utf8"));
  const config=await readFile(new URL("../vite.preview.config.ts",import.meta.url),"utf8");
  const entry=await readFile(new URL("../preview/main.tsx",import.meta.url),"utf8");
  const production=await readFile(new URL("../vite.config.ts",import.meta.url),"utf8");
  assert.equal(pkg.scripts.dev,"vite --config vite.preview.config.ts");
  assert.match(pkg.scripts["dev:worker"],/vinext dev/);
  assert.match(pkg.scripts.build,/vinext build/);
  assert.doesNotMatch(config, /import.*(?:cloudflare|vinext)/i);
  assert.match(config,/return json\(501/);
  assert.match(entry,/import Forge from "\.\.\/app\/page"/);
  assert.match(entry,/device.*iphone17pro/);
  assert.match(entry,/402px/);
  assert.match(production,/import\("@cloudflare\/vite-plugin"\)/);
});
