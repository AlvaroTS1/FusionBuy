"use client";

/**
 * Fusion Shopping Passport™ (Polimento Absoluto)
 * Preços REAIS lidos da Stripe via /api/passport/plans — o valor exibido é
 * sempre o mesmo do checkout. Desenho voltado a conversão: preço visível em
 * cada opção, economia do anual calculada de verdade (nunca inventada),
 * um CTA único e claro. A ativação continua 100% no webhook.
 */
import { useEffect, useState } from "react";
import { brl } from "@/lib/format";
import { getDeviceId } from "@/lib/device-id";
import { usePassport } from "@/lib/passport";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import { useT } from "@/i18n/context";

const PERK_ICONS = ["📡", "🖥️", "🗂️", "⚖️"];

type Interval = "monthly" | "yearly";
interface PlanInfo { amountBRL: number; interval: "month" | "year" }

export function PassportModal({ onClose }: { onClose: () => void }) {
  const dict = useT();
  const [status, setStatus] = useState<"idle" | "loading" | "unavailable">("idle");
  const [interval, setInterval] = useState<Interval>("yearly");
  const [plans, setPlans] = useState<{ monthly: PlanInfo | null; yearly: PlanInfo | null } | null>(null);
  const isActive = usePassport();

  // Preços reais (mesma fonte do checkout). Falha de rede → modal segue sem
  // números, nunca com número inventado.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/passport/plans")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!cancelled && j) setPlans(j);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Foco inicial + Tab preso dentro do diálogo + Escape fecha + foco volta ao abrir (a11y).
  const dialogRef = useDialogA11y(onClose);

  const monthly = plans?.monthly ?? null;
  const yearly = plans?.yearly ?? null;
  // Economia REAL do anual vs 12x o mensal — só aparece se existir de fato.
  const yearlySavingsPct =
    monthly && yearly && monthly.amountBRL * 12 > yearly.amountBRL
      ? Math.round((1 - yearly.amountBRL / (monthly.amountBRL * 12)) * 100)
      : null;
  const selected = interval === "monthly" ? monthly : yearly;

  const subscribe = async () => {
    setStatus("loading");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interval, deviceId: getDeviceId() }),
      });
      const json = await res.json();
      if (json.checkoutUrl) {
        window.location.href = json.checkoutUrl; // Stripe Checkout oficial
        return;
      }
      setStatus("unavailable");
    } catch {
      setStatus("unavailable");
    }
  };

  const planButton = (key: Interval, label: string, plan: PlanInfo | null, badge?: string | null) => {
    const active = interval === key;
    return (
      <button
        role="radio"
        aria-checked={active}
        onClick={() => setInterval(key)}
        className={`relative flex-1 rounded-2xl px-3 py-3 text-left transition-colors ${
          active ? "bg-accent text-white shadow-[0_10px_30px_-12px_var(--glow)]" : "btn-ghost hairline"
        }`}
      >
        {badge && (
          <span className="absolute -top-2.5 right-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
            {badge}
          </span>
        )}
        <span className="block text-xs font-semibold uppercase tracking-wide opacity-80">{label}</span>
        <span className="mt-0.5 block text-lg font-bold leading-tight">
          {plan ? (
            <>
              {brl(plan.amountBRL)}
              <span className="text-xs font-normal opacity-70">{plan.interval === "year" ? dict.passport.perYear : dict.passport.perMonth}</span>
            </>
          ) : (
            <span className="text-sm font-medium opacity-70">{dict.passport.seeAtCheckout}</span>
          )}
        </span>
        {key === "yearly" && plan && monthly && (
          <span className="block text-[11px] opacity-75">{dict.passport.equivalentPerMonth(brl(plan.amountBRL / 12))}</span>
        )}
      </button>
    );
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm outline-none animate-fade-in sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={dict.passport.pitchTitle}
    >
      <div className="glass max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-4xl rounded-b-4xl animate-scale-in sm:rounded-4xl" onClick={(e) => e.stopPropagation()}>
        <div className="lumin-line h-[2px] w-full" />
        <div className="p-7">
          <div className="mb-1 inline-flex items-center gap-2 text-sm font-semibold text-accent">
            <span className="h-1.5 w-1.5 animate-breathe rounded-full bg-accent" /> {dict.passport.badge}
          </div>

          {isActive ? (
            <>
              <div className="mt-1 flex items-center gap-3">
                <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-500">
                  <span className="text-xl" aria-hidden>✓</span>
                  <span className="absolute inset-0 rounded-full bg-emerald-500/25 blur-md animate-breathe" aria-hidden />
                </span>
                <h2 className="text-2xl font-bold tracking-tight">{dict.passport.activeTitle}</h2>
              </div>
              <p className="mt-2 text-sm muted">{dict.passport.activeSubtitle}</p>
              <button onClick={onClose} className="btn-primary mt-6 min-h-[44px] w-full rounded-2xl py-3 font-semibold">
                {dict.passport.continue}
              </button>
            </>
          ) : (
            <>
              <h2 className="text-xl font-bold tracking-tight">{dict.passport.pitchTitle}</h2>

              <div className="mt-4 flex gap-2" role="radiogroup" aria-label={dict.passport.pitchTitle}>
                {planButton("yearly", dict.passport.yearly, yearly, yearlySavingsPct ? `−${yearlySavingsPct}%` : null)}
                {planButton("monthly", dict.passport.monthly, monthly)}
              </div>

              <ul className="mt-5 space-y-2.5">
                {dict.passport.perks.map((text, i) => (
                  <li key={text} className="flex items-center gap-3 text-sm">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent" aria-hidden>{PERK_ICONS[i]}</span>
                    {text}
                  </li>
                ))}
              </ul>

              <button
                onClick={subscribe}
                disabled={status === "loading"}
                className="btn-primary mt-6 min-h-[44px] w-full rounded-2xl py-3.5 font-semibold disabled:opacity-60"
              >
                {status === "loading"
                  ? dict.passport.subscribeLoading
                  : selected
                    ? dict.passport.subscribeCta(brl(selected.amountBRL), selected.interval === "year" ? dict.passport.yearly : dict.passport.monthly)
                    : dict.passport.subscribeGeneric}
              </button>
              <p className="mt-2 text-center text-[11px] muted">{dict.passport.securePayment}</p>

              {status === "unavailable" && (
                <p className="mt-3 text-center text-xs muted">{dict.passport.unavailable}</p>
              )}

              <button onClick={onClose} className="mt-1 min-h-[44px] w-full py-2 text-sm muted hover:text-[color:var(--text)]">
                {dict.passport.notNow}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
