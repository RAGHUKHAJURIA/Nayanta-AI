import twilio, { Twilio } from 'twilio';

const isDemoMode = (): boolean => {
  const sid = process.env.TWILIO_ACCOUNT_SID ?? '';
  return !sid || sid.startsWith('your_');
};

export class WhatsAppService {
  private client: Twilio | null = null;
  private readonly from: string;

  constructor() {
    this.from = process.env.TWILIO_WHATSAPP_FROM ?? 'whatsapp:+14155238886';
    if (!isDemoMode()) {
      this.client = twilio(
        process.env.TWILIO_ACCOUNT_SID!,
        process.env.TWILIO_AUTH_TOKEN!,
      );
    }
  }

  async sendMessage(to: string, message: string): Promise<{ sid: string; status: string }> {
    if (isDemoMode() || !this.client) {
      console.log(`[WhatsApp] DEMO — To: whatsapp:${to}\n${message}`);
      return { sid: 'demo_sid', status: 'demo' };
    }

    const result = await this.client.messages.create({
      from: this.from,
      to:   `whatsapp:${to}`,
      body: message,
    });

    return { sid: result.sid, status: result.status };
  }

  async sendStatusUpdate(
    to: string,
    applicationId: string,
    newState: string,
    schemeName: string,
  ): Promise<void> {
    const message =
      `🎯 Community Capital Grid\n\n` +
      `Your application ${applicationId} for ${schemeName} has moved to: ${newState}\n\n` +
      `Reply HELP for assistance.`;
    await this.sendMessage(to, message);
  }

  async sendDeadlineReminder(
    to: string,
    applicationId: string,
    daysLeft: number,
    schemeName: string,
  ): Promise<void> {
    const message =
      `⏰ Reminder: Your ${schemeName} application has ${daysLeft} days left to complete. ` +
      `Application ID: ${applicationId}`;
    await this.sendMessage(to, message);
  }

  async sendWelcome(to: string, name: string): Promise<void> {
    const message =
      `👋 Welcome to Community Capital Grid, ${name}!\n\n` +
      `We help you discover and apply for government schemes you're eligible for.\n\n` +
      `Reply START to begin your eligibility check.`;
    await this.sendMessage(to, message);
  }
}

export const whatsAppService = new WhatsAppService();
