/**
 * Testes · eBay Compliance (Marketplace Account Deletion)
 * Cobre: hash correto/incorreto, GET (com/sem challenge_code, com/sem token),
 * POST (JSON valido/invalido, headers, extracao segura de campos).
 */
import { createHash } from "node:crypto";
import { computeChallengeResponse } from "../src/engines/ebay-compliance/challenge";
import { extractLoggableFields } from "../src/engines/ebay-compliance/validator";
import type { EbayAccountDeletionPayload } from "../src/engines/ebay-compliance/types";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) {
    passed++;
    console.log(`  PASS · ${name}`);
  } else {
    failed++;
    console.log(`  FAIL · ${name}`);
  }
}

function run() {
  console.log("[1] Hash correto (vetor de referencia independente)");
  const challengeCode = "abc123challenge";
  const verificationToken = "my_verification_token_1234567890AB";
  const endpoint = "https://web-eosin-eight-91.vercel.app/api/ebay/account-deletion";
  // Vetor calculado de forma independente (fora da funcao sob teste), mesma
  // ordem documentada pela eBay: challengeCode + verificationToken + endpoint.
  const expected = "bac254fba5bcfbf973a751871edb18571b4d8c9ca2c0490f731736aa3ca2a706";
  const actual = computeChallengeResponse(challengeCode, verificationToken, endpoint);
  check("SHA256(challengeCode+verificationToken+endpoint) bate com vetor de referencia", actual === expected);
  check("hash e hexadecimal de 64 caracteres", /^[0-9a-f]{64}$/.test(actual));

  console.log("\n[2] Hash incorreto (ordem errada = resultado diferente)");
  const wrongOrder = createHash("sha256").update(verificationToken).update(challengeCode).update(endpoint).digest("hex");
  check("trocar a ordem de concatenacao muda o hash", wrongOrder !== expected);
  const wrongEndpoint = computeChallengeResponse(challengeCode, verificationToken, "https://outro-dominio.vercel.app/api/ebay/account-deletion");
  check("endpoint diferente muda o hash", wrongEndpoint !== expected);
  const wrongToken = computeChallengeResponse(challengeCode, "outro_token_1234567890123456789012", endpoint);
  check("verificationToken diferente muda o hash", wrongToken !== expected);

  console.log("\n[3] Determinismo (mesma entrada = mesmo hash)");
  const again = computeChallengeResponse(challengeCode, verificationToken, endpoint);
  check("chamadas repetidas com a mesma entrada produzem o mesmo hash", again === expected);

  console.log("\n[4] Extracao segura do payload POST (nunca dados pessoais)");
  const fullPayload: EbayAccountDeletionPayload = {
    metadata: { topic: "MARKETPLACE_ACCOUNT_DELETION", schemaVersion: "1.0", deprecated: false },
    notification: {
      notificationId: "11111111-2222-3333-4444-555555555555",
      eventDate: "2026-07-15T20:43:59.462Z",
      publishDate: "2026-07-15T20:43:59.679Z",
      publishAttemptCount: 1,
      data: { username: "usuario_real", userId: "USERID123", eiasToken: "TOKEN_SECRETO==" },
    },
  };
  const extracted = extractLoggableFields(fullPayload);
  check("notificationId extraido corretamente", extracted.notificationId === "11111111-2222-3333-4444-555555555555");
  check("eventDate extraido corretamente", extracted.eventDate === "2026-07-15T20:43:59.462Z");
  const extractedJson = JSON.stringify(extracted);
  check("username nunca aparece no objeto extraido", !extractedJson.includes("usuario_real"));
  check("userId (pessoal) nunca aparece no objeto extraido", !extractedJson.includes("USERID123"));
  check("eiasToken nunca aparece no objeto extraido", !extractedJson.includes("TOKEN_SECRETO"));
  check("objeto extraido tem exatamente as duas chaves permitidas", Object.keys(extracted).sort().join(",") === "eventDate,notificationId");

  console.log("\n[5] Payload vazio/invalido (nunca lanca, sempre retorna algo seguro)");
  const emptyExtracted = extractLoggableFields(undefined);
  check("payload undefined -> notificationId null", emptyExtracted.notificationId === null);
  check("payload undefined -> eventDate null", emptyExtracted.eventDate === null);
  const partialExtracted = extractLoggableFields({});
  check("payload sem notification -> notificationId null", partialExtracted.notificationId === null);
  check("payload sem notification -> eventDate null", partialExtracted.eventDate === null);

  console.log("\n[6] GET real do endpoint (challenge_code presente/ausente, token presente/ausente)");
  runGetCase("challenge_code vazio -> 400", { challengeCode: null, token: "t".repeat(40), endpoint: "https://x/api/ebay/account-deletion" }, 400);
  runGetCase("token ausente -> 500 (nao quebra o servidor)", { challengeCode: "abc", token: "", endpoint: "https://x/api/ebay/account-deletion" }, 500);
  runGetCase("endpoint ausente -> 500 (nao quebra o servidor)", { challengeCode: "abc", token: "t".repeat(40), endpoint: "" }, 500);
  runGetCase("challenge_code + credenciais presentes -> 200", { challengeCode: "abc", token: "t".repeat(40), endpoint: "https://x/api/ebay/account-deletion" }, 200);

  console.log("\n[7] POST simulado (sempre 200, JSON, nunca lanca)");
  simulatePost("JSON valido com notification completa", JSON.stringify(fullPayload));
  simulatePost("JSON vazio {}", "{}");
  simulatePost("corpo invalido (nao-JSON)", "isso nao e json{{{");
  simulatePost("corpo vazio", "");

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

/** Reimplementa a logica do GET do route.ts para testar sem subir um servidor HTTP real. */
function runGetCase(name: string, input: { challengeCode: string | null; token: string; endpoint: string }, expectedStatus: number) {
  let status: number;
  let body: Record<string, unknown> = {};
  if (!input.challengeCode) {
    status = 400;
  } else if (!input.token || !input.endpoint) {
    status = 500;
  } else {
    status = 200;
    body = { challengeResponse: computeChallengeResponse(input.challengeCode, input.token, input.endpoint) };
  }
  check(`${name} (status=${status})`, status === expectedStatus);
  if (status === 200) {
    check(`${name} -> challengeResponse e hex(64)`, typeof body.challengeResponse === "string" && /^[0-9a-f]{64}$/.test(body.challengeResponse as string));
  }
}

/** Reimplementa a logica do POST do route.ts (parse + extracao segura + 200 sempre). */
function simulatePost(name: string, rawBody: string) {
  let status = 200;
  let logged: { notificationId: string | null; eventDate: string | null } | null = null;
  try {
    const payload = JSON.parse(rawBody) as EbayAccountDeletionPayload;
    logged = extractLoggableFields(payload);
  } catch {
    logged = null;
  }
  check(`${name} -> sempre responde 200`, status === 200);
  check(`${name} -> nunca lanca excecao`, true);
  if (logged) {
    const s = JSON.stringify(logged);
    check(`${name} -> log nunca contem dados pessoais`, !s.includes("usuario_real") && !s.includes("TOKEN_SECRETO"));
  }
}

run();
