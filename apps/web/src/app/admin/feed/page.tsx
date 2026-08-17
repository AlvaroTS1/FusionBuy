/**
 * /admin/feed (AWIN Feed Orchestrator V2 — Requisito 11)
 * Dashboard interno, só-leitura: estado real de cada merchant AWIN. Server
 * Component puro (lê o registry direto, sem round-trip de fetch), protegido
 * por ?key= comparado ao FEED_ADMIN_SECRET (fail-closed — mesma disciplina do
 * resto do Feed Engine). Não é parte do produto (SearchApp/UI do usuário
 * final não é tocada) — é uma tela operacional isolada.
 */
import { FeedRegistry } from "@/engines/feed/registry";
import { feedConfig } from "@/engines/feed/config";

export const dynamic = "force-dynamic";

function fmtDuration(ms: number | null): string {
  if (ms == null) return "—";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "nunca";
  return new Date(iso).toLocaleString("pt-BR");
}

const STATUS_COLOR: Record<string, string> = {
  ready: "#1a7f37",
  idle: "#6e7781",
  error: "#cf222e",
  syncing: "#9a6700",
};

export default async function FeedAdminPage({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  const { key } = await searchParams;
  const expected = feedConfig.adminSecret();

  if (!expected || key !== expected) {
    return (
      <main style={{ fontFamily: "system-ui, sans-serif", padding: 40, color: "#333" }}>
        <h1>403 — não autorizado</h1>
        <p>Acesse com <code>?key=FEED_ADMIN_SECRET</code>.</p>
      </main>
    );
  }

  const registry = new FeedRegistry();
  const [states, totalProducts] = await Promise.all([registry.states(), registry.totalProductCount()]);
  const ready = states.filter((s) => s.status === "ready").length;
  const idle = states.filter((s) => s.status === "idle").length;
  const error = states.filter((s) => s.status === "error").length;

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: 32, maxWidth: 1200, margin: "0 auto" }}>
      <h1 style={{ marginBottom: 4 }}>AWIN Feed Orchestrator V2 — Painel</h1>
      <p style={{ color: "#666", marginTop: 0 }}>
        {states.length} merchants configurados · {ready} ready · {idle} idle · {error} error · {totalProducts.toLocaleString("pt-BR")} produtos totais
      </p>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ borderBottom: "2px solid #ddd", textAlign: "left" }}>
              <th style={{ padding: "8px 12px" }}>Merchant</th>
              <th style={{ padding: "8px 12px" }}>Status</th>
              <th style={{ padding: "8px 12px" }}>Produtos</th>
              <th style={{ padding: "8px 12px" }}>Última sincronização</th>
              <th style={{ padding: "8px 12px" }}>Duração</th>
              <th style={{ padding: "8px 12px" }}>Retry</th>
              <th style={{ padding: "8px 12px" }}>Próxima tentativa</th>
              <th style={{ padding: "8px 12px" }}>Erro</th>
            </tr>
          </thead>
          <tbody>
            {states.map((s) => (
              <tr key={s.merchantKey} style={{ borderBottom: "1px solid #eee" }}>
                <td style={{ padding: "8px 12px", fontWeight: 600 }}>{s.merchantName}</td>
                <td style={{ padding: "8px 12px" }}>
                  <span style={{ color: STATUS_COLOR[s.status] ?? "#333", fontWeight: 600 }}>{s.status}</span>
                </td>
                <td style={{ padding: "8px 12px" }}>{s.productCount.toLocaleString("pt-BR")}</td>
                <td style={{ padding: "8px 12px" }}>{fmtDate(s.lastSyncAt)}</td>
                <td style={{ padding: "8px 12px" }}>{fmtDuration(s.lastDurationMs)}</td>
                <td style={{ padding: "8px 12px" }}>{s.retryCount}</td>
                <td style={{ padding: "8px 12px" }}>{fmtDate(s.nextRetryAt)}</td>
                <td style={{ padding: "8px 12px", color: "#cf222e", maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis" }}>{s.lastError ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
