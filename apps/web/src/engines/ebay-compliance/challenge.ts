/**
 * eBay Compliance · Challenge (Marketplace Account Deletion)
 * Calcula o challengeResponse exigido pela eBay para validar o endpoint de
 * notificacoes, conforme documentacao oficial
 * (developer.ebay.com/marketplace-account-deletion):
 *   SHA256(challengeCode + verificationToken + endpoint) em hexadecimal.
 * A ordem de concatenacao e literal — trocar a ordem invalida a verificacao.
 */
import { createHash } from "node:crypto";

export function computeChallengeResponse(challengeCode: string, verificationToken: string, endpoint: string): string {
  const hash = createHash("sha256");
  hash.update(challengeCode);
  hash.update(verificationToken);
  hash.update(endpoint);
  return hash.digest("hex");
}
