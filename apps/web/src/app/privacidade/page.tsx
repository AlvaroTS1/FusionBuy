import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Política de Privacidade · Fusion Buy" };

export default function PrivacidadePage() {
  return (
    <LegalPage title="Política de Privacidade" updated="01/12/2026">
      <p>
        Esta política explica quais dados o Fusion Buy AI (operado pela ATS Sistemas) trata, para quê, e quais são os seus
        direitos pela Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018).
      </p>

      <h2>1. Dados que tratamos</h2>
      <ul>
        <li><strong>Buscas:</strong> o texto que você digita ou fala, e fotos que você envia para identificar um produto.</li>
        <li><strong>Conta (opcional):</strong> nome, e-mail e foto do seu login Google, além de favoritos, coleções, histórico de buscas e preferências salvas.</li>
        <li><strong>Assinatura (opcional):</strong> status do plano. Os dados de cartão são tratados apenas pela Stripe, nunca pelo Fusion Buy.</li>
        <li><strong>No seu navegador:</strong> um identificador anônimo do dispositivo, favoritos e preferências (idioma, avisos já vistos), guardados em armazenamento local.</li>
        <li><strong>Técnicos:</strong> endereço IP e registros de acesso, usados para segurança e limite de uso.</li>
      </ul>

      <h2>2. Para que usamos</h2>
      <ul>
        <li>Executar a busca e comparar ofertas (execução do serviço que você pediu).</li>
        <li>Manter sua conta, favoritos e histórico sincronizados entre dispositivos.</li>
        <li>Prevenir abuso e manter o serviço estável (legítimo interesse).</li>
        <li>Medir o uso de forma agregada para melhorar os resultados.</li>
      </ul>
      <p>Não vendemos seus dados pessoais.</p>

      <h2>3. Com quem compartilhamos</h2>
      <ul>
        <li><strong>OpenAI:</strong> o texto da busca e, quando você envia, a foto, para interpretar o pedido e resumir resultados.</li>
        <li><strong>Lojas e redes de afiliados</strong> (como a Awin): quando você clica numa oferta, você vai para o site da loja, que passa a tratar seus dados pela política dela.</li>
        <li><strong>Infraestrutura:</strong> Vercel (hospedagem), Neon (banco de dados), Google (login) e Stripe (pagamentos).</li>
      </ul>
      <p>Alguns desses fornecedores processam dados fora do Brasil, com as salvaguardas previstas na LGPD.</p>

      <h2>4. Por quanto tempo</h2>
      <p>
        Dados da conta ficam guardados enquanto a conta existir. Ao excluir a conta, apagamos os dados pessoais associados,
        exceto o que a lei exigir manter. Dados no seu navegador podem ser apagados por você a qualquer momento.
      </p>

      <h2>5. Seus direitos</h2>
      <p>
        Você pode pedir confirmação, acesso, correção, portabilidade e exclusão dos seus dados, além de revogar o
        consentimento. Faça o pedido pelo contato em{" "}
        <a className="underline" href="https://www.atssistemas.ia.br" target="_blank" rel="noopener noreferrer">atssistemas.ia.br</a>.
      </p>

      <h2>6. Alterações</h2>
      <p>
        Esta política pode ser atualizada; a data acima indica a versão vigente. Veja também os{" "}
        <a className="underline" href="/termos">Termos de Uso</a>.
      </p>
    </LegalPage>
  );
}
