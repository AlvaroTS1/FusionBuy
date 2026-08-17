/**
 * Auth · Configuracao (Fase 9)
 * Estrutura de autenticacao (Google + Email) pronta para receber credenciais.
 * O MVP roda em modo convidado; ao configurar as envs + habilitar FEATURE_AUTH,
 * conecte um provedor (ex.: NextAuth/Auth.js) usando estes descritores.
 */
import { config } from "@/kernel/config";
import { features } from "@/kernel/feature-flags";

export interface AuthProviderDescriptor {
  id: "google" | "email";
  label: string;
  configured: boolean;
}

export function authProviders(): AuthProviderDescriptor[] {
  return [
    { id: "google", label: "Entrar com Google", configured: config.auth.googleEnabled },
    { id: "email", label: "Entrar com e-mail", configured: Boolean(config.auth.secret) },
  ];
}

export function authStatus() {
  return {
    enabled: features.auth,
    mode: features.auth ? "providers" : "guest",
    providers: authProviders(),
  };
}
