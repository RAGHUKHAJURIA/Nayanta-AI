import { UserProfile, Scheme, SchemeEligibility } from '@/types';

/**
 * Deterministic rule engine — no Gemini calls.
 * Hard failures return eligible:false immediately (score 0).
 * Soft deductions reduce the score; 40–75 triggers Gemini evaluation.
 */
export class RuleEngine {
  evaluate(
    profile: UserProfile,
    scheme: Scheme,
    /** schemeIds of active/approved applications the user already holds */
    activeSchemeIds: string[] = [],
  ): SchemeEligibility {
    const reasons: string[] = [];
    let score = 100;
    const c = scheme.eligibilityCriteria;

    // ── HARD 1: Cohort match ──────────────────────────────────────────────────
    if (profile.cohort !== scheme.cohort) {
      return this.hardFail(scheme, [
        `Cohort mismatch: profile is '${profile.cohort}', scheme requires '${scheme.cohort}'`,
      ]);
    }
    reasons.push(`✓ Cohort matches: ${profile.cohort}`);

    // ── HARD 2: Minimum age ───────────────────────────────────────────────────
    const minAge = c.minAge as number | undefined;
    if (minAge !== undefined && profile.age < minAge) {
      return this.hardFail(scheme, [
        `Age too low: ${profile.age} < minimum ${minAge}`,
      ]);
    }
    if (minAge !== undefined) reasons.push(`✓ Age ≥ ${minAge}: ${profile.age}`);

    // ── HARD 3: Maximum age ───────────────────────────────────────────────────
    const maxAge = c.maxAge as number | undefined;
    if (maxAge !== undefined && profile.age > maxAge) {
      return this.hardFail(scheme, [
        `Age too high: ${profile.age} > maximum ${maxAge}`,
      ]);
    }
    if (maxAge !== undefined) reasons.push(`✓ Age ≤ ${maxAge}: ${profile.age}`);

    // ── HARD 4: Income ceiling ────────────────────────────────────────────────
    const maxIncome = c.maxIncome as number | undefined;
    if (maxIncome !== undefined && profile.income > maxIncome) {
      return this.hardFail(scheme, [
        `Income ₹${profile.income} exceeds ceiling ₹${maxIncome}`,
      ]);
    }

    // ── HARD 5: Required registrations ───────────────────────────────────────
    const requiredRegs = (c.requiredRegistrations as string[] | undefined) ?? [];
    for (const reg of requiredRegs) {
      if (!profile.registrations.includes(reg)) {
        return this.hardFail(scheme, [
          `Missing required registration: '${reg}'`,
        ]);
      }
    }
    if (requiredRegs.length > 0) {
      reasons.push(`✓ Required registrations present: ${requiredRegs.join(', ')}`);
    }

    // ── HARD 6: Conflict-flag check ───────────────────────────────────────────
    for (const conflict of scheme.conflictFlags) {
      if (activeSchemeIds.includes(conflict)) {
        return this.hardFail(scheme, [
          `Conflict: active application for '${conflict}' is incompatible with '${scheme.id}'`,
        ]);
      }
    }

    // ── SOFT 1: Borderline income (≥ 80 % of ceiling) ────────────────────────
    if (maxIncome !== undefined) {
      const pct = profile.income / maxIncome;
      if (pct >= 0.8) {
        score -= 25;
        reasons.push(
          `⚠ Borderline income: ₹${profile.income} is ${Math.round(pct * 100)}% of ceiling ₹${maxIncome}`,
        );
      } else {
        reasons.push(`✓ Income comfortably within ceiling ₹${maxIncome}`);
      }
    }

    // ── SOFT 2: Category preference ──────────────────────────────────────────
    const requiredCategory = c.requiredCategory as string | undefined;
    if (requiredCategory && requiredCategory !== 'any') {
      if (profile.category !== requiredCategory) {
        score -= 20;
        reasons.push(
          `⚠ Category: profile is '${profile.category}', scheme prefers '${requiredCategory}'`,
        );
      } else {
        reasons.push(`✓ Category matches preference: ${profile.category}`);
      }
    }

    // ── Verdict ───────────────────────────────────────────────────────────────
    const eligible = score >= 50;
    const requiresGeminiEvaluation = score >= 40 && score <= 75;

    return {
      schemeId: scheme.id,
      schemeName: scheme.name,
      eligible,
      score,
      reasons,
      requiresGeminiEvaluation,
    };
  }

  // ─── Private helpers ───────────────────────────────────────────────────────
  private hardFail(scheme: Scheme, reasons: string[]): SchemeEligibility {
    return {
      schemeId: scheme.id,
      schemeName: scheme.name,
      eligible: false,
      score: 0,
      reasons,
      requiresGeminiEvaluation: false,
    };
  }
}
