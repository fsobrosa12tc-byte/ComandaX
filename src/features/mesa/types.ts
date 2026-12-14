import type {
  ModoFechamentoConta,
  StatusChamadoGarcom,
  StatusMesa,
  StatusPedido,
  StatusSessaoMesa,
  Tables,
} from "@/types/database.types";

export type RestaurantePublico = Pick<
  Tables<"restaurantes">,
  "id" | "nome" | "slug" | "logo_url" | "ativo" | "ia_upsell_ativa"
>;

export type MesaPublica = Pick<
  Tables<"mesas">,
  "id" | "restaurante_id" | "numero_identificador" | "qr_code_token" | "status" | "sessao_atual_id"
>;

export type SessaoMesaPublica = Pick<
  Tables<"sessoes_mesa">,
  | "id"
  | "restaurante_id"
  | "mesa_id"
  | "status"
  | "aberta_em"
  | "modo_fechamento"
  | "qtd_pessoas_divisao"
  | "valor_total"
>;

export type CategoriaPublica = Pick<
  Tables<"categorias">,
  "id" | "nome" | "descricao" | "ordem"
>;

export type ItemAdicionalPublico = Pick<
  Tables<"itens_adicionais">,
  "id" | "grupo_id" | "nome" | "preco_adicional" | "disponivel"
>;

export interface GrupoAdicionalComItens {
  id: string;
  produto_id: string;
  nome: string;
  min_escolhas: number;
  max_escolhas: number;
  ordem: number;
  itens: ItemAdicionalPublico[];
}

export interface ProdutoComAdicionais {
  id: string;
  restaurante_id: string;
  categoria_id: string;
  nome: string;
  descricao: string | null;
  preco: number;
  foto_url: string | null;
  disponivel: boolean;
  setor_impressao: Tables<"produtos">["setor_impressao"];
  tags_ia: string[];
  ordem: number;
  grupos_adicionais: GrupoAdicionalComItens[];
}

export interface AdicionalSelecionado {
  grupo_id: string;
  grupo_nome: string;
  item_id: string;
  nome: string;
  preco_adicional: number;
}

export interface SolicitacaoFechamentoPayload {
  modo: ModoFechamentoConta;
  itens_ids: string[];
  qtd_pessoas?: number;
  valor_itens_selecionados?: number;
  valor_solicitado: number;
  pagador_nome?: string | null;
  solicitado_em: string;
}

export interface PedidoItemComProduto {
  id: string;
  pedido_id: string;
  produto_id: string;
  produto_nome: string;
  quantidade: number;
  preco_unitario: number;
  adicionais_selecionados: AdicionalSelecionado[];
  observacao: string | null;
  origem_ia_upsell: boolean;
  pago: boolean;
  valor_pago: number;
  pago_em: string | null;
  pagador_nome: string | null;
  subtotal: number;
  created_at: string;
}

export interface PedidoComItens {
  id: string;
  numero_sequencial?: number;
  numero_pedido_dia?: number | null;
  restaurante_id: string;
  sessao_mesa_id: string;
  mesa_id: string;
  cliente_nome_opcional: string | null;
  origem_ia_upsell: boolean;
  status: StatusPedido;
  observacao_geral: string | null;
  created_at: string;
  itens: PedidoItemComProduto[];
}

export interface ItemCarrinhoLocal {
  localId: string;
  produtoId: string;
  produtoNome: string;
  precoBase: number;
  quantidade: number;
  adicionais: AdicionalSelecionado[];
  observacaoItem: string;
  precoUnitarioComAdicionais: number;
  origemIaUpsell?: boolean;
}

export interface MesaBootstrapData {
  restaurante: RestaurantePublico;
  mesa: MesaPublica;
  sessaoAtiva: SessaoMesaPublica | null;
  aberturaSolicitada: boolean;
  totalPagoParcialValor?: number;
  categorias: CategoriaPublica[];
  produtos: ProdutoComAdicionais[];
  pedidos: PedidoComItens[];
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface FechamentoBroadcastPayload {
  restauranteId: string;
  mesaId: string;
  mesaNumero: string;
  sessaoMesaId: string;
  modoFechamento: ModoFechamentoConta;
  qtdPessoasDivisao?: number;
  pagadorNome?: string | null;
  valorTotalMesa: number;
  valorItensSelecionados?: number;
  valorIndividualCalculado?: number;
  itensSelecionados?: Array<{
    pedidoItemId: string;
    produtoNome: string;
    fracaoDivisao: number;
    valorParcela: number;
  }>;
  solicitadoEm: string;
}

export type {
  ModoFechamentoConta,
  StatusChamadoGarcom,
  StatusMesa,
  StatusPedido,
  StatusSessaoMesa,
};
