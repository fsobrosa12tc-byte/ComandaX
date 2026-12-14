import type {
  CategoriaPublica,
  ProdutoComAdicionais,
  SolicitacaoFechamentoPayload,
} from "@/features/mesa/types";
import type {
  MeioPagamentoCaixa,
  ModoFechamentoConta,
  RoleEquipe,
  SetorImpressao,
  StatusChamadoGarcom,
  StatusMesa,
  StatusPedido,
  Tables,
} from "@/types/database.types";

export interface StaffContext {
  userId: string;
  equipeUsuarioId: string | null;
  email: string | null;
  isMaster: boolean;
  restauranteId: string;
  restauranteNome: string;
  restauranteSlug: string;
  role: RoleEquipe;
}

export type MesaOperacional = Pick<
  Tables<"mesas">,
  "id" | "restaurante_id" | "numero_identificador" | "qr_code_token" | "status" | "sessao_atual_id" | "updated_at"
>;

export type SessaoOperacional = Pick<
  Tables<"sessoes_mesa">,
  | "id"
  | "restaurante_id"
  | "mesa_id"
  | "aberta_em"
  | "status"
  | "modo_fechamento"
  | "qtd_pessoas_divisao"
  | "meio_pagamento_caixa"
  | "valor_total"
> & {
  solicitacao_fechamento?: SolicitacaoFechamentoPayload | null;
};

export type ChamadoOperacional = Pick<
  Tables<"chamados_garcom">,
  "id" | "restaurante_id" | "mesa_id" | "sessao_mesa_id" | "tipo" | "status" | "created_at"
> & {
  mesa_destino_id?: string | null;
};

export type ProdutoAssistido = Pick<
  Tables<"produtos">,
  "id" | "nome" | "preco" | "disponivel" | "setor_impressao"
>;

export interface PedidoResumoCaixa {
  id: string;
  sessao_mesa_id: string;
  mesa_id: string;
  cliente_nome_opcional: string | null;
  status: StatusPedido;
  created_at: string;
  itens: Array<{
    id: string;
    produto_id: string;
    produto_nome: string;
    quantidade: number;
    preco_unitario: number;
    subtotal: number;
    observacao: string | null;
    adicionais: string[];
    pago: boolean;
    valor_pago: number;
    pago_em?: string | null;
    pagador_nome?: string | null;
  }>;
}

export interface PagamentoSessaoResumo {
  id: string;
  sessao_mesa_id: string;
  tipo: "parcial_itens" | "parcial_valor" | "integral";
  meio_pagamento: MeioPagamentoCaixa;
  valor_recebido: number;
  pagador_nome: string | null;
  created_at: string;
}

export interface FechamentoDetalheRealtime {
  restauranteId: string;
  mesaId: string;
  mesaNumero: string;
  sessaoMesaId: string;
  modoFechamento: ModoFechamentoConta;
  qtdPessoasDivisao?: number;
  pagadorNome?: string | null;
  valorTotalMesa: number;
  valorIndividualCalculado?: number;
  itensSelecionados?: Array<{
    pedidoItemId: string;
    produtoNome: string;
    fracaoDivisao: number;
    valorParcela: number;
  }>;
  solicitadoEm: string;
}

export interface SalaoBootstrapData {
  staff: StaffContext;
  mesas: MesaOperacional[];
  sessoesAtivas: SessaoOperacional[];
  sessaoIdsComConsumo: string[];
  chamadosPendentes: ChamadoOperacional[];
  categorias: CategoriaPublica[];
  produtos: ProdutoComAdicionais[];
}

export interface CaixaBootstrapData {
  staff: StaffContext;
  mesas: MesaOperacional[];
  sessoesAtivas: SessaoOperacional[];
  chamadosFechamento: ChamadoOperacional[];
  pedidosAtivos: PedidoResumoCaixa[];
  pagamentosSessao: PagamentoSessaoResumo[];
}

export interface ConsumoPedidoItemDetalhe {
  id: string;
  produto_id: string;
  produto_nome: string;
  quantidade: number;
  preco_unitario: number;
  subtotal: number;
  adicionais: Array<{ nome: string; preco_adicional: number }>;
  observacao: string | null;
}

export interface ConsumoPedidoDetalhe {
  id: string;
  numero_sequencial: number;
  numero_pedido_dia?: number | null;
  cliente_nome_opcional: string | null;
  status: StatusPedido;
  observacao_geral: string | null;
  created_at: string;
  itens: ConsumoPedidoItemDetalhe[];
}

export interface ConsumoMesaDetalhe {
  mesa: MesaOperacional;
  sessao: SessaoOperacional;
  pedidos: ConsumoPedidoDetalhe[];
  totalParcial: number;
}

export interface PainelActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export type {
  MeioPagamentoCaixa,
  ModoFechamentoConta,
  SetorImpressao,
  StatusChamadoGarcom,
  StatusMesa,
  StatusPedido,
};
