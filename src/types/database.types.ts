export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type PlanoSaas = "start" | "pro" | "enterprise";
export type PlanoComandax = PlanoSaas;
export type StatusAssinatura = "trial" | "ativa" | "inadimplente" | "cancelada";
export type RoleEquipe = "owner" | "gerente" | "garcom" | "caixa";
export type StatusMesa =
  | "livre"
  | "aguardando_abertura"
  | "ocupada"
  | "fechamento_solicitado";
export type StatusSessao = "ativa" | "encerrada";
export type StatusSessaoMesa = StatusSessao;
export type ModoFechamento = "integral" | "igualitario" | "por_itens";
export type ModoFechamentoConta = ModoFechamento;
export type MeioPagamento = "credito" | "debito" | "pix" | "dinheiro";
export type MeioPagamentoCaixa = MeioPagamento;
export type SetorImpressao = "cozinha" | "bar" | "copa";
export type ModoOperacaoCozinha = "kanban" | "impressao" | "hibrido";
export type FormatoImpressaoCozinha = "80mm" | "58mm" | "a4";
export type StatusPedido =
  | "recebido"
  | "em_preparo"
  | "pronto"
  | "entregue"
  | "cancelado";
export type StatusImpressao = "pendente" | "impresso" | "erro";
export type TipoChamado =
  | "abertura_mesa"
  | "atendimento"
  | "fechamento_conta"
  | "troca_mesa";
export type TipoChamadoGarcom = TipoChamado;
export type StatusChamado = "pendente" | "atendido";
export type StatusChamadoGarcom = StatusChamado;

