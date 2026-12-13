# ComandaX
ComandaX — SaaS B2B Multi-Tenant de autoatendimento via QR Code, IA de upsell e gestão gastronômica para restaurantes, bares e lancherias. Next.js, TypeScript, Supabase (RLS &amp; Realtime), Gemini/Groq AI e impressão térmica ESC/POS. © Marks AI

<div align="center">
  <img src="./public/logo-comandax.png" alt="ComandaX Logo" width="120" style="border-radius: 16px;" />
  <h1>ComandaX</h1>
  <p><strong>Autoatendimento Inteligente via QR Code, IA & Gestão Gastronômica Multi-Tenant</strong></p>
  <p><em>Smart QR Code Self-Service, AI Upsell & Multi-Tenant Restaurant Management SaaS</em></p>

  <p>
    <a href="#-português-br">🇧🇷 Português (BR)</a> •
    <a href="#-english">🇺🇸 English</a> •
    <a href="#-español">🇪🇸 Español</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-App_Router-black?style=for-the-badge&logo=next.js" alt="Next.js" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Supabase-PostgreSQL_%2B_RLS-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/AI-Gemini_%26_Groq-06B6D4?style=for-the-badge" alt="Gemini & Groq AI" />
    <img src="https://img.shields.io/badge/Vercel-Production-black?style=for-the-badge&logo=vercel" alt="Vercel" />
  </p>
</div>

---

## 🇧🇷 Português (BR)

### 📋 Sobre o Projeto

O **ComandaX** é uma plataforma **SaaS B2B Multi-Tenant** desenvolvida pela **Marks AI** para digitalizar de ponta a ponta a operação presencial de **restaurantes, bares, hamburguerias, petiscarias e lancherias**, sem exigir que o consumidor baixe qualquer aplicativo.

Ao ler o QR Code fixo na mesa após a liberação pelo garçom (trava anti-trote), o cliente acessa um cardápio digital mobile-first com sugestões inteligentes de IA, envia pedidos diretamente para a impressora térmica da cozinha/bar, acompanha a comanda sincronizada em tempo real e solicita o pré-fechamento com divisão inteligente de conta para acerto no caixa.

### 🎯 Principais Funcionalidades

- **Arquitetura SaaS Multi-Tenant Isolada:** Suporte a milhares de estabelecimentos no mesmo banco PostgreSQL/Supabase com isolamento lógico estrito via **Row Level Security (`RLS`)** vinculado ao `restaurante_id`.
- **Trava Anti-Trote & Abertura de Mesa:** O QR Code bloqueia pedidos até que o garçom libere a sessão da mesa (`sessao_mesa_id`), desbloqueando o cardápio automaticamente via **Supabase Realtime** em menos de 2 segundos.
- **Cardápio Digital Mobile-First (Regra dos 3 Cliques):** Categorias, fotos, grupos de adicionais obrigatórios/opcionais, observações para cozinha e pausa instantânea de itens esgotados.
- **Motor de IA Contextual (Upsell & Combos):** Recomendações em tempo real no carrinho (`< 1,5s` via Gemini / Groq) para elevar o ticket médio por comanda.
- **Impressão Térmica Automática (`ESC/POS`):** Agente bridge local para disparo imediato de comandas na cozinha e no bar (58mm/80mm via USB ou Rede) sem intervenção manual.
- **Comanda Sincronizada & Divisão Inteligente:** Visualização compartilhada entre todos na mesa, botão de chamar garçom e pré-fechamento com **pagamento integral**, **divisão igualitária** ou **divisão por itens consumidos**.
- **Painel Administrativo, Gerador de QR Code & Dashboard BI:** Gestão completa de cardápio, permissões (`RBAC`), geração de placas QR Code para impressão em lote e dashboard moderna com KPIs e diagnósticos de IA.

### 🛠️ Stack Tecnológica

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide Icons
- **Backend & Banco de Dados:** Supabase (`PostgreSQL`, `Realtime`, `Auth`, `Row Level Security`, `Storage`)
- **Inteligência Artificial:** Google Gemini & Groq Cloud (baixa latência com fallback estruturado)
- **Hardware / Impressão:** Agente Bridge Local Node.js (`ESC/POS` 58mm/80mm)
- **Hospedagem & CI/CD:** Vercel

### 💼 Planos SaaS B2B (Estrutura Comercial)

| Plano | Limite de Mesas | Recursos Principais |
| :--- | :--- | :--- |
| **ComandaX Start** | Até 15 mesas | Cardápio QR Code, Trava Anti-Trote, Comanda Realtime, Caixa & Impressão Térmica |
| **ComandaX Pro** | Até 40 mesas | Tudo do Start + **IA de Upsell Contextual** + Multi-Impressora (Cozinha/Bar) |
| **ComandaX Enterprise / AI** | Mesas ilimitadas | Tudo do Pro + **Dashboard Avançada com Insights de IA** + Controle RBAC completo |

### 🚀 Como Executar Localmente

```bash
# 1. Clone o repositório
git clone [https://github.com/marks-ai/comandax.git](https://github.com/marks-ai/comandax.git)
cd comandax

# 2. Instale as dependências
npm install

# 3. Configure as variáveis de ambiente (.env.local)
cp .env.example .env.local

# 4. Inicie o servidor de desenvolvimento
npm run dev
