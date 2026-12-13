export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type PlanoComandax = "start" | "pro" | "enterprise";
export type PlanoSaas = PlanoComandax;
export type StatusAssinatura = "trial" | "ativa" | "inadimplente" | "cancelada";
export type RoleEquipe = "owner" | "gerente" | "garcom" | "caixa";
export type StatusMesa =
  | "livre"
  | "aguardando_abertura"
  | "ocupada"
  | "fechamento_solicitado";
export type StatusSessaoMesa = "ativa" | "encerrada";
export type StatusSessao = StatusSessaoMesa;
export type ModoFechamentoConta = "integral" | "igualitario" | "por_itens";
export type ModoFechamento = ModoFechamentoConta;
export type MeioPagamentoCaixa = "credito" | "debito" | "pix" | "dinheiro";
export type MeioPagamento = MeioPagamentoCaixa;
export type SetorImpressao = "cozinha" | "bar" | "copa";
export type StatusPedido =
  | "recebido"
  | "em_preparo"
  | "pronto"
  | "entregue"
  | "cancelado";
export type StatusImpressao = "pendente" | "impresso" | "erro";
export type TipoChamadoGarcom =
  | "abertura_mesa"
  | "atendimento"
  | "fechamento_conta";
export type TipoChamado = TipoChamadoGarcom;
export type StatusChamadoGarcom = "pendente" | "atendido";
export type StatusChamado = StatusChamadoGarcom;

