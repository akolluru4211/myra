// Source contracts for the student shell and compiled cream-and-forest theme.
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const postcss = require("postcss");
const tailwind = require("tailwindcss");
const loadConfig = require("tailwindcss/loadConfig");

const root = path.resolve(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, "src", file), "utf8");
const config = path.join(root, "tailwind.config.ts");
const { colors, boxShadow, borderRadius } = loadConfig(config).theme.extend;
const css = read("app/globals.css");
const tokens = read("styles/tokens.css");
const layout = read("app/layout.tsx");
const shell = read("components/AppShell.tsx");
const dock = read("components/layout/CurvySideDock.tsx");
const navbar = read("components/layout/ModernEdworldNavbar.tsx");
const variables = {};
postcss.parse(tokens).walkRules(":root", (rule) => {
  if (rule.parent.params === "print") return;
  rule.walkDecls(/^--/, ({ prop, value }) => { variables[prop] = value; });
});

async function compile(utilities) {
  const result = await postcss([tailwind(config)]).process(
    ".sample { @apply " + utilities + "; }", { from: undefined }
  );
  return result.css;
}

describe("Cream, forest and mint design tokens", () => {
  it("keeps canvas and secondary surfaces distinct", () => {
    assert.deepEqual(colors.canvas, { DEFAULT: "var(--background)", subtle: "var(--surface-muted)" });
  });
  it("binds light card surfaces to shared tokens", () => {
    assert.equal(colors.card, "rgb(var(--card-rgb) / <alpha-value>)");
    assert.equal(variables["--card"], "#fbfdf8");
  });
  it("maps legacy buttons to forest green", () => {
    assert.equal(colors.periwinkle.DEFAULT, colors.gold.DEFAULT);
    assert.equal(colors.periwinkle.hover, colors.gold.dark);
  });
  it("uses distinct forest tones for status labels", () => {
    assert.equal(colors.status.success, colors.gold.DEFAULT);
    assert.equal(colors.status.error, colors.forest.DEFAULT);
    assert.notEqual(colors.status["mint-bg"], colors.status.mint);
  });
  it("distinguishes floating and card shadows", () => {
    assert.match(boxShadow["ambient-card"], /0 10px 30px rgba\(15, 107, 91, 0.06\)/);
    assert.match(boxShadow["ambient-float"], /0 20px 40px rgba\(15, 107, 91, 0.09\)/);
  });
  it("defines the large radius steps", () => {
    assert.equal(borderRadius["3xl"], "1.5rem");
    assert.equal(borderRadius["4xl"], "2rem");
  });
  it("compiles canvas backgrounds", async () => {
    assert.match(await compile("bg-canvas"), /background-color: var\(--background\)/);
  });
  it("compiles the forest accent for legacy utilities", async () => {
    assert.match(await compile("bg-periwinkle"), /background-color: rgb\(15 107 91/);
  });
  it("keeps translucent brand and canvas utilities available", async () => {
    const result = await compile("bg-brand/10 text-foreground/80");
    assert.match(result, /background-color: rgb\(var\(--brand-rgb\) \/ 0.1\)/);
    assert.match(result, /color: rgb\(var\(--foreground-rgb\) \/ 0.8\)/);
  });
  it("compiles ambient card shadows", async () => {
    assert.match(await compile("shadow-ambient-card"), /0 10px 30px rgba\(15, 107, 91, 0.06\)/);
  });
  it("compiles the card radius", async () => {
    assert.match(await compile("rounded-3xl"), /border-radius: 1.5rem/);
  });
  it("compiles composite card utilities together", async () => {
    const result = await compile("bg-card rounded-3xl shadow-ambient-card");
    assert.match(result, /background-color: rgb\(var\(--card-rgb\)/);
    assert.match(result, /border-radius: 1.5rem/);
    assert.match(result, /box-shadow: .+var\(--tw-shadow\)/);
  });
  it("sets readable foreground and background tokens", () => {
    assert.equal(variables["--foreground"], "#0b1d17");
    assert.equal(variables["--background"], "#f3f1e8");
  });
  it("sets forest selection with light ink", () => {
    assert.match(css, /html body ::selection\s*\{\s*background: var\(--brand\);\s*color: var\(--brand-ink\)/);
  });
  it("applies the shared brand to primary actions", () => {
    assert.match(css, /body :is\(\.btn-primary,[^{]*\.btn-pill-primary,[^{]*\{[^}]*--theme-copy: var\(--brand-ink\);[^}]*background: var\(--brand\)/);
  });
  it("uses muted backgrounds for secondary actions", () => {
    assert.match(css, /body :is\(\.btn-secondary,[^{]*\.btn-pill-secondary,[^{]*\{[^}]*background: var\(--surface-muted\)[^}]*color: var\(--brand\)/);
  });
  it("ensures touch controls have a 44px minimum", () => {
    assert.match(css, /\.touch-target\s*\{[^}]*min-height: 44px;[^}]*min-width: 44px;/);
  });
});

describe("Global student shell", () => {
  it("uses semantic colors on the body", () => {
    assert.match(layout, /<body className="[^"]*bg-background text-foreground/);
  });
  it("uses the shared brand in workspace selection", () => {
    assert.match(shell, /student-workspace[^\n]*selection:bg-brand selection:text-white/);
  });
  it("prevents hardcoded light overrides on the root body", () => {
    assert.doesNotMatch(layout, /<body[^>]*bg-white/);
  });
  it("keeps page content inside AppShell", () => {
    assert.ok(layout.includes("<AppShell>{children}</AppShell>"));
  });
  it("uses foreground and background on the student workspace", () => {
    assert.match(shell, /student-workspace[^>]*bg-background text-foreground/);
  });
  it("provides a keyboard-reachable skip link", () => {
    assert.match(shell, /href="#main-content"\s+className="sr-only focus:not-sr-only/);
  });
  it("connects the sidebar trigger to shell state", () => {
    assert.match(shell, /<CurvySideDock expanded=\{sidebarOpen\} onToggle=\{\(\) => setSidebarOpen\(\(open\) => !open\)\}/);
  });
  it("shares expansion state with the top navigation", () => {
    assert.ok(shell.includes("<ModernEdworldNavbar sidebarVisible={sidebarOpen} />"));
  });
  it("returns authentication content before rendering workspace chrome", () => {
    assert.match(shell, /if \([^)]*isLandingPage[^)]*\) \{\s*return \([\s\S]*?\{children\}[\s\S]*?<CurvySideDock/);
  });
  it("mounts consent, reconsent, and client protection", () => {
    for (const tag of ["<CookieConsentBanner", "<ReconsentModal", "<AegisClientShield"]) {
      assert.ok(shell.includes(tag), tag);
    }
  });
  it("labels the fixed desktop navigation", () => {
    assert.match(dock, /aria-label="Student navigation"[\s\S]*?hidden lg:flex fixed inset-y-0 left-0/);
  });
  it("separates navigation from content", () => {
    assert.ok(dock.includes("border-r border-border bg-card text-foreground"));
  });
  it("exposes a 48px dashboard target and its active state", () => {
    assert.match(dock, /href="\/dashboard"[\s\S]*?aria-current=\{pathname === "\/dashboard" \? "page" : undefined\}[\s\S]*?w-12 h-12/);
  });
  it("includes core workspaces as real navigation destinations", () => {
    for (const slug of ["daily", "leaderboard", "squads", "projects", "interviews", "resumes", "jobs", "internships"]) {
      assert.ok(dock.includes('href: "/' + slug + '", label:'), slug);
    }
  });
  it("allows long lists of destinations to scroll", () => {
    assert.match(dock, /<nav [^>]*overflow-y-auto/);
  });
  it("labels links even in collapsed mode", () => {
    assert.match(dock, /href=\{item.href\}\s+title=\{item.label\}\s+aria-label=\{item.label\}/);
  });
  it("keeps the student header on the shared canvas with a bottom border", () => {
    assert.match(navbar, /student-app-header[^\n]*border-b[^\n]*bg-background\/95/);
  });
  it("links the mobile logo to the correct home page", () => {
    assert.match(navbar, /href=\{user \? "\/dashboard" : "\/"\} aria-label="EdWorld Co. home"[^>]*lg:hidden/);
  });
  it("associates the tools search input with its label", () => {
    assert.ok(navbar.includes('htmlFor="browse-tools-search"'));
    assert.ok(navbar.includes('id="browse-tools-search"'));
  });
  it("offers role-scoped notifications to signed-in students", () => {
    assert.ok(navbar.includes("{user && <RoleScopedNotifications />}"));
  });
  it("publishes the dashboard Myra event", () => {
    assert.ok(read("app/dashboard/page.tsx").includes('window.dispatchEvent(new CustomEvent("edworld:open-myra", { detail: { prompt, quickAction } }))'));
  });
  it("provides an accessible drawer with Escape dismissal", () => {
    assert.match(navbar, /if \(e.key === "Escape"\) \{\s*setIsRightDrawerOpen\(false\)/);
    assert.match(navbar, /role="dialog"\s+aria-modal=\{isRightDrawerOpen \|\| undefined\}/);
    assert.ok(navbar.includes('aria-labelledby="student-menu-title"'));
    assert.ok(navbar.includes('id="student-menu-title"'));
  });
});

describe("Responsive layout and interactions", () => {
  it("expands the sidebar at wide desktop widths", () => {
    assert.ok(dock.includes('expanded ? "w-60 px-3 xl:w-[17rem]" : "w-20 px-2"'));
  });
  it("matches the sidebar width at each breakpoint", () => {
    assert.ok(shell.includes('sidebarOpen ? "lg:pl-60 xl:pl-[17rem]" : "lg:pl-20"'));
  });
  it("keeps account and drawer controls touch accessible", () => {
    for (const label of ["Account menu", "Close navigation menu"]) {
      const button = navbar.split("<button").find((fragment) => fragment.split("</button>")[0].includes('aria-label="' + label + '"'));
      assert.ok(button && button.split("</button>")[0].includes("touch-target"), label);
    }
  });
  it("hides desktop-only navigation below lg", () => {
    assert.ok(dock.includes("hidden lg:flex"));
  });
  it("targets a focusable main element", () => {
    assert.match(shell, /<main\s+id="main-content"\s+tabIndex=\{-1\}/);
  });
  it("highlights the active route with a brand inset", () => {
    assert.ok(dock.includes("bg-[var(--brand-wash)] shadow-[inset_2px_0_var(--brand)]"));
  });
  it("reports the navigation toggle state", () => {
    assert.match(dock, /aria-expanded=\{expanded\}\s+aria-controls="desktop-side-menu-links"/);
    assert.ok(dock.includes('<nav id="desktop-side-menu-links"'));
  });
  it("separates the profile shortcut from the navigation list", () => {
    assert.match(dock, /<\/nav>[\s\S]*?border-t border-\[var\(--border\)\][\s\S]*?href="\/profile"/);
  });
  it("limits long content to the main workspace", () => {
    assert.match(shell, /<main[\s\S]*?min-w-0 max-w-full overflow-x-hidden/);
  });
  it("supports reduced motion in the drawer", () => {
    assert.ok(navbar.includes("transition-transform duration-300 ease-out motion-reduce:transition-none"));
  });
});

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map((pair) => {
    const c = parseInt(pair, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("Workspace color contrast", () => {
  for (const [foreground, background] of [
    ["--foreground", "--background"],
    ["--foreground", "--card"],
    ["--text-muted", "--background"],
    ["--brand", "--brand-wash"],
    ["--brand-ink", "--brand"],
  ]) {
    it(foreground + " on " + background + " has at least 4.5:1 contrast", () => {
      const a = luminance(variables[foreground]);
      const b = luminance(variables[background]);
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5);
    });
  }
});

it("keeps downloadable student ID artwork independent of page CSS variables", () => {
  const source = read("components/profile/EdworldDigitalIdCard.tsx");
  const artwork = source.slice(source.indexOf("{/* Hidden High-Res SVG Template"));
  assert.ok(artwork.includes('fill="#0f3d36"'));
  assert.ok(!artwork.includes("var(--"), "serialized SVG must retain its colors outside the app");
});
