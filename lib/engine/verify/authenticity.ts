/* A. Authenticity — is this a real call from an identifiable organiser?
 *
 * The question is not "did the page load". A flyer on a broken blog loads. The question is
 * whether an identifiable organiser is behind the call, on a source we can name, with
 * evidence on the page that matches what was extracted. */

import type { VerificationModule } from "../types";
import {
  applicationSignals,
  corpus,
  finding,
  grounding,
  moduleResult,
  type VerifyContext,
} from "./shared";
import { domainOf, registrableDomain } from "../url";

function isOfficialHost(host: string, trustedDomains: string[]): boolean {
  if (!host) return false;
  if (/\.gov\.ng$|\.edu\.ng$|\.gov$|\.edu$/.test(host)) return true;
  return trustedDomains.some((trusted) => host === trusted || host.endsWith(`.${trusted}`));
}

export function verifyAuthenticity(ctx: VerifyContext): VerificationModule {
  const findings = [];
  const { page, extracted, config } = ctx;
  const host = domainOf(page.finalUrl);
  const registrable = registrableDomain(page.finalUrl);

  /* Source availability ---------------------------------------------------- */
  if (!page.ok || page.status === null) {
    findings.push(
      finding("authenticity.source_unavailable", "fail", `The source page could not be retrieved (${page.error ?? "no response"}).`, {
        url: page.requestedUrl,
      }),
    );
  } else if (page.status >= 400) {
    findings.push(
      finding("authenticity.source_error", "fail", `The source page returned HTTP ${page.status}.`, { url: page.finalUrl }),
    );
  } else if (page.text.length < 200) {
    findings.push(
      finding("authenticity.source_thin", "warn", "The source page has very little readable text; it may be a redirect or a stub.", {
        url: page.finalUrl,
      }),
    );
  } else {
    findings.push(finding("authenticity.source_available", "pass", `Source reachable at HTTP ${page.status}.`, { url: page.finalUrl }));
  }

  /* Organiser identity ----------------------------------------------------- */
  const organiser = extracted.organiser;
  if (!organiser.value) {
    findings.push(finding("authenticity.organiser_missing", "fail", "No organiser could be identified on the page."));
  } else if (organiser.kind === "inferred" || organiser.confidence === "low") {
    findings.push(
      finding("authenticity.organiser_inferred", "warn", `Organiser "${organiser.value}" was inferred rather than stated.`),
    );
  } else {
    findings.push(finding("authenticity.organiser_identified", "pass", `Organiser stated on the page: ${organiser.value}.`));
  }

  /* Official presence ------------------------------------------------------ */
  const website = extracted.organiserWebsite.value;
  const websiteHost = website ? domainOf(website) : "";
  if (!website) {
    findings.push(
      finding("authenticity.no_official_site", "warn", "The page names no official organiser website.", {
        url: page.finalUrl,
      }),
    );
  } else {
    findings.push(finding("authenticity.official_site", "pass", `Organiser website: ${website}.`, { url: website }));
  }

  /* Credibility ------------------------------------------------------------ */
  const onOfficialHost = isOfficialHost(host, config.trustedDomains);
  const onPlatform = config.trustedDomains.some((trusted) => registrable === trusted || registrable.endsWith(`.${trusted}`));
  const sourceCount = ctx.sources.filter((source) => source.ok).length;
  const independentSources = new Set(ctx.sources.filter((source) => source.ok).map((source) => registrableDomain(source.finalUrl))).size;

  if (onOfficialHost || onPlatform) {
    findings.push(finding("authenticity.credible_source", "pass", `${host} is on the trusted source list.`));
  } else if (independentSources >= 2) {
    findings.push(
      finding("authenticity.corroborated", "pass", `The call appears on ${independentSources} independent domains.`),
    );
  } else {
    findings.push(
      finding("authenticity.unrecognised_source", "warn", `${host || "unknown host"} is not on the trusted source list and nothing corroborates it.`),
    );
  }

  /* Consistency between claim and page ------------------------------------ */
  const ground = grounding(ctx);
  if (ground.checked >= 3 && ground.ratio < 0.5) {
    findings.push(
      finding(
        "authenticity.evidence_ungrounded",
        "fail",
        `${ground.ungroundedFields.length} extracted claims could not be found in the page text (${ground.ungroundedFields.slice(0, 5).join(", ")}).`,
      ),
    );
  } else if (ground.checked > 0 && ground.ratio < 0.8) {
    findings.push(
      finding("authenticity.evidence_partly_grounded", "warn", `${Math.round(ground.ratio * 100)}% of quoted evidence was found verbatim.`),
    );
  } else if (ground.checked > 0) {
    findings.push(finding("authenticity.evidence_grounded", "pass", "Quoted evidence matches the source page."));
  }

  /* Weak organising signals: no competition language anywhere near an application. */
  const signals = applicationSignals(corpus(ctx));
  if (signals === 0) {
    findings.push(finding("authenticity.no_application_signals", "warn", "The page never mentions applying, registering or a deadline."));
  }

  const availability = page.ok && (page.status ?? 500) < 400 ? 1 : 0;
  const organiserScore = !organiser.value ? 0 : organiser.kind === "explicit" && organiser.confidence !== "low" ? 1 : 0.45;
  const officialScore = website ? 1 : onPlatform ? 0.6 : 0.25;
  const credibilityScore = onOfficialHost || onPlatform ? 1 : independentSources >= 2 ? 0.85 : 0.4;
  const groundingScore = ground.checked === 0 ? 0.5 : ground.ratio;

  return moduleResult({
    id: "authenticity",
    critical: true,
    findings,
    score:
      availability * 0.3 +
      organiserScore * 0.25 +
      officialScore * 0.15 +
      credibilityScore * 0.15 +
      groundingScore * 0.15,
    data: {
      host,
      organisationWebsite: website ?? null,
      websiteHost: websiteHost || null,
      independentSources,
      sourceCount,
      grounding: ground,
    },
  });
}
