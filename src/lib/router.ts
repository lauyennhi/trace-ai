import { useEffect, useState, useCallback } from "react";

const NAV_EVENT = "trace:navigate";

function normalizeTarget(raw: string): string {
  const trimmed = (raw || "/").trim();
  const withoutHash = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  if (!withoutHash) return "/";
  return withoutHash.startsWith("/") ? withoutHash : `/${withoutHash}`;
}

function readAndNormalizeLocation(): string {
  if (typeof window === "undefined") return "/";

  // Seamless backward compatibility with legacy #/... hash URLs
  if (window.location.hash.startsWith("#/")) {
    const cleanFromHash = normalizeTarget(window.location.hash.slice(1));
    window.history.replaceState(null, "", cleanFromHash);
    return cleanFromHash;
  }
  if (window.location.hash === "#") {
    const current = (window.location.pathname || "/") + (window.location.search || "");
    window.history.replaceState(null, "", current);
    return current;
  }

  return (window.location.pathname || "/") + (window.location.search || "");
}

/** Imperative navigation helper usable outside React hooks as well as inside `useHashRoute`. */
export function navigateTo(to: string): void {
  if (typeof window === "undefined") return;
  const target = normalizeTarget(to);
  const current = (window.location.pathname || "/") + (window.location.search || "");
  if (current !== target || window.location.hash) {
    window.history.pushState(null, "", target);
  }
  window.dispatchEvent(new CustomEvent(NAV_EVENT));
}

/**
 * Clean History API router (`/course/...`, `/privacy-academic`, `/p/:token`)
 * with 100% seamless backward compatibility for `#/...` hash links and `?share=` query links.
 * Keeps export name `useHashRoute` for compatibility across the app.
 */
export function useHashRoute() {
  const [path, setPath] = useState<string>(() => readAndNormalizeLocation());

  useEffect(() => {
    const sync = () => setPath(readAndNormalizeLocation());
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    window.addEventListener(NAV_EVENT, sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener(NAV_EVENT, sync);
    };
  }, []);

  const navigate = useCallback((to: string) => {
    navigateTo(to);
  }, []);

  return { path, navigate };
}

export type Route =
  | { name: "home" }
  | { name: "courses" }
  | { name: "todo" }
  | { name: "profile" }
  | { name: "lab" }
  | { name: "tracemate" }
  | { name: "privacy" }
  | { name: "public_profile"; token: string }
  | { name: "admin"; tab?: string }
  | { name: "course"; courseId: string; tab?: string }
  | { name: "assignment"; courseId: string; assignmentId: string }
  | { name: "submission"; courseId: string; assignmentId: string; submissionId: string };

export function parseRoute(path: string): Route {
  const [clean, queryString = ""] = path.split("?");
  if (queryString) {
    const qs = new URLSearchParams(queryString);
    const share = qs.get("share");
    if (share && share.trim()) {
      return { name: "public_profile", token: share.trim() };
    }
  }

  const p = clean.split("/").filter(Boolean);
  if (p[0] === "privacy-academic") return { name: "privacy" };
  if (p[0] === "p" && p[1]) return { name: "public_profile", token: decodeURIComponent(p[1]) };
  if (p[0] === "courses") return { name: "courses" };
  if (p[0] === "todo") return { name: "todo" };
  if (p[0] === "profile") return { name: "profile" };
  if (p[0] === "lab") return { name: "lab" };
  if (p[0] === "tracemate") return { name: "tracemate" };
  if (p[0] === "admin") return { name: "admin", tab: p[1] };
  if (p[0] === "course" && p[1]) {
    if (p[2] === "assignment" && p[3]) {
      if (p[4] === "submission" && p[5]) {
        return { name: "submission", courseId: p[1], assignmentId: p[3], submissionId: p[5] };
      }
      return { name: "assignment", courseId: p[1], assignmentId: p[3] };
    }
    return { name: "course", courseId: p[1], tab: p[2] };
  }
  return { name: "home" };
}
