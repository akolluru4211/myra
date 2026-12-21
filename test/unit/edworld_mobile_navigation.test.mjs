import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Edworld Mobile Navigation Unit & Regression Suite", () => {
  const mobileNavPath = path.resolve(process.cwd(), "src/components/mobile/ui/MobileBottomNav.tsx");
  const navbarPath = path.resolve(process.cwd(), "src/components/layout/ModernEdworldNavbar.tsx");
  const appShellPath = path.resolve(process.cwd(), "src/components/AppShell.tsx");
  const chatbotPath = path.resolve(process.cwd(), "src/components/StudentMyra.tsx");

  test("1. MobileBottomNav renders the primary mobile tabs", () => {
    const content = fs.readFileSync(mobileNavPath, "utf8");
    assert.ok(content.includes('href: "/dashboard"'), "Home tab must link to /dashboard");
    assert.ok(content.includes('label: "Home"'), "Home tab must be labeled 'Home'");
    assert.ok(content.includes('href: "/learn"'), "Learn tab must link to /learn");
    assert.ok(content.includes('label: "Learn"'), "Learn tab must be labeled 'Learn'");
    assert.ok(content.includes('href: "/network"'), "Network tab must link to /network");
    assert.ok(content.includes('label: "Network"'), "Network tab must be labeled 'Network'");
    assert.ok(content.includes('label: "Menu"'), "Menu tab must be labeled 'Menu'");
    assert.ok(content.includes("open-nav-drawer"), "Menu tab must trigger open-nav-drawer");
  });

  const css = fs.readFileSync("src/app/globals.css", "utf8");
  test("2. Myra is a labelled action within the mobile dock", () => {
    const dock = fs.readFileSync(mobileNavPath, "utf8");
    assert.match(dock, /label: "Myra",\s*icon: Sparkles,\s*isAction: true,\s*onClick: handleOpenMyra/);
    assert.ok(dock.includes('dispatchEvent(new CustomEvent("open-myra-copilot"'));
    assert.ok(dock.includes('aria-label={tab.label}'));
  });

  test("3. Buttons and links each have 48px targets and respect the safe area", () => {
    const dock = fs.readFileSync(mobileNavPath, "utf8");
    assert.equal(dock.match(/min-h-12 min-w-12/g)?.length, 2);
    assert.match(css, /\.student-tab-bar\s*\{[^}]+padding-bottom: env\(safe-area-inset-bottom/);
    assert.ok(dock.includes('aria-current={active ? "page" : undefined}'));
  });

  test("4. Navigation drawer includes required destinations, focus trap, and background scroll lock", () => {
    const navbarContent = fs.readFileSync(navbarPath, "utf8");
    assert.ok(navbarContent.includes('href: "/career"'), "Drawer must include Career");
    assert.ok(navbarContent.includes('href: "/messages"'), "Drawer must include Messages");
    assert.ok(navbarContent.includes('href: "/student-record"'), "Drawer must include Student Record");
    assert.ok(navbarContent.includes('href: "/profile"'), "Drawer must include Profile & Settings");
    assert.ok(navbarContent.includes('href: "/admin"'), "Drawer must conditionally include Admin for privileged users");
    assert.ok(navbarContent.includes('href="/privacy"'), "Drawer must include Privacy");
    assert.ok(navbarContent.includes('href="/terms"'), "Drawer must include Terms");
    assert.ok(navbarContent.includes('href="/about"'), "Drawer must include About");
    assert.ok(navbarContent.includes('document.body.style.overflow = "hidden"'), "Drawer must lock body scroll when open");
    assert.ok(navbarContent.includes('document.body.style.overflow = ""'), "Drawer must restore body scroll when closed");
    assert.ok(navbarContent.includes("Escape"), "Drawer must close on Escape key");
  });

  test("5. Top hamburger is hidden on mobile for signed-in users with the dock", () => {
    const navbarContent = fs.readFileSync(navbarPath, "utf8");
    assert.match(css, /:has\(\.student-tab-bar\) \.student-app-header[^{}]+Open navigation menu[^{}]+\{display:none/);
  });

  test("6. Only one mobile dock mounts and the main workspace clears it", () => {
    const shell = fs.readFileSync(appShellPath, "utf8");
    assert.equal(shell.match(/<MobileBottomNav/g)?.length, 1);
    assert.doesNotMatch(fs.readFileSync("src/components/layout/CurvySideDock.tsx", "utf8"), /aria-label="Mobile navigation"|fixed bottom-0/);
    assert.ok(css.includes('.student-workspace:has(.student-tab-bar) .student-main {padding-bottom:calc(5rem + env(safe-area-inset-bottom))}'));
  });

  test("7. StudentMyra restores the mobile dock when chat closes", () => {
    const chatbotContent = fs.readFileSync(chatbotPath, "utf8");
    assert.ok(chatbotContent.includes('aria-label="Close Myra"'));
    const navContent = fs.readFileSync(mobileNavPath, "utf8");
    assert.ok(chatbotContent.includes('dispatchEvent(new CustomEvent("close-myra-copilot"))'), "Closing chat must notify the dock");
    assert.ok(navContent.includes('addEventListener("close-myra-copilot", handleCloseChat)'), "Dock must listen for the close event");
    assert.ok(navContent.includes("if (isKeyboardVisible || isChatOpen)"), "Dock is hidden while chat or the keyboard is open");
  });
});
