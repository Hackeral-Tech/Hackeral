/* A reproducible test dataset.
 *
 * Every fixture is built relative to today, so the suite does not rot when a year passes.
 * Each one is a complete, realistic page plus the extraction a careful model would return
 * for it. Between them they exercise the four outcomes the brief asks for: publish, reject,
 * quarantine and merge-as-duplicate. */

import {
  EXTRACTED_FIELDS,
  type EvidenceField,
  type ExtractedOpportunity,
} from "../../lib/engine/types";
import { addDays, lagosToday } from "../../lib/engine/url";

export type FieldSpec = string | [value: string | null, evidenceText: string | null] | null;

export const TODAY = lagosToday();

export function iso(offsetDays: number): string {
  return addDays(TODAY, offsetDays);
}

function evidence(url: string, spec: FieldSpec | undefined, kind: "explicit" | "inferred" = "explicit"): EvidenceField {
  if (spec === undefined || spec === null) {
    return { value: null, evidenceUrl: null, evidenceText: null, confidence: "low", kind: "inferred" };
  }
  const [value, evidenceText] = typeof spec === "string" ? [spec, null] : spec;
  return {
    value,
    evidenceUrl: url,
    evidenceText,
    confidence: kind === "explicit" ? "high" : "low",
    kind,
  };
}

/** Build a complete extraction: every field present, unspecified ones null. */
export function buildExtraction(
  url: string,
  overrides: Partial<Record<keyof ExtractedOpportunity, FieldSpec>>,
  inferred: Array<keyof ExtractedOpportunity> = [],
): ExtractedOpportunity {
  const out = {} as ExtractedOpportunity;
  for (const key of EXTRACTED_FIELDS) {
    const spec = overrides[key];
    out[key] = evidence(url, spec, inferred.includes(key) || spec === null || spec === undefined ? "inferred" : "explicit");
  }
  return out;
}

export function pageHtml(input: {
  title: string;
  description: string;
  image?: string | null;
  body: string;
}): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${input.title}</title>
  <meta name="description" content="${input.description}">
  ${input.image ? `<meta property="og:image" content="${input.image}">` : ""}
</head>
<body>
  <header><nav><a href="/">Home</a></nav></header>
  <main>
    <h1>${input.title}</h1>
    ${input.body}
  </main>
  <footer><p>© Yaba Builders Collective</p></footer>
