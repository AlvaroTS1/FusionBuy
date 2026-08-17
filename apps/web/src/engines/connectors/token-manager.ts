/**
 * Connectors · Token Manager (Sprint 7)
 * Ciclo de vida de credenciais OAuth: client_credentials e refresh_token,
 * expiração, rotação (o provedor pode devolver um novo refresh_token) e
 * renovação automática antes de expirar. Nenhuma credencial vive no código.
 */
import type { Clock } from "./resilience";

export interface TokenResponse {
  access_token: string;
  expires_in: number; // segundos
  refresh_token?: string; // provedores que rotacionam devolvem um novo
}

export type TokenFetcher = (refreshToken?: string) => Promise<TokenResponse>;

export class TokenManager {
  private accessToken: string | null = null;
  private refreshToken: string | undefined;
  private expiresAt = 0;

  constructor(
    private readonly fetcher: TokenFetcher,
    initialRefreshToken?: string,
    private readonly skewMs = 60_000, // renova 60s antes de expirar
    private readonly now: Clock = () => Date.now(),
  ) {
    this.refreshToken = initialRefreshToken;
  }

  /** Retorna um access_token válido, renovando automaticamente se necessário. */
  async getAccessToken(): Promise<string> {
    if (this.accessToken && this.now() < this.expiresAt - this.skewMs) {
      return this.accessToken;
    }
    return this.renew();
  }

  private async renew(): Promise<string> {
    const res = await this.fetcher(this.refreshToken);
    this.accessToken = res.access_token;
    this.expiresAt = this.now() + (res.expires_in ?? 3600) * 1000;
    // Rotação: se o provedor devolveu um novo refresh_token, adota-o.
    if (res.refresh_token) this.refreshToken = res.refresh_token;
    return this.accessToken;
  }

  /** Diagnóstico para o health monitor (sem expor o token). */
  status(): { authenticated: boolean; expiresInMs: number } {
    return {
      authenticated: this.accessToken != null && this.now() < this.expiresAt,
      expiresInMs: Math.max(0, this.expiresAt - this.now()),
    };
  }
}
