import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const previewRoot = fileURLToPath(new URL("./preview/", import.meta.url));

// This plugin runs only on the local preview server. All API calls are mocked;
// it has no Google credentials, database binding, or production proxy.
function previewApi(): Plugin {
  return {
    name: "forge-local-preview-api",
    configureServer(server) {
      let guests = ["guest@example.com"];
      server.middlewares.use(async (req, res, next) => {
        const path = new URL(req.url ?? "/", "http://localhost").pathname;
        if (!path.startsWith("/api/")) return next();
        const json = (status: number, body: object) => {
          res.statusCode = status;
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Cache-Control", "no-store");
          res.end(JSON.stringify(body));
        };
        if (path === "/api/google/authorize") {
          res.statusCode = 302;
          res.setHeader("Location", "/?preview=import&owner=1");
          return res.end();
        }
        if (path === "/api/google/disconnect") return json(200, { success: true });
        if (path === "/api/access") {
          if (req.method === "GET") return json(200, { accounts: guests });
          if (req.method === "POST" || req.method === "DELETE") {
            try {
              let body = "";
              for await (const chunk of req) body += chunk;
              const email = String(JSON.parse(body).email ?? "").trim().toLowerCase();
              if (!email || !email.includes("@")) return json(400, { error: "Enter a valid email." });
              guests = req.method === "POST"
                ? [...new Set([...guests, email])]
                : guests.filter(guest => guest !== email);
              return json(200, { accounts: guests });
            } catch {
              return json(400, { error: "Invalid preview request." });
            }
          }
        }
        if (path === "/api/workouts" && req.method === "POST") return json(200, { success: true });
        return json(501, { error: "This action is not available in the local sample-data preview." });
      });
    },
  };
}

export default defineConfig({
  root: previewRoot,
  publicDir: fileURLToPath(new URL("./public/", import.meta.url)),
  envDir: previewRoot,
  server: { fs: { allow: [projectRoot] } },
  plugins: [react(), previewApi()],
});