</body>
</html>`;
}

export type PageFixture = {
  name: string;
  /** What the engine would discover. */
  url: string;
  html: string;
  /** Where the apply button goes. */
  applyUrl: string;
  applicationHtml: string;
  extraction: ExtractedOpportunity;
  imageUrl: string;
};

/* ------------------------------------------------------------------ valid ---- */

export function validFixture(): PageFixture {
  const url = "https://yababuilders.example/lagos-build-weekend";
  const applyUrl = "https://yababuilders.example/lagos-build-weekend/apply";
  const imageUrl = "https://yababuilders.example/flyer-lagos-build-weekend.jpg";
  const deadline = iso(45);
  const start = iso(60);
  const end = iso(62);

  const body = `
    <p>Yaba Builders Collective is running the Lagos Build Weekend, a 48-hour hackathon for
    teams building payments and identity products for the Nigerian market.</p>
    <h2>Prize</h2>
    <p>The prize pool is 2500000 NGN in cash prize, split between the three winning teams.</p>
    <h2>When</h2>
    <p>The hackathon runs from ${start} to ${end} at Yaba, Lagos.</p>
    <p>Applications close ${deadline}. Teams of 2-4 builders are eligible.</p>
    <h2>Who can enter</h2>
    <p>Students and early-career builders in Nigeria. Eligibility: teams of 2-4 builders based in Nigeria.</p>
    <h2>Tracks</h2>
    <p>Tracks: Fintech, Payments, Identity.</p>
    <h2>Judging</h2>
    <p>Judges score the demo, the problem and how far the product could run after Sunday.
    Winners are announced on demo day and each team is paid within two weeks.</p>
    <p>Organised by Yaba Builders Collective. Website: https://yababuilders.example</p>
    <p><a href="${applyUrl}">Apply now</a></p>
  `;

  return {
    name: "valid",
    url,
    html: pageHtml({
      title: "Lagos Build Weekend — applications open",
      description: "A 48-hour payments and identity hackathon in Yaba, Lagos.",
      image: imageUrl,
      body,
    }),
    applyUrl,
    applicationHtml: `<html><head><title>Apply — Lagos Build Weekend</title></head><body>
      <h1>Apply to the Lagos Build Weekend</h1>
      <p>Register your team and submit your application before the deadline.</p>
      <form><input name="team"><button>Submit application</button></form>
    </body></html>`,
    imageUrl,
    extraction: buildExtraction(url, {
      title: ["Lagos Build Weekend", "Lagos Build Weekend, a 48-hour hackathon"],
      description: [
        "A 48-hour hackathon for teams building payments and identity products for the Nigerian market.",
        "a 48-hour hackathon for teams building payments and identity products",
      ],
      opportunityType: "hackathon",
      category: "Nigerian hackathons",
      subcategory: "Fintech",
      tracks: ["Fintech, Payments, Identity", "Tracks: Fintech, Payments, Identity."],
      organiser: ["Yaba Builders Collective", "Organised by Yaba Builders Collective"],
      organiserWebsite: ["https://yababuilders.example", "Website: https://yababuilders.example"],
      prizeAmount: ["2500000", "The prize pool is 2500000 NGN in cash prize"],
      prizeCurrency: ["NGN", "2500000 NGN"],
      prizeDistribution: ["Split between the three winning teams", "split between the three winning teams"],
      applicationFee: null,
      eligibility: ["Teams of 2-4 builders based in Nigeria", "teams of 2-4 builders based in Nigeria"],
      teamSize: ["2-4", "Teams of 2-4 builders are eligible"],
      applicationOpens: null,
      applicationDeadline: [deadline, `Applications close ${deadline}`],
      eventStart: [start, `The hackathon runs from ${start}`],
      eventEnd: [end, `to ${end} at Yaba, Lagos`],
      eventFormat: ["in_person", "at Yaba, Lagos"],
      venue: ["Yaba, Lagos", "at Yaba, Lagos"],
      city: ["Lagos", "Yaba, Lagos"],
      state: ["Lagos", "Yaba, Lagos"],
      country: ["NG", "Lagos, Nigeria"],
      applicationUrl: [applyUrl, "Apply now"],
      officialUrl: [url, "Lagos Build Weekend"],
      flyerUrl: [imageUrl, null],
      logoUrl: null,
    }),
  };
}

/* ---------------------------------------------------------------- expired ---- */

export function expiredFixture(): PageFixture {
  const base = validFixture();
  const deadline = iso(-10);
  const start = iso(-3);
  const end = iso(-1);
  const url = "https://yababuilders.example/lagos-build-weekend-archive";

  return {
    ...base,
    name: "expired",
    url,
    extraction: {
      ...base.extraction,
      title: { ...base.extraction.title, value: "Lagos Build Weekend (closed)" },
      applicationDeadline: {
        value: deadline,
        evidenceUrl: url,
        evidenceText: `Applications closed ${deadline}`,
        confidence: "high",
        kind: "explicit",
      },
      eventStart: { ...base.extraction.eventStart, value: start },
      eventEnd: { ...base.extraction.eventEnd, value: end },
      sourceUrl: { ...base.extraction.sourceUrl, value: url },
    },
  };
}

/* ---------------------------------------------------------------- webinar ---- */

export function webinarFixture(): PageFixture {
  const url = "https://growthschool.example/free-webinar-product-management";
  const body = `
    <p>Join our free webinar on product management. This online course-style session covers
    roadmaps, discovery and stakeholder management.</p>
    <p>Attendees receive a certificate of attendance. Register to save your seat.</p>
    <p>No prior experience needed. This is a training programme, not a job advertisement.</p>
  `;

  return {
    name: "webinar",
    url,
    html: pageHtml({
      title: "Free webinar: product management essentials",
      description: "A free webinar and certificate for aspiring product managers.",
      body,
    }),
    applyUrl: "https://growthschool.example/free-webinar-product-management/register",
    applicationHtml: `<html><head><title>Register</title></head><body><p>Register for the webinar.</p></body></html>`,
    imageUrl: "https://growthschool.example/webinar.png",
    extraction: buildExtraction(url, {
      title: ["Free webinar: product management essentials", "Join our free webinar on product management"],
      description: ["A free webinar and certificate for aspiring product managers.", "a free webinar"],
      opportunityType: ["other", null],
      category: "Nigerian hackathons",
      organiser: ["GrowthSchool", "Join our free webinar"],
      eventStart: [iso(20), null],
      eventEnd: [iso(20), null],
      eventFormat: "remote",
      country: "NG",
      applicationUrl: "https://growthschool.example/free-webinar-product-management/register",
      officialUrl: url,
    }),
  };
}

/* -------------------------------------------------------------- uncertain ---- */

export function uncertainFixture(): PageFixture {
  const url = "https://campusbuilders.example/innovation-challenge";
  const body = `
    <p>Campus Builders announces an innovation challenge for student teams. The top team
    wins a cash prize and incubation support from the hub.</p>
    <p>Teams register through the link below. Judging happens at the campus demo day.</p>
    <p>Open to student teams.</p>
  `;

  return {
    name: "uncertain",
    url,
    html: pageHtml({
      title: "Campus Builders innovation challenge",
      description: "A student innovation challenge with a cash prize and incubation.",
      body,
    }),
    applyUrl: "https://campusbuilders.example/innovation-challenge/register",
    applicationHtml: `<html><head><title>Register</title></head><body><p>Register your team.</p></body></html>`,
    imageUrl: "https://campusbuilders.example/challenge.png",
    extraction: buildExtraction(
      url,
      {
        // No deadline anywhere on the page: the single most common real-world gap.
        title: ["Campus Builders innovation challenge", "Campus Builders announces an innovation challenge"],
        description: [
          "A student innovation challenge with a cash prize and incubation.",
          "an innovation challenge for student teams",
        ],
        opportunityType: ["innovation_challenge", "innovation challenge for student teams"],
        category: "University innovation challenges",
        tracks: null,
        organiser: ["Campus Builders", "Campus Builders announces"],
        organiserWebsite: null,
        prizeDistribution: ["cash prize and incubation support", "wins a cash prize and incubation support"],
        eligibility: ["Open to student teams", "Open to student teams."],
        teamSize: null,
        applicationDeadline: null,
        eventStart: [iso(30), null],
        eventEnd: [iso(32), null],
        eventFormat: ["in_person", "at the campus demo day"],
        venue: ["Main Auditorium", null],
        city: ["Lagos", null],
        state: ["Lagos", null],
        country: ["NG", null],
        applicationUrl: "https://campusbuilders.example/innovation-challenge/register",
        officialUrl: url,
        flyerUrl: null,
      },
      ["organiser", "city", "state", "venue", "eventStart", "eventEnd"],
    ),
  };
}

/* -------------------------------------------------------------- duplicate ---- */

export function duplicateFixture(): PageFixture {
  const base = validFixture();
  const url = "https://techcabal.example/lagos-build-weekend-returns";
  return {
    ...base,
    name: "duplicate",
    url,
    extraction: {
      ...base.extraction,
      title: { ...base.extraction.title, value: "Lagos Build Weekend" },
      applicationUrl: {
        value: base.applyUrl,
        evidenceUrl: url,
        evidenceText: "Apply on the official page",
        confidence: "high",
        kind: "explicit",
      },
      sourceUrl: { ...base.extraction.sourceUrl, value: url },
    },
  };
}

export function allFixtures(): PageFixture[] {
  return [validFixture(), expiredFixture(), webinarFixture(), uncertainFixture(), duplicateFixture()];
}
