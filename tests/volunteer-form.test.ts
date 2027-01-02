import assert from "node:assert/strict";
import test from "node:test";
import { buildVolunteerMessage, volunteerMessageFields } from "../app/lib/volunteer-form";
import { heroSublines } from "../app/lib/contact-info";
import { fixedHeroCopy, pageCopy } from "../app/lib/content";
import { hasPublicContent } from "../app/lib/section-content";

test("volunteer submissions carry only contact, skills, availability and motivation", () => {
  const names = volunteerMessageFields.map(([name]) => name);
  assert.deepEqual(names, ["phone", "skills", "availability", "motivation"]);
  const message = buildVolunteerMessage((name) => (name === "motivation" ? "I want to help" : ""));
  assert.equal(message, "Phone: —\nSkills: —\nAvailability: —\nMotivation: I want to help");
  assert.doesNotMatch(message, /nationality|origin|residence|address|LGA/i);
});

test("public copy avoids unverified sponsorship and disability-first wording", () => {
  const text = [...heroSublines, ...Object.values(fixedHeroCopy).flatMap((item) => [item.title, item.description]), pageCopy.contact.title, pageCopy.contact.description].join("\n");
  assert.doesNotMatch(text, /Sponsor a child|ability, not disability|Transforming Ideas|Help us change a life/i);
  assert.ok(heroSublines.includes("We value each person and work to remove barriers to inclusion."));
  assert.equal(fixedHeroCopy["/programs"].title, "Current programmes");
  assert.equal(pageCopy.contact.title, "Contact our team");
});

test("empty CMS sections are omitted from public routes", () => {
  assert.equal(hasPublicContent("faq", { heading: "FAQs", items: [] }), false);
  assert.equal(hasPublicContent("faq", { heading: "", items: [{ question: "Q", answer: "A" }] }), true);
  assert.equal(hasPublicContent("content_block", { heading: "Project updates", body: "  " }), false);
  assert.equal(hasPublicContent("media_gallery", { heading: "Impact", items: [] }), false);
  assert.equal(hasPublicContent("cta", { heading: "Heading only", body: "", buttonLabel: "", buttonHref: "" }), false);
});
