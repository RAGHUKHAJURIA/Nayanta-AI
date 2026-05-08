import { Job } from 'bullmq';
import { BaseWorker } from '@/queues/baseWorker';
import { QueueNames } from '@/queues/queueNames';
import { schemeLoader } from '@/db/schemeLoader';
import { RuleEngine } from '@/rules/RuleEngine';
import { geminiService } from '@/services/gemini.service';
import { ragPipeline } from '@/rag/index';
import { db } from '@/db/firestoreInit';
import { UserProfile, SchemeEligibility } from '@/types';

interface EligibilityJobPayload {
  userId:          string;
  applicationId:   string;
  profile:         UserProfile;
  activeSchemeIds: string[];
}

const ruleEngine = new RuleEngine();

export class EligibilityWorker extends BaseWorker<EligibilityJobPayload> {
  constructor() {
    super(QueueNames.ELIGIBILITY, 3);
  }

  async process(job: Job<EligibilityJobPayload>): Promise<SchemeEligibility[]> {
    const { applicationId, profile, activeSchemeIds } = job.data;

    // ── Load schemes (filtered if activeSchemeIds given) ──────────────────
    const allSchemes = await schemeLoader.loadAll();
    const schemes    = activeSchemeIds.length
      ? allSchemes.filter(s => activeSchemeIds.includes(s.id))
      : allSchemes;

    // ── Evaluate each scheme ──────────────────────────────────────────────
    const results: SchemeEligibility[] = [];

    for (const scheme of schemes) {
      const result = ruleEngine.evaluate(profile, scheme);

      // ── Gemini borderline evaluation ──────────────────────────────────
      if (result.requiresGeminiEvaluation) {
        const prompt =
          `Scheme: ${scheme.name}\nRubric: ${scheme.rubric}\n\n` +
          `Applicant Profile:\n${JSON.stringify(profile, null, 2)}\n\n` +
          `Current rule-engine score: ${result.score}\n\n` +
          `Evaluate whether this applicant should be approved. ` +
          `Reply with JSON: { "eligible": true|false, "adjustedScore": 0-100, "reason": "..." }`;

        try {
          const raw  = await geminiService.generateText(prompt);
          const json = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? '{}');

          if (typeof json.adjustedScore === 'number') {
            result.score    = json.adjustedScore;
            result.eligible = json.eligible ?? result.eligible;
            if (json.reason) result.reasons.push(`[Gemini] ${json.reason}`);
          }
        } catch {
          // Gemini parse failure — keep rule-engine result
        }
      }

      // ── RAG: query success patterns ───────────────────────────────────
      try {
        const profileText =
          `${profile.cohort} ${profile.category} income:${profile.income} ` +
          `state:${profile.state} age:${profile.age}`;
        await ragPipeline.query(profileText);
        // RAG results used to augment context; score already computed above
      } catch {
        // Non-fatal
      }

      results.push(result);
    }

    // ── Sort descending by score ──────────────────────────────────────────
    results.sort((a, b) => b.score - a.score);

    // ── Persist to Firestore ──────────────────────────────────────────────
    await db
      .collection('applications')
      .doc(applicationId)
      .set({ eligibilityResults: results, updatedAt: new Date() }, { merge: true });

    return results;
  }
}

export const eligibilityWorker = new EligibilityWorker();
