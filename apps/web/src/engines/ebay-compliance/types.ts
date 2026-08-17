/**
 * eBay Compliance · Tipos (Marketplace Account Deletion/Closure Notifications)
 * Fiel ao payload oficial documentado em developer.ebay.com/marketplace-account-deletion.
 * Nenhum campo inventado.
 */

export interface EbayNotificationMetadata {
  topic: string;
  schemaVersion: string;
  deprecated: boolean;
}

/** Dados pessoais do usuario eBay — nunca logados nem persistidos por este modulo. */
export interface EbayNotificationPersonalData {
  username?: string;
  userId?: string;
  eiasToken?: string;
}

export interface EbayNotificationInner {
  notificationId?: string;
  eventDate?: string;
  publishDate?: string;
  publishAttemptCount?: number;
  data?: EbayNotificationPersonalData;
}

/** Corpo POSTado pela eBay a cada solicitacao de exclusao de conta. */
export interface EbayAccountDeletionPayload {
  metadata?: EbayNotificationMetadata;
  notification?: EbayNotificationInner;
}

/** Resposta exigida pela eBay ao desafio GET ?challenge_code=. */
export interface EbayChallengeResponseBody {
  challengeResponse: string;
}

/** Unico subconjunto de campos que este modulo registra em log. */
export interface EbayLoggedNotification {
  notificationId: string | null;
  eventDate: string | null;
}
