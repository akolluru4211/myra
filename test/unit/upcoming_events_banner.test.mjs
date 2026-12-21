import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Upcoming Events Banner Strip Implementation", () => {
  const carouselPath = path.resolve(process.cwd(), "src/components/dashboard/FeaturedEventsCarousel.tsx");
  const dashboardPath = path.resolve(process.cwd(), "src/app/dashboard/page.tsx");
  const eventsApiPath = path.resolve(process.cwd(), "src/app/api/events/route.ts");

  test("FeaturedEventsCarousel exists and implements 16:9 aspect ratio banner", () => {
    assert.ok(fs.existsSync(carouselPath), "FeaturedEventsCarousel.tsx should exist");
    const content = fs.readFileSync(carouselPath, "utf-8");

    // Check 16:9 aspect ratio
    assert.ok(
      content.includes("aspect-[16/9]") || content.includes("aspect-video"),
      "Banner image container must specify 16:9 aspect ratio"
    );

    // Check responsive widths: 1 on mobile with peek, 2 on tablet, 3 on desktop
    assert.ok(
      content.includes("w-[85vw]") || content.includes("w-[82%]"),
      "Mobile view must show 1 banner with partial peek for smooth swiping"
    );
    assert.ok(
      content.includes("sm:w-[calc(50%"),
      "Tablet view must show 2 banners"
    );
    assert.ok(
      content.includes("lg:w-[calc(33.333%"),
      "Desktop view must show 3 banners"
    );

    // Check scroll snap classes
    assert.ok(content.includes("snap-x"), "Carousel track must have horizontal snapping");
    assert.ok(content.includes("snap-start"), "Banner items must snap to start");

    // Check text fallbacks for title and date below banner
    assert.ok(content.includes("formatEventDate"), "Component must format readable event date");
    assert.ok(content.includes("Deadline:"), "Component must display readable deadline below image");

    // Check empty state handling: return null if events.length === 0
    assert.ok(
      content.includes("events.length === 0") && content.includes("return null"),
      "Component must return null to hide strip when 0 events exist"
    );

    // Check single event handling: hide arrows when events.length <= 1
    assert.ok(
      content.includes("events.length > 1"),
      "Navigation arrows must only be rendered when more than 1 event exists"
    );
  });

  test("Upcoming events follow Myra actions and link to the events page", () => {
    const content = fs.readFileSync(dashboardPath, "utf-8");
    const actions = content.indexOf("Ask Myra");
    const events = content.indexOf("Upcoming Events");
    assert.ok(actions > 0 && actions < events && events < content.indexOf('href="/opportunities"'));
    assert.ok(content.includes('today.upcomingEvents.slice(0, 3).map'));
    assert.ok(content.includes('href="/events"'));
    assert.ok(content.includes("No upcoming events listed yet."));
  });

  test("Events API filters out expired events and orders by display_order then upcoming deadline", () => {
    assert.ok(fs.existsSync(eventsApiPath), "Events API route should exist");
    const content = fs.readFileSync(eventsApiPath, "utf-8");

    // Expired event filtering
    assert.ok(
      content.includes("if (!includeExpired)") && content.includes("e.registration_deadline > NOW()") && content.includes('await workspace("events")'),
      "API must filter out expired events by default"
    );

    // Ordering
    assert.ok(
      content.includes("ORDER BY e.display_order ASC, e.registration_deadline ASC NULLS LAST"),
      "API must order by display order and upcoming deadline date"
    );
  });
});