export interface Database {
  public: {
    Tables: {
      restaurantes: {
        Row: {
          id: string;
          nome: string;
          slug: string;
          cnpj_cpf: string | null;
          telefone: string | null;
          logo_url: string | null;
          cor_primaria: string | null;
          ativo: boolean;
          plano: PlanoSaas;
          limite_mesas: number;
          ia_upsell_ativa: boolean;
          multi_impressora_ativa: boolean;
          assinatura_status: string;
          assinatura_renovacao_em: string | null;
          terminal_impressao_token: string | null;
          endereco: string | null;
          cep: string | null;
          sequencia_pedido_atual: number;
          modo_operacao_cozinha: ModoOperacaoCozinha;
          formato_impressao_cozinha: FormatoImpressaoCozinha;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          nome: string;
          slug: string;
          cnpj_cpf?: string | null;
          telefone?: string | null;
          logo_url?: string | null;
          cor_primaria?: string | null;
          ativo?: boolean;
          plano?: PlanoSaas;
          limite_mesas?: number;
          ia_upsell_ativa?: boolean;
          multi_impressora_ativa?: boolean;
          assinatura_status?: string;
          assinatura_renovacao_em?: string | null;
          terminal_impressao_token?: string | null;
          endereco?: string | null;
          cep?: string | null;
          sequencia_pedido_atual?: number;
          modo_operacao_cozinha?: ModoOperacaoCozinha;
          formato_impressao_cozinha?: FormatoImpressaoCozinha;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          nome?: string;
          slug?: string;
          cnpj_cpf?: string | null;
          telefone?: string | null;
          logo_url?: string | null;
          cor_primaria?: string | null;
          ativo?: boolean;
          plano?: PlanoSaas;
          limite_mesas?: number;
          ia_upsell_ativa?: boolean;
          multi_impressora_ativa?: boolean;
          assinatura_status?: string;
          assinatura_renovacao_em?: string | null;
          terminal_impressao_token?: string | null;
          endereco?: string | null;
          cep?: string | null;
          sequencia_pedido_atual?: number;
          modo_operacao_cozinha?: ModoOperacaoCozinha;
          formato_impressao_cozinha?: FormatoImpressaoCozinha;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      equipe_usuarios: {
        Row: {
          id: string;
          restaurante_id: string;
          user_id: string;
          nome: string;
          email: string;
          role: RoleEquipe;
          ativo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          user_id: string;
          nome: string;
          email: string;
          role?: RoleEquipe;
          ativo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          user_id?: string;
          nome?: string;
          email?: string;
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
          ativa: boolean;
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
          ativa?: boolean;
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
          ativa?: boolean;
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
        ];
      };
      sessoes_mesa: {
        Row: {
          id: string;
          restaurante_id: string;
          mesa_id: string;
          aberta_por_usuario_id: string | null;
          encerrada_por_usuario_id: string | null;
          status: StatusSessao;
          modo_fechamento: ModoFechamento | null;
          qtd_pessoas_divisao: number | null;
          itens_selecionados_fechamento: Json | null;
          solicitacao_fechamento: Json | null;
          subtotal: number;
          desconto_gerencial: number;
          acrescimo_gerencial: number;
          valor_total: number;
          meio_pagamento_caixa: MeioPagamento | null;
          observacao_caixa: string | null;
          aberta_em: string;
          encerrada_em: string | null;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          mesa_id: string;
          aberta_por_usuario_id?: string | null;
          encerrada_por_usuario_id?: string | null;
          status?: StatusSessao;
          modo_fechamento?: ModoFechamento | null;
          qtd_pessoas_divisao?: number | null;
          itens_selecionados_fechamento?: Json | null;
          solicitacao_fechamento?: Json | null;
          subtotal?: number;
          desconto_gerencial?: number;
          acrescimo_gerencial?: number;
          valor_total?: number;
          meio_pagamento_caixa?: MeioPagamento | null;
          observacao_caixa?: string | null;
          aberta_em?: string;
          encerrada_em?: string | null;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          mesa_id?: string;
          aberta_por_usuario_id?: string | null;
          encerrada_por_usuario_id?: string | null;
          status?: StatusSessao;
          modo_fechamento?: ModoFechamento | null;
          qtd_pessoas_divisao?: number | null;
          itens_selecionados_fechamento?: Json | null;
          solicitacao_fechamento?: Json | null;
          subtotal?: number;
          desconto_gerencial?: number;
          acrescimo_gerencial?: number;
          valor_total?: number;
          meio_pagamento_caixa?: MeioPagamento | null;
          observacao_caixa?: string | null;
          aberta_em?: string;
          encerrada_em?: string | null;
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
          foto_url: string | null;
          disponivel: boolean;
          setor_impressao: SetorImpressao;
          sugerivel_ia: boolean;
          tags_ia: string[] | null;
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
          foto_url?: string | null;
          disponivel?: boolean;
          setor_impressao?: SetorImpressao;
          sugerivel_ia?: boolean;
          tags_ia?: string[] | null;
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
          foto_url?: string | null;
          disponivel?: boolean;
          setor_impressao?: SetorImpressao;
          sugerivel_ia?: boolean;
          tags_ia?: string[] | null;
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
          nome: string;
          obrigatorio: boolean;
          min_escolhas: number;
          max_escolhas: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          nome: string;
          obrigatorio?: boolean;
          min_escolhas?: number;
          max_escolhas?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          nome?: string;
          obrigatorio?: boolean;
          min_escolhas?: number;
          max_escolhas?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "grupos_adicionais_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
        ];
      };
      produto_grupos_adicionais: {
        Row: {
          produto_id: string;
          grupo_id: string;
          restaurante_id: string;
          ordem: number;
        };
        Insert: {
          produto_id: string;
          grupo_id: string;
          restaurante_id: string;
          ordem?: number;
        };
        Update: {
          produto_id?: string;
          grupo_id?: string;
          restaurante_id?: string;
          ordem?: number;
        };
        Relationships: [
          {
            foreignKeyName: "produto_grupos_adicionais_produto_id_fkey";
            columns: ["produto_id"];
            isOneToOne: false;
            referencedRelation: "produtos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "produto_grupos_adicionais_grupo_id_fkey";
            columns: ["grupo_id"];
            isOneToOne: false;
            referencedRelation: "grupos_adicionais";
            referencedColumns: ["id"];
          },
        ];
      };
      itens_adicionais: {
        Row: {
          id: string;
          restaurante_id: string;
          grupo_id: string;
          nome: string;
          preco_adicional: number;
          disponivel: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          grupo_id: string;
          nome: string;
          preco_adicional?: number;
          disponivel?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          grupo_id?: string;
          nome?: string;
          preco_adicional?: number;
          disponivel?: boolean;
          created_at?: string;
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
            foreignKeyName: "itens_adicionais_grupo_id_fkey";
            columns: ["grupo_id"];
            isOneToOne: false;
            referencedRelation: "grupos_adicionais";
            referencedColumns: ["id"];
          },
        ];
      };
      pedidos: {
        Row: {
          id: string;
          numero_sequencial: number;
          numero_pedido_dia: number | null;
          restaurante_id: string;
          sessao_mesa_id: string;
          mesa_id: string;
          lancado_por_garcom_id: string | null;
          cliente_nome_opcional: string | null;
          status: StatusPedido;
          valor_total: number;
          observacao_geral: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          numero_sequencial?: number;
          numero_pedido_dia?: number | null;
          restaurante_id: string;
          sessao_mesa_id: string;
          mesa_id: string;
          lancado_por_garcom_id?: string | null;
          cliente_nome_opcional?: string | null;
          status?: StatusPedido;
          valor_total?: number;
          observacao_geral?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          numero_sequencial?: number;
          numero_pedido_dia?: number | null;
          restaurante_id?: string;
          sessao_mesa_id?: string;
          mesa_id?: string;
          lancado_por_garcom_id?: string | null;
          cliente_nome_opcional?: string | null;
          status?: StatusPedido;
          valor_total?: number;
          observacao_geral?: string | null;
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
          nome_produto_snapshot: string;
          quantidade: number;
          preco_unitario: number;
          preco_adicionais: number;
          subtotal: number;
          observacao: string | null;
          origem_ia_upsell: boolean;
          adicionais_selecionados: Json;
          pago: boolean;
          valor_pago: number;
          pago_em: string | null;
          pagador_nome: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          pedido_id: string;
          produto_id: string;
          nome_produto_snapshot: string;
          quantidade: number;
          preco_unitario: number;
          preco_adicionais?: number;
          subtotal: number;
          observacao?: string | null;
          origem_ia_upsell?: boolean;
          adicionais_selecionados?: Json;
          pago?: boolean;
          valor_pago?: number;
          pago_em?: string | null;
          pagador_nome?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          pedido_id?: string;
          produto_id?: string;
          nome_produto_snapshot?: string;
          quantidade?: number;
          preco_unitario?: number;
          preco_adicionais?: number;
          subtotal?: number;
          observacao?: string | null;
          origem_ia_upsell?: boolean;
          adicionais_selecionados?: Json;
          pago?: boolean;
          valor_pago?: number;
          pago_em?: string | null;
          pagador_nome?: string | null;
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
      pagamentos_sessao: {
        Row: {
          id: string;
          restaurante_id: string;
          sessao_mesa_id: string;
          mesa_id: string;
          tipo: "parcial_itens" | "parcial_valor" | "integral";
          meio_pagamento: MeioPagamento;
          valor_recebido: number;
          itens_pagos_ids: string[];
          pagador_nome: string | null;
          recebido_por_usuario_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          sessao_mesa_id: string;
          mesa_id: string;
          tipo: "parcial_itens" | "parcial_valor" | "integral";
          meio_pagamento: MeioPagamento;
          valor_recebido: number;
          itens_pagos_ids?: string[];
          pagador_nome?: string | null;
          recebido_por_usuario_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          sessao_mesa_id?: string;
          mesa_id?: string;
          tipo?: "parcial_itens" | "parcial_valor" | "integral";
          meio_pagamento?: MeioPagamento;
          valor_recebido?: number;
          itens_pagos_ids?: string[];
          pagador_nome?: string | null;
          recebido_por_usuario_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pagamentos_sessao_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pagamentos_sessao_sessao_mesa_id_fkey";
            columns: ["sessao_mesa_id"];
            isOneToOne: false;
            referencedRelation: "sessoes_mesa";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pagamentos_sessao_mesa_id_fkey";
            columns: ["mesa_id"];
            isOneToOne: false;
            referencedRelation: "mesas";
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
          erro_detalhe: string | null;
          impresso_em: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          pedido_id: string;
          setor_destino?: SetorImpressao;
          payload_escpos: Json;
          status?: StatusImpressao;
          tentativas?: number;
          erro_detalhe?: string | null;
          impresso_em?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          pedido_id?: string;
          setor_destino?: SetorImpressao;
          payload_escpos?: Json;
          status?: StatusImpressao;
          tentativas?: number;
          erro_detalhe?: string | null;
          impresso_em?: string | null;
          created_at?: string;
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
          mesa_destino_id: string | null;
          sessao_mesa_id: string | null;
          tipo: TipoChamado;
          status: StatusChamado;
          atendido_por_usuario_id: string | null;
          created_at: string;
          atendido_em: string | null;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          mesa_id: string;
          mesa_destino_id?: string | null;
          sessao_mesa_id?: string | null;
          tipo: TipoChamado;
          status?: StatusChamado;
          atendido_por_usuario_id?: string | null;
          created_at?: string;
          atendido_em?: string | null;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          mesa_id?: string;
          mesa_destino_id?: string | null;
          sessao_mesa_id?: string | null;
          tipo?: TipoChamado;
          status?: StatusChamado;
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
      auditoria_cancelamentos: {
        Row: {
          id: string;
          restaurante_id: string;
          pedido_id: string | null;
          sessao_mesa_id: string | null;
          usuario_id: string | null;
          motivo: string;
          valor_cancelado: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          restaurante_id: string;
          pedido_id?: string | null;
          sessao_mesa_id?: string | null;
          usuario_id?: string | null;
          motivo: string;
          valor_cancelado?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          restaurante_id?: string;
          pedido_id?: string | null;
          sessao_mesa_id?: string | null;
          usuario_id?: string | null;
          motivo?: string;
          valor_cancelado?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "auditoria_cancelamentos_restaurante_id_fkey";
            columns: ["restaurante_id"];
            isOneToOne: false;
            referencedRelation: "restaurantes";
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
      proximo_numero_pedido: {
        Args: {
          p_restaurante_id: string;
        };
        Returns: number;
      };
    };
    Enums: {
      plano_saas: PlanoSaas;
      plano_comandax: PlanoComandax;
      role_equipe: RoleEquipe;
      status_mesa: StatusMesa;
      status_sessao: StatusSessao;
      status_sessao_mesa: StatusSessaoMesa;
      modo_fechamento: ModoFechamento;
      modo_fechamento_conta: ModoFechamentoConta;
      meio_pagamento: MeioPagamento;
      meio_pagamento_caixa: MeioPagamentoCaixa;
      setor_impressao: SetorImpressao;
      status_pedido: StatusPedido;
      status_impressao: StatusImpressao;
      tipo_chamado: TipoChamado;
      tipo_chamado_garcom: TipoChamadoGarcom;
      status_chamado: StatusChamado;
      status_chamado_garcom: StatusChamadoGarcom;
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
