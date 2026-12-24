import { createRoot } from "react-dom/client";
import Forge from "../app/page";
import "../app/globals.css";

// Use the existing, development-only UI fixture flow, never a real Google login.
const url = new URL(window.location.href);
if (!url.searchParams.has("preview")) {
  url.searchParams.set("preview", "import");
}
if (!url.searchParams.has("owner")) {
  url.searchParams.set("owner", "1");
}
window.history.replaceState({}, "", url);
const root = createRoot(document.getElementById("root")!);
if (url.searchParams.get("device") === "iphone17pro") {
  // A real 402 CSS-pixel viewport for the same UI, not a duplicate mockup.
  const child = new URL(url);
  child.searchParams.delete("device");
  root.render(
    <div style={{ display: "grid", placeItems: "center", minHeight: "100dvh", padding: "12px", background: "#171717" }}>
      <iframe title="iPhone 17 Pro viewport preview" src={child.href}
        style={{ width: "min(402px, calc(100% - 2px))", height: 812, boxSizing: "content-box", border: "1px solid #514141", borderRadius: 14, background: "#070707" }} />
    </div>,
  );
} else {
  root.render(<Forge />);
}
