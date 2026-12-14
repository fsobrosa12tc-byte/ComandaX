import type {
  MeioPagamentoCaixa,
  PlanoComandax,
  RoleEquipe,
  SetorImpressao,
  StatusAssinatura,
  Tables,
} from "@/types/database.types";

export interface AdminStaffContext {
  userId: string;
  email: string | null;
  isMaster: boolean;
  restauranteId: string;
  restauranteNome: string;
  restauranteSlug: string;
  restauranteLogoUrl: string | null;
  plano: PlanoComandax;
  limiteMesas: number;
  iaUpsellAtiva: boolean;
  multiImpressoraAtiva: boolean;
  role: RoleEquipe;
}

export type DashboardPeriodKey = "hoje" | "7d" | "30d" | "custom";

export interface DashboardKpis {
  faturamentoBruto: number;
  comparativoPeriodoPercent: number | null;
  consumoEmAbertoSalao: number;
  ticketMedioMesa: number;
  totalSessoesAtendidas: number;
  mesasAtivasAgora: number;
  totalMesasAtivas: number;
  tempoMedioGiroMinutos: number;
  taxaConversaoIaPercent: number;
  receitaIncrementalIa: number;
  totalPedidos: number;
  pedidosComIa: number;
  totalCanceladoReais: number;
  totalCancelamentos: number;
}

export interface VendaPorHoraPoint {
  hora: string;
  pedidos: number;
  receita: number;
}

export interface TopProdutoPoint {
  produtoId: string;
  nome: string;
  quantidade: number;
  receita: number;
}

export interface MeioPagamentoPoint {
  meio: MeioPagamentoCaixa;
  label: string;
  total: number;
  quantidade: number;
  percentual: number;
}

export interface CancelamentoAuditItem {
  id: string;
  mesaNumero: string;
  clienteNome: string | null;
  observacoes: string | null;
  valorCancelado: number;
  createdAt: string;
}

export interface DashboardBootstrapData {
  staff: AdminStaffContext;
  periodo: {
    key: DashboardPeriodKey;
    dias: number;
    from: string;
    to: string;
  };
  kpis: DashboardKpis;
  vendasPorHora: VendaPorHoraPoint[];
  topProdutos: TopProdutoPoint[];
  meiosPagamento: MeioPagamentoPoint[];
  cancelamentos: CancelamentoAuditItem[];
}

export type CategoriaAdmin = Pick<
  Tables<"categorias">,
  "id" | "nome" | "descricao" | "ordem" | "ativa"
>;

export type ProdutoAdmin = Pick<
  Tables<"produtos">,
  | "id"
  | "categoria_id"
  | "nome"
  | "descricao"
  | "preco"
  | "foto_url"
  | "disponivel"
  | "setor_impressao"
  | "tags_ia"
  | "ordem"
>;

export interface GrupoAdicionalAdmin {
  id: string;
  nome: string;
  min_escolhas: number;
  max_escolhas: number;
  itens: Array<{
    id: string;
    nome: string;
    preco_adicional: number;
    disponivel: boolean;
  }>;
}

export interface CardapioAdminBootstrapData {
  staff: AdminStaffContext;
  categorias: CategoriaAdmin[];
  produtos: ProdutoAdmin[];
  gruposAdicionais: GrupoAdicionalAdmin[];
}

export type MesaAdmin = Pick<
  Tables<"mesas">,
  "id" | "numero_identificador" | "qr_code_token" | "status" | "created_at"
>;

export interface MesasAdminBootstrapData {
  staff: AdminStaffContext;
  mesas: MesaAdmin[];
}

export type MembroEquipeAdmin = Pick<
  Tables<"equipe_usuarios">,
  "id" | "user_id" | "nome" | "email" | "role" | "ativo" | "created_at"
>;

export interface AssinaturaAdmin {
  plano: PlanoComandax;
  status: string;
  renovacaoEm: string | null;
}

export interface EquipePlanosBootstrapData {
  staff: AdminStaffContext;
  membros: MembroEquipeAdmin[];
  assinaturaAtual: AssinaturaAdmin | null;
}

export interface AdminActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export const PLANOS_SAAS_CATALOGO: Array<{
  id: PlanoComandax;
  nome: string;
  precoMensal: number;
  precoAnualEquivalente: number;
  limiteMesas: number;
  iaUpsellAtiva: boolean;
  multiImpressoraAtiva: boolean;
  destaque?: boolean;
  recursos: string[];
}> = [
  {
    id: "start",
    nome: "ComandaX Start",
    precoMensal: 99.9,
    precoAnualEquivalente: 83.25,
    limiteMesas: 15,
    iaUpsellAtiva: false,
    multiImpressoraAtiva: false,
    recursos: [
      "Até 15 mesas ativas com QR Code",
      "Trava Anti-Trote + Comanda em Tempo Real",
      "1 impressora térmica ESC/POS (58mm/80mm)",
      "Frente de Caixa + Divisão Inteligente",
    ],
  },
  {
    id: "pro",
    nome: "ComandaX Pro",
    precoMensal: 169.9,
    precoAnualEquivalente: 141.58,
    limiteMesas: 40,
    iaUpsellAtiva: true,
    multiImpressoraAtiva: true,
    destaque: true,
    recursos: [
      "Até 40 mesas ativas com QR Code",
      "Motor de Upsell Contextual IA (Chef IA)",
      "Multi-impressora (Cozinha, Bar e Copa)",
      "Dashboard Executiva + Insights IA",
    ],
  },
  {
    id: "enterprise",
    nome: "ComandaX Enterprise / AI",
    precoMensal: 249.9,
    precoAnualEquivalente: 208.25,
    limiteMesas: 9999,
    iaUpsellAtiva: true,
    multiImpressoraAtiva: true,
    recursos: [
      "Mesas ilimitadas no salão",
      "Chef IA + Analista Executivo IA prioritário",
      "Multi-impressora ilimitada por setor",
      "Suporte prioritário e onboarding dedicado",
    ],
  },
];

export type { MeioPagamentoCaixa, PlanoComandax, RoleEquipe, SetorImpressao, StatusAssinatura };
