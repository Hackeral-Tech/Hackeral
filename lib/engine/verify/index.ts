/* Running the eight checks.
 *
 * Each module is isolated: a module that throws (a DNS failure, a bad image, a model 500)
 * becomes a warning with a code the dashboard can show, and the other seven still run. A
 * verification run must never fail as a whole because one external service had a bad day. */

import type { VerificationModule, VerificationModuleId } from "../types";
import type { VerifyContext } from "./shared";
import { finding, moduleResult } from "./shared";
import { verifyAuthenticity } from "./authenticity";
import { verifyRelevance } from "./relevance";
import { verifyApplication } from "./application";
import { verifyDeadline } from "./deadline";
import { verifyLocation } from "./location";
import { verifyPrize } from "./prize";
import { verifyImage } from "./image";
import { verifyDuplicate } from "./duplicate";

export const VERIFIERS: Array<{
  id: VerificationModuleId;
  label: string;
  critical: boolean;
  run: (ctx: VerifyContext) => VerificationModule | Promise<VerificationModule>;
}> = [
  { id: "authenticity", label: "Authenticity", critical: true, run: verifyAuthenticity },
  { id: "relevance", label: "Relevance", critical: true, run: verifyRelevance },
  { id: "application", label: "Application", critical: true, run: verifyApplication },
  { id: "deadline", label: "Deadline", critical: true, run: verifyDeadline },
  { id: "location", label: "Location", critical: true, run: verifyLocation },
  { id: "prize", label: "Prize", critical: false, run: verifyPrize },
  { id: "image", label: "Image", critical: false, run: verifyImage },
  { id: "duplicate", label: "Duplicate", critical: true, run: verifyDuplicate },
];

export const MODULE_LABELS = Object.fromEntries(VERIFIERS.map((module) => [module.id, module.label])) as Record<
  VerificationModuleId,
  string
>;

/** Run every module. Order is stable so logs read the same way every time. */
export async function runVerification(ctx: VerifyContext): Promise<VerificationModule[]> {
  const results: VerificationModule[] = [];

  for (const verifier of VERIFIERS) {
    try {
      const result = await verifier.run(ctx);
      results.push({ ...result, id: verifier.id, critical: verifier.critical });
    } catch (error) {
      results.push(
        moduleResult({
          id: verifier.id,
          critical: verifier.critical,
          findings: [
            finding(
              `${verifier.id}.module_error`,
              "warn",
              `The ${verifier.label.toLowerCase()} check could not complete: ${error instanceof Error ? error.message : "unknown error"}.`,
            ),
          ],
          score: 0.5,
        }),
      );
    }
  }

  return results;
}

export type { VerifyContext } from "./shared";
export { grounding, isNigerianPlace, moduleResult, finding } from "./shared";