export interface Database {
  public: {
    Tables: {
      restaurantes: {
        Row: {
          id: string;
          nome: string;
          slug: string;
          logo_url: string | null;
          cnpj_cpf: string | null;
          telefone: string | null;
          cep: string | null;
          endereco: string | null;
          assinatura_status: string | null;
          ativo: boolean;
          plano: PlanoComandax;
          limite_mesas: number;
          ia_upsell_ativa: boolean;
          multi_impressora_ativa: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          nome: string;
          slug: string;
          logo_url?: string | null;
          cnpj_cpf?: string | null;
          telefone?: string | null;
          cep?: string | null;
          endereco?: string | null;
          assinatura_status?: string | null;
          ativo?: boolean;
          plano?: PlanoComandax;
          limite_mesas?: number;
          ia_upsell_ativa?: boolean;
          multi_impressora_ativa?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          nome?: string;
          slug?: string;
          logo_url?: string | null;
          cnpj_cpf?: string | null;
          telefone?: string | null;
          cep?: string | null;
          endereco?: string | null;
          assinatura_status?: string | null;
          ativo?: boolean;
          plano?: PlanoComandax;
          limite_mesas?: number;
          ia_upsell_ativa?: boolean;
          multi_impressora_ativa?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      assinaturas: {
        Row: {
          id: string;
          restaurante_id: string;
          plano: PlanoComandax;
          valor_mensal: number;
          status: StatusAssinatura;
          inicio_em: string;
          fim_em: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          plano?: PlanoComandax;
          valor_mensal: number;
          status?: StatusAssinatura;
          inicio_em?: string;
          fim_em?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          plano?: PlanoComandax;
          valor_mensal?: number;
          status?: StatusAssinatura;
          inicio_em?: string;
          fim_em?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assinaturas_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
        ];
      };
      equipe_usuarios: {
        Row: {
          id: string;
          restaurante_id: string;
          user_id: string;
          nome: string | null;
          email: string | null;
          role: RoleEquipe;
          ativo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          user_id: string;
          nome?: string | null;
          email?: string | null;
          role?: RoleEquipe;
          ativo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          user_id?: string;
          nome?: string | null;
          email?: string | null;
          role?: RoleEquipe;
          ativo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "equipe_usuarios_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
        ];
      };
      mesas: {
        Row: {
          id: string;
          restaurante_id: string;
          numero_identificador: string;
          qr_code_token: string;
          status: StatusMesa;
          sessao_atual_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          numero_identificador: string;
          qr_code_token?: string;
          status?: StatusMesa;
          sessao_atual_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          numero_identificador?: string;
          qr_code_token?: string;
          status?: StatusMesa;
          sessao_atual_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "mesas_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_mesas_sessao_atual";
            columns: ["sessao_atual_id"];
            isOneToOne: false;
            referencedRelation: "sessoes_mesa";
            referencedColumns: ["id"];
          },
        ];
      };
      sessoes_mesa: {
        Row: {
          id: string;
          restaurante_id: string;
          mesa_id: string;
          aberta_por_usuario_id: string | null;
          aberta_em: string;
          encerrada_em: string | null;
          status: StatusSessaoMesa;
          modo_fechamento: ModoFechamentoConta | null;
          qtd_pessoas_divisao: number | null;
          meio_pagamento_caixa: MeioPagamentoCaixa | null;
          valor_total: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          mesa_id: string;
          aberta_por_usuario_id?: string | null;
          aberta_em?: string;
          encerrada_em?: string | null;
          status?: StatusSessaoMesa;
          modo_fechamento?: ModoFechamentoConta | null;
          qtd_pessoas_divisao?: number | null;
          meio_pagamento_caixa?: MeioPagamentoCaixa | null;
          valor_total?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          mesa_id?: string;
          aberta_por_usuario_id?: string | null;
          aberta_em?: string;
          encerrada_em?: string | null;
          status?: StatusSessaoMesa;
          modo_fechamento?: ModoFechamentoConta | null;
          qtd_pessoas_divisao?: number | null;
          meio_pagamento_caixa?: MeioPagamentoCaixa | null;
          valor_total?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sessoes_mesa_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sessoes_mesa_mesa_id_fkey";
            columns: ["mesa_id"];
            isOneToOne: false;
            referencedRelation: "mesas";
            referencedColumns: ["id"];
          },
        ];
      };
      categorias: {
        Row: {
          id: string;
          restaurante_id: string;
          nome: string;
          descricao: string | null;
          ordem: number;
          ativa: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          nome: string;
          descricao?: string | null;
          ordem?: number;
          ativa?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          nome?: string;
          descricao?: string | null;
          ordem?: number;
          ativa?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "categorias_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
        ];
      };
      produtos: {
        Row: {
          id: string;
          restaurante_id: string;
          categoria_id: string;
          nome: string;
          descricao: string | null;
          preco: number;
          imagem_url: string | null;
          disponivel: boolean;
          destino_impressao: SetorImpressao;
          tags_combinacao: string[];
          ordem: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          categoria_id: string;
          nome: string;
          descricao?: string | null;
          preco: number;
          imagem_url?: string | null;
          disponivel?: boolean;
          destino_impressao?: SetorImpressao;
          tags_combinacao?: string[];
          ordem?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          categoria_id?: string;
          nome?: string;
          descricao?: string | null;
          preco?: number;
          imagem_url?: string | null;
          disponivel?: boolean;
          destino_impressao?: SetorImpressao;
          tags_combinacao?: string[];
          ordem?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "produtos_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "produtos_categoria_id_fkey";
            columns: ["categoria_id"];
            isOneToOne: false;
            referencedRelation: "categorias";
            referencedColumns: ["id"];
          },
        ];
      };
      grupos_adicionais: {
        Row: {
          id: string;
          restaurante_id: string;
          produto_id: string;
          nome: string;
          min_escolhas: number;
          max_escolhas: number;
          ordem: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          produto_id: string;
          nome: string;
          min_escolhas?: number;
          max_escolhas?: number;
          ordem?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          produto_id?: string;
          nome?: string;
          min_escolhas?: number;
          max_escolhas?: number;
          ordem?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "grupos_adicionais_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "grupos_adicionais_produto_id_fkey";
            columns: ["produto_id"];
            isOneToOne: false;
            referencedRelation: "produtos";
            referencedColumns: ["id"];
          },
        ];
      };
      itens_adicionais: {
        Row: {
          id: string;
          restaurante_id: string;
          grupo_adicional_id: string;
          nome: string;
          preco_acrescimo: number;
          disponivel: boolean;
          ordem: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          grupo_adicional_id: string;
          nome: string;
          preco_acrescimo?: number;
          disponivel?: boolean;
          ordem?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          grupo_adicional_id?: string;
          nome?: string;
          preco_acrescimo?: number;
          disponivel?: boolean;
          ordem?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "itens_adicionais_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "itens_adicionais_grupo_adicional_id_fkey";
            columns: ["grupo_adicional_id"];
            isOneToOne: false;
            referencedRelation: "grupos_adicionais";
            referencedColumns: ["id"];
          },
        ];
      };
      pedidos: {
        Row: {
          id: string;
          restaurante_id: string;
          sessao_mesa_id: string;
          mesa_id: string;
          cliente_nome_opcional: string | null;
          origem_ia_upsell: boolean;
          status: StatusPedido;
          observacoes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          sessao_mesa_id: string;
          mesa_id: string;
          cliente_nome_opcional?: string | null;
          origem_ia_upsell?: boolean;
          status?: StatusPedido;
          observacoes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          sessao_mesa_id?: string;
          mesa_id?: string;
          cliente_nome_opcional?: string | null;
          origem_ia_upsell?: boolean;
          status?: StatusPedido;
          observacoes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pedidos_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pedidos_sessao_mesa_id_fkey";
            columns: ["sessao_mesa_id"];
            isOneToOne: false;
            referencedRelation: "sessoes_mesa";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pedidos_mesa_id_fkey";
            columns: ["mesa_id"];
            isOneToOne: false;
            referencedRelation: "mesas";
            referencedColumns: ["id"];
          },
        ];
      };
      pedido_itens: {
        Row: {
          id: string;
          restaurante_id: string;
          pedido_id: string;
          produto_id: string;
          quantidade: number;
          preco_unitario: number;
          adicionais_selecionados: Json;
          observacao_item: string | null;
          subtotal: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          pedido_id: string;
          produto_id: string;
          quantidade: number;
          preco_unitario: number;
          adicionais_selecionados?: Json;
          observacao_item?: string | null;
          subtotal: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          pedido_id?: string;
          produto_id?: string;
          quantidade?: number;
          preco_unitario?: number;
          adicionais_selecionados?: Json;
          observacao_item?: string | null;
          subtotal?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pedido_itens_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pedido_itens_pedido_id_fkey";
            columns: ["pedido_id"];
            isOneToOne: false;
            referencedRelation: "pedidos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pedido_itens_produto_id_fkey";
            columns: ["produto_id"];
            isOneToOne: false;
            referencedRelation: "produtos";
            referencedColumns: ["id"];
          },
        ];
      };
      fila_impressao: {
        Row: {
          id: string;
          restaurante_id: string;
          pedido_id: string;
          setor_destino: SetorImpressao;
          payload_escpos: Json;
          status: StatusImpressao;
          tentativas: number;
          erro_mensagem: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          pedido_id: string;
          setor_destino?: SetorImpressao;
          payload_escpos: Json;
          status?: StatusImpressao;
          tentativas?: number;
          erro_mensagem?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          pedido_id?: string;
          setor_destino?: SetorImpressao;
          payload_escpos?: Json;
          status?: StatusImpressao;
          tentativas?: number;
          erro_mensagem?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fila_impressao_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fila_impressao_pedido_id_fkey";
            columns: ["pedido_id"];
            isOneToOne: false;
            referencedRelation: "pedidos";
            referencedColumns: ["id"];
          },
        ];
      };
      chamados_garcom: {
        Row: {
          id: string;
          restaurante_id: string;
          mesa_id: string;
          sessao_mesa_id: string | null;
          tipo: TipoChamadoGarcom;
          status: StatusChamadoGarcom;
          atendido_por_usuario_id: string | null;
          created_at: string;
          atendido_em: string | null;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          mesa_id: string;
          sessao_mesa_id?: string | null;
          tipo: TipoChamadoGarcom;
          status?: StatusChamadoGarcom;
          atendido_por_usuario_id?: string | null;
          created_at?: string;
          atendido_em?: string | null;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          mesa_id?: string;
          sessao_mesa_id?: string | null;
          tipo?: TipoChamadoGarcom;
          status?: StatusChamadoGarcom;
          atendido_por_usuario_id?: string | null;
          created_at?: string;
          atendido_em?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "chamados_garcom_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chamados_garcom_mesa_id_fkey";
            columns: ["mesa_id"];
            isOneToOne: false;
            referencedRelation: "mesas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chamados_garcom_sessao_mesa_id_fkey";
            columns: ["sessao_mesa_id"];
            isOneToOne: false;
            referencedRelation: "sessoes_mesa";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_user_restaurante_id: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      has_staff_role: {
        Args: {
          allowed_roles: RoleEquipe[];
        };
        Returns: boolean;
      };
      is_sessao_mesa_ativa: {
        Args: {
          p_sessao_id: string;
          p_restaurante_id: string;
          p_mesa_id?: string | null;
        };
        Returns: boolean;
      };
    };
    Enums: {
      plano_comandax: PlanoComandax;
      plano_saas: PlanoSaas;
      status_assinatura: StatusAssinatura;
      role_equipe: RoleEquipe;
      status_mesa: StatusMesa;
      status_sessao_mesa: StatusSessaoMesa;
      status_sessao: StatusSessao;
      modo_fechamento_conta: ModoFechamentoConta;
      modo_fechamento: ModoFechamento;
      meio_pagamento_caixa: MeioPagamentoCaixa;
      meio_pagamento: MeioPagamento;
      setor_impressao: SetorImpressao;
      status_pedido: StatusPedido;
      status_impressao: StatusImpressao;
      tipo_chamado_garcom: TipoChamadoGarcom;
      tipo_chamado: TipoChamado;
      status_chamado_garcom: StatusChamadoGarcom;
      status_chamado: StatusChamado;
    };
    CompositeTypes: Record<string, never>;
  };
}

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];

export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
