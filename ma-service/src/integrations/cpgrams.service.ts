const STATUSES = ['REGISTERED', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED'] as const;
type GrievanceStatus = (typeof STATUSES)[number];

function hashStatus(grievanceId: string): GrievanceStatus {
  // Deterministic but varied status based on grievanceId characters
  const sum = grievanceId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return STATUSES[sum % STATUSES.length];
}

export interface GrievancePayload {
  userId:        string;
  applicationId: string;
  schemeId:      string;
  grievanceText: string;
  ministry:      string;
}

export class CPGRAMSService {
  async fileGrievance(
    payload: GrievancePayload,
  ): Promise<{ grievanceId: string; status: string; expectedResolutionDays: number }> {
    console.log(`[CPGRAMS] DEMO MODE — fileGrievance for application: ${payload.applicationId}`);

    const ts     = Date.now();
    const rand   = Math.floor(Math.random() * 9000) + 1000; // 4-digit random
    const grievanceId = `GRV-${ts}-${rand}`;

    return {
      grievanceId,
      status:                 'REGISTERED',
      expectedResolutionDays: 30,
    };
  }

  async getGrievanceStatus(
    grievanceId: string,
  ): Promise<{ grievanceId: string; status: string; lastUpdated: number; remarks: string }> {
    console.log(`[CPGRAMS] DEMO MODE — getGrievanceStatus for: ${grievanceId}`);

    const status = hashStatus(grievanceId);
    const remarks: Record<GrievanceStatus, string> = {
      REGISTERED:   'Your grievance has been registered and assigned to the concerned ministry.',
      UNDER_REVIEW: 'Your grievance is currently under review by the Joint Secretary.',
      RESOLVED:     'Your grievance has been resolved. Please check your registered email.',
      CLOSED:       'This grievance has been closed. Contact your district office for further escalation.',
    };

    return {
      grievanceId,
      status,
      lastUpdated: Date.now() - Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000),
      remarks:     remarks[status],
    };
  }

  async escalateGrievance(
    grievanceId: string,
    reason: string,
  ): Promise<{ success: boolean; escalatedTo: string }> {
    console.log(`[CPGRAMS] DEMO MODE — escalateGrievance ${grievanceId}: ${reason}`);
    return { success: true, escalatedTo: 'Joint Secretary Level' };
  }
}

export const cpgramsService = new CPGRAMSService();
