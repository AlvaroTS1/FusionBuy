import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Termos de Uso · Fusion Buy" };

export default function TermosPage() {
  return (
    <LegalPage title="Termos de Uso" updated="01/12/2026">
      <p>
        O Fusion Buy AI é um assistente de compras operado pela ATS Sistemas. Ele ajuda você a encontrar e comparar
        produtos de lojas parceiras. Ao usar o site, você concorda com estes termos.
      </p>

      <h2>1. O que o Fusion Buy faz</h2>
      <p>
        Mostramos ofertas de lojas parceiras e de outros catálogos, organizadas por relevância, preço e outros critérios.
        <strong> O Fusion Buy não vende produtos</strong>: a compra, o pagamento, a entrega, a troca e a garantia são feitos
        diretamente com a loja escolhida, sob as regras dela.
      </p>

      <h2>2. Links de afiliado</h2>
      <p>
        Muitos links levam a lojas parceiras por meio de programas de afiliados (como a Awin). Quando você compra por esses
        links, o Fusion Buy pode receber uma comissão da loja. <strong>Isso não muda o preço que você paga.</strong> Destaques
        pagos, se existirem, serão sempre identificados e separados do resultado orgânico.
      </p>

      <h2>3. Preços, estoque e produtos importados</h2>
      <ul>
        <li>Preço, estoque, frete e condições são informados pelas lojas e podem mudar a qualquer momento. Vale sempre o que a loja mostrar no momento da compra.</li>
        <li>Ofertas marcadas como <strong>importadas</strong> são de lojas fora do Brasil: o preço exibido não inclui frete internacional nem impostos de importação.</li>
        <li>Resumos e recomendações podem ser gerados com apoio de inteligência artificial e podem conter erros. Confira os detalhes na página da loja.</li>
      </ul>

      <h2>4. Uso adequado</h2>
      <p>
        Não é permitido usar o site para coletar dados em massa, sobrecarregar o serviço, burlar limites de uso ou praticar
        fraudes, incluindo cliques artificiais em links de afiliado.
      </p>

      <h2>5. Conta e assinatura</h2>
      <p>
        Algumas funções exigem conta (por exemplo, login com Google). Planos pagos, quando contratados, são cobrados pela
        Stripe e podem ser cancelados a qualquer momento, valendo até o fim do período já pago.
      </p>

      <h2>6. Responsabilidade</h2>
      <p>
        O Fusion Buy se esforça para mostrar informações corretas, mas não garante que todas estejam atualizadas e não
        responde por produtos, entregas ou atendimento das lojas.
      </p>

      <h2>7. Contato e alterações</h2>
      <p>
        Estes termos podem ser atualizados; a data acima indica a versão vigente. Dúvidas:{" "}
        <a className="underline" href="https://www.atssistemas.ia.br" target="_blank" rel="noopener noreferrer">atssistemas.ia.br</a>.
        Veja também a <a className="underline" href="/privacidade">Política de Privacidade</a>.
      </p>
    </LegalPage>
  );
}
