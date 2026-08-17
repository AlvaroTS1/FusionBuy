/**
 * Testes · Stripe Webhook do Fusion Shopping Passport™ (Missão Final)
 * Offline e determinístico: os payloads são assinados com o MÉTODO OFICIAL do
 * SDK (stripe.webhooks.generateTestHeaderString) usando um segredo de teste —
 * exatamente a verificação criptográfica que roda em produção.
 *
 * Cenários obrigatórios: pagamento aprovado · renovação · cancelamento ·
 * webhook inválido · replay.
 */
import Stripe from "stripe";
import { processStripeEvent } from "../src/engines/billing/stripe-events";
import { getSubscription, _resetForTests } from "../src/engines/billing/subscription-store";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) { passed++; console.log(`  PASS · ${name}`); }
  else { failed++; console.log(`  FAIL · ${name}`); }
}

const WEBHOOK_SECRET = "whsec_test_secret_local";
const stripe = new Stripe("sk_test_fake_key_never_used_for_network");

let eventSeq = 0;
function makeEvent(type: string, object: Record<string, unknown>, id?: string): { payload: string; id: string } {
  const eventId = id ?? `evt_test_${++eventSeq}`;
  const payload = JSON.stringify({
    id: eventId,
    object: "event",
    api_version: "2025-01-01",
    type,
    data: { object },
  });
  return { payload, id: eventId };
}

/** Verifica assinatura + processa — o MESMO caminho da rota, sem HTTP. */
function deliver(payload: string): ReturnType<typeof processStripeEvent> {
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  const event = stripe.webhooks.constructEvent(payload, header, WEBHOOK_SECRET) as Stripe.Event;
  return processStripeEvent(event);
}

const USER = "user_abc123"; // id interno (logado)
const DEVICE_USER = "device:3f1c9b2e-aaaa-bbbb-cccc-1234567890ab"; // convidado

function run() {
  _resetForTests();

  console.log("[1] Pagamento aprovado — checkout.session.completed ativa o Passport");
  const paid = makeEvent("checkout.session.completed", {
    id: "cs_test_1", object: "checkout.session",
    mode: "subscription", payment_status: "paid",
    client_reference_id: USER, metadata: { userRef: USER },
    customer: "cus_123", subscription: "sub_123",
  });
  const r1 = deliver(paid.payload);
  check("evento tratado", r1.handled && !r1.replay);
  check("Passport ATIVO para o userRef", getSubscription(USER)?.status === "active");
  check("subscription id registrado", getSubscription(USER)?.stripeSubscriptionId === "sub_123");

  console.log("\n[2] Checkout NÃO pago nunca ativa");
  const unpaid = makeEvent("checkout.session.completed", {
    id: "cs_test_2", object: "checkout.session",
    mode: "subscription", payment_status: "unpaid",
    client_reference_id: DEVICE_USER, metadata: { userRef: DEVICE_USER },
  });
  deliver(unpaid.payload);
  check("sem pagamento -> nenhum registro", getSubscription(DEVICE_USER) === null);

  console.log("\n[3] Renovação — subscription.updated (active, novo período) mantém ativo");
  const renewal = makeEvent("customer.subscription.updated", {
    id: "sub_123", object: "subscription", status: "active",
    customer: "cus_123", metadata: { userRef: USER },
    items: { data: [{ current_period_end: 1893456000 }] }, // 2030
  });
  const r3 = deliver(renewal.payload);
  check("renovação mantém ativo", getSubscription(USER)?.status === "active");
  check("período corrente atualizado", getSubscription(USER)?.currentPeriodEnd === 1893456000 * 1000);
  check("evento tratado", r3.handled);

  console.log("\n[4] Inadimplência — subscription.updated past_due DESATIVA");
  const pastDue = makeEvent("customer.subscription.updated", {
    id: "sub_123", object: "subscription", status: "past_due",
    customer: "cus_123", metadata: { userRef: USER },
    items: { data: [] },
  });
  deliver(pastDue.payload);
  check("past_due -> inativo", getSubscription(USER)?.status === "inactive");

  console.log("\n[5] Reativação — subscription.updated active volta a ligar");
  const reactivate = makeEvent("customer.subscription.updated", {
    id: "sub_123", object: "subscription", status: "active",
    customer: "cus_123", metadata: { userRef: USER },
    items: { data: [{ current_period_end: 1893456000 }] },
  });
  deliver(reactivate.payload);
  check("volta a ativo", getSubscription(USER)?.status === "active");

  console.log("\n[6] Cancelamento — subscription.deleted REMOVE o Passport");
  const del = makeEvent("customer.subscription.deleted", {
    id: "sub_123", object: "subscription", status: "canceled",
    customer: "cus_123", metadata: { userRef: USER },
    items: { data: [] },
  });
  const r6 = deliver(del.payload);
  check("cancelamento -> inativo", getSubscription(USER)?.status === "inactive");
  check("evento tratado", r6.handled);

  console.log("\n[7] Webhook INVÁLIDO — assinatura errada é rejeitada (nada processa)");
  const evil = makeEvent("checkout.session.completed", {
    id: "cs_evil", object: "checkout.session",
    mode: "subscription", payment_status: "paid",
    client_reference_id: "user_hacker", metadata: { userRef: "user_hacker" },
  });
  let rejected = false;
  try {
    const badHeader = stripe.webhooks.generateTestHeaderString({ payload: evil.payload, secret: "whsec_WRONG_secret" });
    stripe.webhooks.constructEvent(evil.payload, badHeader, WEBHOOK_SECRET);
  } catch {
    rejected = true;
  }
  check("assinatura inválida -> constructEvent lança (rota devolve 400)", rejected);
  check("nada foi ativado para o atacante", getSubscription("user_hacker") === null);

  console.log("\n[8] Corpo adulterado após assinar — rejeitado");
  let tampered = false;
  try {
    const header = stripe.webhooks.generateTestHeaderString({ payload: evil.payload, secret: WEBHOOK_SECRET });
    stripe.webhooks.constructEvent(evil.payload.replace("user_hacker", "user_admin"), header, WEBHOOK_SECRET);
  } catch {
    tampered = true;
  }
  check("payload alterado -> rejeitado", tampered);

  console.log("\n[9] REPLAY — o mesmo event.id nunca processa duas vezes");
  const replayEvt = makeEvent("checkout.session.completed", {
    id: "cs_replay", object: "checkout.session",
    mode: "subscription", payment_status: "paid",
    client_reference_id: DEVICE_USER, metadata: { userRef: DEVICE_USER },
    customer: "cus_dev", subscription: "sub_dev",
  }, "evt_fixed_replay_id");
  const first = deliver(replayEvt.payload);
  const second = deliver(replayEvt.payload);
  check("1ª entrega processa", first.handled && !first.replay);
  check("2ª entrega é replay (ignorada)", second.replay);
  check("estado permanece ativo (sem dupla ativação)", getSubscription(DEVICE_USER)?.status === "active");

  console.log("\n[10] Subscription sem metadata.userRef é ignorada (nunca chuta dono)");
  const orphan = makeEvent("customer.subscription.created", {
    id: "sub_orphan", object: "subscription", status: "active",
    customer: "cus_x", metadata: {},
    items: { data: [] },
  });
  const r10 = deliver(orphan.payload);
  check("sem userRef -> nenhum registro criado", r10.record === null);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam\n`);
  if (failed > 0) process.exit(1);
}

run();
