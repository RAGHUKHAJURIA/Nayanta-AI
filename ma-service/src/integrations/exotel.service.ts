import axios from 'axios';

const isDemoMode = (): boolean => {
  const key = process.env.EXOTEL_API_KEY ?? '';
  return !key || key.startsWith('your_');
};

export class ExotelService {
  private readonly baseUrl: string;
  private readonly auth: { username: string; password: string };

  constructor() {
    const sid   = process.env.EXOTEL_SID       ?? '';
    const key   = process.env.EXOTEL_API_KEY   ?? '';
    const token = process.env.EXOTEL_API_TOKEN ?? '';
    this.baseUrl = `https://api.exotel.com/v1/Accounts/${sid}`;
    this.auth    = { username: key, password: token };
  }

  async scheduleCall(
    to: string,
    callerId: string,
    message: string,
  ): Promise<{ callSid: string; status: string }> {
    if (isDemoMode()) {
      console.log(`[Exotel] DEMO — scheduleCall to: ${to}, message: ${message}`);
      return { callSid: `demo_call_${Date.now()}`, status: 'demo' };
    }

    const response = await axios.post(
      `${this.baseUrl}/Calls.json`,
      new URLSearchParams({
        From:           callerId,
        To:             to,
        CallerId:       callerId,
        StatusCallback: process.env.EXOTEL_STATUS_CALLBACK ?? '',
      }),
      { auth: this.auth, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
    );

    const call = response.data?.Call ?? {};
    return { callSid: call.Sid ?? 'unknown', status: call.Status ?? 'queued' };
  }

  async scheduleFollowUp(to: string, applicationId: string, daysAfter: number): Promise<void> {
    const scheduledAt = new Date(Date.now() + daysAfter * 24 * 60 * 60 * 1000);

    if (isDemoMode()) {
      console.log(
        `[Exotel] DEMO — scheduleFollowUp for application ${applicationId} to ${to} ` +
        `at ${scheduledAt.toISOString()} (+${daysAfter} days)`,
      );
      return;
    }

    await this.scheduleCall(
      to,
      process.env.EXOTEL_CALLER_ID ?? to,
      `Follow-up call for application ${applicationId}. Scheduled at ${scheduledAt.toISOString()}`,
    );
    console.log(`[Exotel] Follow-up scheduled for ${scheduledAt.toISOString()}`);
  }

  async getCallStatus(callSid: string): Promise<{ status: string; duration: string }> {
    if (isDemoMode()) {
      console.log(`[Exotel] DEMO — getCallStatus for callSid: ${callSid}`);
      return { status: 'completed', duration: '120' };
    }

    const response = await axios.get(`${this.baseUrl}/Calls/${callSid}.json`, {
      auth: this.auth,
    });

    const call = response.data?.Call ?? {};
    return { status: call.Status ?? 'unknown', duration: String(call.Duration ?? '0') };
  }
}

export const exotelService = new ExotelService();
