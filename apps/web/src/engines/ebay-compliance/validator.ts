/**
 * eBay Compliance · Validator
 * Le exclusivamente as variaveis de ambiente deste modulo via process.env —
 * nunca hardcoded. Extrai do payload de notificacao apenas notificationId e
 * eventDate; nunca acessa nem repassa dados pessoais (username/userId/eiasToken).
 */
import type { EbayAccountDeletionPayload, EbayLoggedNotification } from "./types";

function str(key: string): string {
  return process.env[key] ?? "";
}

export const ebayComplianceConfig = {
  verificationToken: () => str("EBAY_VERIFICATION_TOKEN"),
  notificationEndpoint: () => str("EBAY_NOTIFICATION_ENDPOINT"),
  get isConfigured(): boolean {
    return this.verificationToken().length > 0 && this.notificationEndpoint().length > 0;
  },
};

/** Extrai somente os dois campos permitidos — nunca metadata.data (dados pessoais). */
export function extractLoggableFields(payload: EbayAccountDeletionPayload | null | undefined): EbayLoggedNotification {
  return {
    notificationId: payload?.notification?.notificationId ?? null,
    eventDate: payload?.notification?.eventDate ?? null,
  };
}
