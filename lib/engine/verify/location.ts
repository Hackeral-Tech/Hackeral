/* E. Location verification — where is this, and is it an event Nigerians can enter?
 *
 * The trap this module exists to avoid: an organiser's office in Lagos does not make an
 * event held in Nairobi a Nigerian event. So the venue is only used when the page says it
 * explicitly, and the country has to come from the page, not from the organiser's address. */

import type { VerificationModule } from "../types";
import { finding, isNigerianPlace, moduleResult, NIGERIAN_CITIES, saysRemote, worstStatus, type VerifyContext } from "./shared";

export function verifyLocation(ctx: VerifyContext): VerificationModule {
  const findings = [];
  const { extracted } = ctx;
  const text = [ctx.page.text, ...ctx.sources.map((source) => source.text)].join("\n").toLowerCase();

  const format = extracted.eventFormat.value;
  const city = extracted.city.value;
  const state = extracted.state.value;
  const country = extracted.country.value;
  const venue = extracted.venue;

  if (!format) {
    findings.push(finding("location.no_format", "warn", "The page does not say whether the event is in person, remote or hybrid."));
  } else {
    findings.push(finding("location.format", "pass", `Format: ${format}.`));
  }

  /* A remote call has no venue to verify — but it still has to accept Nigerians. */
  if (format === "remote") {
    const openToNigeria =
      isNigerianPlace([city, state, country]) ||
      /\b(nigeria|nigerian|africa)\b/.test(text) ||
      /\b(worldwide|global|any country|international)\b/.test(text);

    if (openToNigeria) {
      findings.push(finding("location.remote_open", "pass", "Remote call that states Nigerians can enter."));
    } else {
      findings.push(
        finding("location.remote_unclear", "warn", "Remote call, but the page does not say Nigerians are eligible."),
      );
    }
  } else {
    /* Physical or hybrid: we need a place, and it has to be in Nigeria. */
    if (!city && !state && !country) {
      findings.push(finding("location.no_place", "fail", "No city, state or country is stated for a physical event."));
    } else if (!isNigerianPlace([city, state, country])) {
      /* The *location fields* must be Nigerian. A page that merely mentions Nigeria
       * somewhere (a sponsors list, "open to developers worldwide") is not a Nigerian
       * event — that is how a Santa Clara hackathon got published once. */
      const africaOpen = ctx.config.categories.includes("africa-open") && /\b(nigerians?|africa)\b/.test(text);
      if (africaOpen) {
        findings.push(
          finding("location.africa_open", "warn", `Held outside Nigeria (${[city, state, country].filter(Boolean).join(", ")}) but open to Nigerians.`),
        );
      } else {
        findings.push(
          finding(
            "location.not_nigerian",
            "fail",
            `The event is at ${[city, state, country].filter(Boolean).join(", ") || "an unstated location"}, which is not in Nigeria and not stated to accept Nigerians.`,
          ),
        );
      }
    } else {
      findings.push(finding("location.nigerian", "pass", `Located in ${[city, state, country].filter(Boolean).join(", ")}.`));
    }

    /* Never infer the venue from anywhere else. */
    if (!venue.value) {
      findings.push(finding("location.venue_missing", "warn", "No venue is stated; only the city is known."));
    } else if (venue.kind !== "explicit") {
      findings.push(
        finding("location.venue_inferred", "warn", `The venue "${venue.value}" was inferred rather than stated.`),
      );
    } else {
      findings.push(finding("location.venue_stated", "pass", `Venue stated: ${venue.value}.`));
    }
  }

  /* City/venue contradiction: "Lagos" in one field and another Nigerian city in the venue. */
  if (city && venue.value) {
    const cityLower = city.toLowerCase();
    const namedCities = NIGERIAN_CITIES.filter((candidate) => venue.value!.toLowerCase().includes(candidate));
    if (namedCities.length && !namedCities.includes(cityLower) && !venuesMatchCity(venue.value, cityLower)) {
      findings.push(
        finding(
          "location.city_venue_conflict",
          "warn",
          `The city is ${city} but the venue mentions ${namedCities[0]}.`,
        ),
      );
    }
  }

  if (country && country !== "NG" && isNigerianPlace([city, state]) && format !== "remote") {
    findings.push(finding("location.country_conflict", "warn", `Country is ${country} but the location text is Nigerian.`));
  }

  const status = worstStatus(findings);
  const placeScore =
    format === "remote"
      ? isNigerianPlace([city, state, country]) || /\bnigeria\b/.test(text) ? 1 : 0.5
      : isNigerianPlace([city, state, country]) || /\bnigeria\b/.test(text) ? 1 : 0;
  const detailScore = city ? 1 : state ? 0.7 : 0.4;
  const venueScore = format === "remote" ? 1 : venue.value && venue.kind === "explicit" ? 1 : 0.5;

  return moduleResult({
    id: "location",
    critical: true,
    findings,
    score: status === "fail" ? 0 : placeScore * 0.55 + detailScore * 0.2 + venueScore * 0.25,
    data: { format, city, state, country, venue: venue.value, venueExplicit: venue.kind === "explicit" },
  });
}

function venuesMatchCity(venue: string, city: string): boolean {
  const normal = (value: string) => value.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  const cityWords = normal(city);
  const venueWords = normal(venue);
  return cityWords.some((word) => word.length > 3 && venueWords.includes(word));
}

/** Re-exported for the location tests. */
export const REMOTE_WORDS = saysRemote;
