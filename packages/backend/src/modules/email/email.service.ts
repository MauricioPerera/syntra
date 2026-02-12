import { env } from '../../env.js';
import { logger } from '../../lib/logger.js';

export class EmailService {
  private static instance: EmailService;

  static getInstance(): EmailService {
    if (!EmailService.instance) {
      EmailService.instance = new EmailService();
    }
    return EmailService.instance;
  }

  /**
   * Send an email.
   *
   * TODO: Replace stub with real SMTP transport (e.g. nodemailer, Resend, or
   * a fetch-based relay). For now this logs the email payload and returns
   * a success indicator so calling code can be wired up immediately.
   */
  async sendEmail(options: {
    to: string | string[];
    subject: string;
    html: string;
    text?: string;
  }): Promise<{ success: boolean; messageId: string }> {
    const recipients = Array.isArray(options.to) ? options.to : [options.to];
    const messageId = `msg_${crypto.randomUUID()}`;

    logger.info(
      {
        messageId,
        to: recipients,
        subject: options.subject,
      },
      'email.send (stub)',
    );

    // TODO: Implement real sending via SMTP_HOST, SMTP_PORT, SMTP_USER,
    // SMTP_PASS environment variables when ready.

    return { success: true, messageId };
  }
}
