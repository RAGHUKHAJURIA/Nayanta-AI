// ─────────────────────────────────────────────────────────────────────────────
// ma-service — Shared TypeScript interfaces and types
// ─────────────────────────────────────────────────────────────────────────────

// ---------------------------------------------------------------------------
// User & Profile
// ---------------------------------------------------------------------------

export type Category = 'SC' | 'ST' | 'OBC' | 'General';
export type Cohort = 'Student' | 'SMB' | 'NGO' | 'Orphanage';

export interface UserProfile {
  id: string;
  name: string;
  age: number;
  income: number;
  category: Category;
  state: string;
  district: string;
  cohort: Cohort;
  registrations: string[];
  createdAt: Date;
}

// ---------------------------------------------------------------------------
// Scheme Eligibility
// ---------------------------------------------------------------------------

export interface SchemeEligibility {
  schemeId: string;
  schemeName: string;
  eligible: boolean;
  /** Score from 0 to 100 representing match strength */
  score: number;
  reasons: string[];
  requiresGeminiEvaluation: boolean;
}

// ---------------------------------------------------------------------------
// Application State Machine
// ---------------------------------------------------------------------------

export type ApplicationState =
  | 'PENDING'
  | 'MATCHED'
  | 'DOCS_PENDING'
  | 'VALIDATING'
  | 'DRAFTING'
  | 'REVIEW'
  | 'SUBMITTED'
  | 'TRACKING'
  | 'GRIEVANCE_FILED'
  | 'RECEIVED'
  | 'RENEWAL_DUE'
  | 'REJECTED';

export interface StateTransition {
  from: ApplicationState;
  to: ApplicationState;
  timestamp: Date;
  note?: string;
}

export interface ApplicationDocument {
  name: string;
  url: string;
  verified: boolean;
  uploadedAt: Date;
}

export interface Application {
  id: string;
  userId: string;
  schemeId: string;
  state: ApplicationState;
  documents: ApplicationDocument[];
  createdAt: Date;
  updatedAt: Date;
  history: StateTransition[];
}

// ---------------------------------------------------------------------------
// Scheme
// ---------------------------------------------------------------------------

export interface EligibilityCriteria {
  [key: string]: string | number | boolean | string[];
}

export interface Scheme {
  id: string;
  name: string;
  ministry: string;
  cohort: Cohort;
  eligibilityCriteria: EligibilityCriteria;
  documentChecklist: string[];
  /** Free-form evaluation rubric used by the Gemini scoring agent */
  rubric: string;
  conflictFlags: string[];
}

// ---------------------------------------------------------------------------
// Queue Job Payload
// ---------------------------------------------------------------------------

export interface JobPayload<T = unknown> {
  jobType: string;
  data: T;
  userId: string;
  applicationId?: string;
}

// ---------------------------------------------------------------------------
// Notification
// ---------------------------------------------------------------------------

export type NotificationChannel = 'whatsapp' | 'sms' | 'call';

export interface NotificationPayload {
  to: string;
  message: string;
  channel: NotificationChannel;
}
