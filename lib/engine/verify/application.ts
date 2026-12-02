/* C. Application verification — does the apply link actually work, and where does it go?
 *
 * An HTTP 200 is not legitimacy. A parking page returns 200. A dead Google Form redirects
 * to a login page and returns 200. So this module checks status, the redirect destination,
 * the domain that answers, and whether the page that answers looks like an application. */

import type { VerificationModule } from "../types";
import { fetchPage, isSafeToFetch } from "../fetch";
import { finding, moduleResult, applicationSignals, type VerifyContext } from "./shared";
import { domainOf, registrableDomain } from "../url";

/** Link services that hide the destination. Not fatal, but worth a warning. */
const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "buff.ly", "cutt.ly", "rebrand.ly", "shorturl.at"];
/** Legitimate form hosts: a Google Form is a normal way to enter a Nigerian hackathon. */
const FORM_HOSTS = ["forms.gle", "docs.google.com", "forms.office.com", "airtable.com", "typeform.com", "jotform.com", "form.jotform.com", "tally.so", "notion.site"];

export async function verifyApplication(ctx: VerifyContext): Promise<VerificationModule> {
  const findings = [];
  const doFetch = ctx.io?.fetchPage ?? fetchPage;

  const url = ctx.extracted.applicationUrl.value;
  if (!url) {
    findings.push(finding("application.no_url", "fail", "No application URL could be determined."));
    return moduleResult({ id: "application", critical: true, findings, score: 0 });
  }

  const safety = isSafeToFetch(url);
  if (!safety.ok) {
    findings.push(finding("application.unsafe_url", "fail", `Application URL refused: ${safety.reason}.`, { url }));
    return moduleResult({ id: "application", critical: true, findings, score: 0 });
  }

  const host = domainOf(url);
  const sourceDomain = registrableDomain(ctx.page.finalUrl);
  const targetDomain = registrableDomain(url);

  const isShortener = SHORTENERS.some((short) => host === short || host.endsWith(`.${short}`));
  const isFormHost = FORM_HOSTS.some((form) => host === form || host.endsWith(`.${form}`));
  const onTrusted = ctx.config.trustedDomains.some((trusted) => host === trusted || host.endsWith(`.${trusted}`));
  const sameSite = Boolean(sourceDomain) && sourceDomain === targetDomain;

  if (isShortener) {
    findings.push(
      finding("application.shortener", "warn", "The apply link is a URL shortener, so the destination is hidden until it is opened.", { url }),
    );
  }
  if (onTrusted || sameSite || isFormHost) {
    findings.push(
      finding("application.domain_ok", "pass", `Apply link is on ${host}${sameSite ? " (same site as the source)" : ""}.`, { url }),
    );
  } else {
    findings.push(
      finding("application.domain_unrecognised", "warn", `Apply link points at ${host}, which is unrelated to the source domain.`, { url }),
    );
  }

  /* Reachability: HEAD first, GET only when HEAD is unhelpful. */
  let page = await doFetch(url, { headOnly: true, timeoutMs: 10_000 });
  const headUnhelpful = !page.ok || page.status === null || page.status === 405 || page.status === 403 || page.status === 501;
  if (headUnhelpful) {
    page = await doFetch(url, { timeoutMs: 15_000 });
  }

  const status = page.status;
  let reachable = false;

  if (page.ok) {
    reachable = true;
    findings.push(finding("application.reachable", "pass", `Apply link responded with HTTP ${status}.`, { url: page.finalUrl }));
  } else if (status === 404 || status === 410) {
    findings.push(
      finding("application.dead_link", "fail", `Apply link is dead (HTTP ${status}).`, { url }),
    );
  } else if (status === 401 || status === 403 || status === 429) {
    findings.push(
      finding(
        "application.blocked",
        "warn",
        `Apply link returned HTTP ${status}; it may be blocking automated checks rather than be broken.`,
        { url },
      ),
    );
  } else if (status !== null && status >= 500) {
    findings.push(
      finding("application.server_error", "warn", `Apply link returned HTTP ${status}; the organiser's server is failing.`, { url }),
    );
  } else {
    findings.push(
      finding("application.unreachable", "warn", `Apply link could not be reached: ${page.error ?? "unknown error"}.`, { url }),
    );
  }

  /* Redirect destination: a legitimate apply link does not bounce to an unrelated host. */
  if (reachable && page.redirectsOffDomain) {
    const finalDomain = registrableDomain(page.finalUrl);
    const finalTrusted = ctx.config.trustedDomains.some((trusted) => finalDomain === trusted || finalDomain.endsWith(`.${trusted}`));
    const finalIsForm = FORM_HOSTS.some((form) => domainOf(page.finalUrl) === form || domainOf(page.finalUrl).endsWith(`.${form}`));
    if (finalTrusted || finalIsForm || finalDomain === targetDomain) {
      findings.push(
        finding("application.redirect_ok", "pass", `Redirected to ${page.finalUrl}, which is a recognised destination.`, {
          url: page.finalUrl,
        }),
      );
    } else {
      findings.push(
        finding("application.redirect_offdomain", "warn", `Apply link redirected off-domain to ${finalDomain}.`, { url: page.finalUrl }),
      );
    }
  }

  /* Page relevance: if we have a body, it should read like an application page. */
  let relevance = 0;
  if (reachable && page.text && page.text.length > 80) {
    relevance = applicationSignals(page.text);
    if (relevance >= 2) {
      findings.push(finding("application.looks_relevant", "pass", "The destination page contains application language."));
    } else {
      findings.push(
        finding(
          "application.looks_unrelated",
          "warn",
          "The destination page does not mention applying, registering or a deadline.",
          { url: page.finalUrl },
        ),
      );
    }
  }

  const reachScore = reachable ? 1 : status === 404 || status === 410 ? 0 : 0.35;
  const domainScore = onTrusted || sameSite ? 1 : isFormHost ? 0.9 : isShortener ? 0.4 : 0.5;
  const relevanceScore = page.text && page.text.length > 80 ? Math.min(1, relevance / 3) : 0.5;
  const redirectScore = page.redirectsOffDomain && !onTrusted && !isFormHost ? 0.5 : 1;

  return moduleResult({
    id: "application",
    critical: true,
    findings,
    score: reachScore * 0.45 + domainScore * 0.2 + relevanceScore * 0.2 + redirectScore * 0.15,
    data: {
      requestedUrl: url,
      finalUrl: page.finalUrl,
      host,
      status,
      redirected: page.redirectsOffDomain,
      isShortener,
      isFormHost,
      sameSite,
      httpOnly: true,
    },
  });
}
