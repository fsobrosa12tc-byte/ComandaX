import type { StaffContext } from "@/features/painel/types";
import type {
  FormatoImpressaoCozinha,
  ModoOperacaoCozinha,
  SetorImpressao,
  StatusPedido,
} from "@/types/database.types";

export type SetorFiltroCozinha = "todos" | "cozinha" | "bar_copa";

export interface PedidoKanbanItem {
  id: string;
  pedido_id: string;
  produto_id: string;
  produto_nome: string;
  setor_impressao: SetorImpressao;
  quantidade: number;
  adicionais: string[];
  observacao: string | null;
}

export interface PedidoKanban {
  id: string;
  restaurante_id: string;
  mesa_id: string;
  mesa_numero: string;
  numero_sequencial: number;
  numero_pedido_dia: number | null;
  status: StatusPedido;
  cliente_nome_opcional: string | null;
  lancado_por_garcom_id: string | null;
  observacao_geral: string | null;
  created_at: string;
  itens: PedidoKanbanItem[];
}

export interface CozinhaBootstrapData {
  staff: StaffContext;
  sequenciaPedidoAtual: number;
  modoOperacao: ModoOperacaoCozinha;
  formatoImpressao: FormatoImpressaoCozinha;
  pedidos: PedidoKanban[];
}
