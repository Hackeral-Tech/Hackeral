/* F. Prize verification — is the money real, and is it stated the way the directory shows it?
 *
 * A number the page never mentions is a hallucination with a currency symbol, so the prize
 * has to be corroborated against the page text. A non-monetary award is legitimate; a prize
 * with no evidence is not shown at all. */

import type { VerificationModule } from "../types";
import { finding, mentionsNumber, moduleResult, type VerifyContext } from "./shared";

const ISO_CURRENCIES = new Set([
  "NGN", "USD", "EUR", "GBP", "KES", "ZAR", "GHS", "EGP", "CAD", "AUD", "INR", "AED", "CNY", "JPY", "CHF",
]);

/** Words that make a reward non-monetary. */
const NON_MONETARY = /\b(incubation|mentorship|credits?|licen[cs]e|subscription|device|laptop|internship|scholarship|fellowship|accelerator|office space|coworking)\b/i;
/** Words that make it a team award. */
const TEAM_AWARD = /\bper team\b|\bteam (prize|award)\b|\bshared (equally|among)\b|\beach team member\b/i;

export function verifyPrize(ctx: VerifyContext): VerificationModule {
  const findings = [];
  const { extracted } = ctx;
  const text = [ctx.page.text, ...ctx.sources.map((source) => source.text)].join("\n");

  const amountField = extracted.prizeAmount;
  const currencyField = extracted.prizeCurrency;
  const distribution = extracted.prizeDistribution.value;

  const amount = amountField.value ? Number.parseFloat(amountField.value) : null;
  const currency = currencyField.value;
  const monetary = amount !== null && Number.isFinite(amount) && amount > 0;

  if (!monetary && !distribution) {
    findings.push(finding("prize.none_stated", "warn", "No prize or award is stated on the page."));
    return moduleResult({
      id: "prize",
      critical: false,
      findings,
      score: 0.4,
      data: { monetary: false, nonMonetary: false },
    });
  }

  let corroborated = false;
  if (monetary) {
    if (amount! >= 1_000_000_000) {
      findings.push(finding("prize.implausible_amount", "warn", `A prize of ${amount} looks implausible and needs a second source.`));
    }
    corroborated = mentionsNumber(text, String(amount));
    if (corroborated) {
      findings.push(finding("prize.amount_corroborated", "pass", `Prize amount ${amount} appears in the page text.`));
    } else {
      findings.push(
        finding("prize.amount_unverified", "warn", `The page text does not contain the prize amount ${amount}.`, {
          evidence: amountField.evidenceText,
        }),
      );
    }

    if (!currency || !ISO_CURRENCIES.has(currency)) {
      findings.push(finding("prize.currency_unclear", "warn", "The prize currency could not be established."));
    } else {
      findings.push(finding("prize.currency", "pass", `Currency: ${currency}.`));
    }
  }

  const nonMonetary = !monetary && NON_MONETARY.test(`${distribution ?? ""} ${text}`);
  if (nonMonetary) {
    findings.push(finding("prize.non_monetary", "pass", "The reward is non-monetary (incubation, mentorship, credits)."));
  } else if (!monetary && distribution) {
    findings.push(finding("prize.distribution_only", "warn", "A prize is described but no amount is stated."));
  }

  if (distribution) {
    if (TEAM_AWARD.test(distribution) || TEAM_AWARD.test(text)) {
      findings.push(finding("prize.team_award", "pass", "The award is shared by a team."));
    } else {
      findings.push(finding("prize.distribution", "pass", `Prize distribution: ${distribution.slice(0, 160)}.`));
    }
  }

  const kind = monetary ? "monetary" : nonMonetary ? "non_monetary" : "unclear";
  const score =
    (monetary ? 0.5 + (corroborated ? 0.25 : 0) : 0) +
    (currency && ISO_CURRENCIES.has(currency) ? 0.1 : 0) +
    (distribution ? 0.1 : 0) +
    (nonMonetary ? 0.35 : 0);

  return moduleResult({
    id: "prize",
    critical: false,
    findings,
    score: Math.min(1, score),
    data: { amount, currency, kind, corroborated, distribution, teamAward: TEAM_AWARD.test(distribution ?? "") },
  });
}
