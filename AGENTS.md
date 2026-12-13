# AGENTS.md — Constituição Técnica do Projeto ComandaX

> Documento normativo permanente do workspace. Todo agente, subagente ou desenvolvedor operando neste repositório DEVE obedecer rigorosamente a estas diretrizes antes de propor, gerar ou alterar qualquer linha de código.

---

## 1. Produto & Propriedade Intelectual

- **Produto:** **ComandaX** — SaaS B2B Multi-Tenant de Autoatendimento e Gestão Gastronômica.
- **Propriedade Intelectual:** Propriedade intelectual exclusiva da **Marks AI Tecnologia e Engenharia de Software Ltda** (Passo Fundo, RS).

---

## 2. Stack Oficial

- **Frontend & Full-Stack Framework:** Next.js (App Router), React, TypeScript (`strict: true`).
- **Estilização & Ícones:** Tailwind CSS, Lucide Icons (`lucide-react`).
- **Backend, Banco & Realtime:** Supabase (`PostgreSQL + Realtime + Auth + RLS`) com `@supabase/supabase-js` e `@supabase/ssr`.
- **Hospedagem:** Vercel.
- **Inteligência Artificial:** APIs LLM de baixa latência (**Google Gemini** e **Groq**).
- **Impressão Térmica Local:** Agente Bridge local em Node.js (`printer-bridge/`) para impressão térmica **ESC/POS** (bobinas `80mm` e `58mm`).

---

## 3. Regra de Ouro Multi-Tenant (INVIOLÁVEL)

- **Toda tabela transacional ou cadastral DEVE possuir `restaurante_id` (UUID)** protegido por políticas estritas de **Row Level Security (RLS)** no PostgreSQL/Supabase.
- **Zero vazamento de dados entre tenants:** nenhuma query, Server Action, Route Handler ou assinatura Realtime pode operar sem escopo explícito de `restaurante_id` validado no servidor e reforçado via RLS.
- Chaves `service_role` nunca podem ser expostas ao cliente ou utilizadas para contornar RLS em fluxos autenticados de tenant.

---

## 4. Escopo Negativo (PROIBIDO NO MVP)

As funcionalidades abaixo são **estritamente proibidas** no escopo do MVP — não criar tabelas, rotas, telas, integrações ou abstrações para elas:

1. **NÃO** implementar gateway de pagamento online no app do cliente (o pagamento é 100% presencial no caixa).
2. **NÃO** implementar emissão fiscal (`NFC-e`, `SAT`, `NF-e`, `TEF`).
3. **NÃO** criar apps nativos (o produto é 100% PWA / Web responsivo).
4. **NÃO** criar módulo de delivery externo.

---

## 5. Design System & UX

### 5.1 Web App Cliente (`src/app/(mesa)`)
- **Mobile-First:** projetado prioritariamente para telas de `320px` a `428px`.
- **Regra dos 3 Cliques:** o cliente deve conseguir abrir o cardápio, escolher e confirmar o pedido em no máximo 3 interações principais.
- **Performance:** carregamento inicial `< 1.2s` em rede 4G (bundle mínimo, Server Components por padrão, imagens otimizadas e zero scripts pesados desnecessários).

### 5.2 Painel Admin / Caixa / Dashboard (`src/app/(painel)`)
- **Estética:** interface moderna de alto contraste inspirada em **OriginKit / MagicUI / Linear**.
- **Paleta Oficial:**
  - Superfícies Dark Slate: `#090E1A` (background principal) e `#111827` (cards/superfícies elevadas).
  - Acento Primário (Esmeralda): `#10B981` (ações principais, status positivo/aberto).
  - Acento Secundário (Ciano): `#06B6D4` (métricas, destaque informacional, realtime).
  - Acento de Alerta (Âmbar): `#F59E0B` (atenção, pedidos em preparo, alertas operacionais).

---

## 6. Privacidade (LGPD)

- **Coleta mínima na mesa:** coletar **apenas o primeiro nome opcional** do cliente na comanda.
- Não exigir cadastro, e-mail, CPF, telefone ou senha do cliente final para fazer pedidos na mesa.

---

## 7. Arquitetura de Diretórios Oficial

```text
.
├── AGENTS.md                   # Constituição técnica permanente
├── src/
│   ├── app/
│   │   ├── (public)/           # Landing page, login e rotas públicas institucionais
│   │   ├── (mesa)/             # Web App Cliente (autoatendimento via QR Code na mesa)
│   │   ├── (painel)/           # Painel Admin, Caixa, Cozinha (KDS) e Dashboard
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── lib/
│   │   └── supabase/           # Clientes Supabase (browser, server, middleware/proxy, types)
│   └── services/
│       └── ai/                 # Camada de serviços LLM de baixa latência (Gemini & Groq)
└── printer-bridge/             # Agente Bridge local Node.js para impressão térmica ESC/POS (80mm/58mm)
```

---

## 8. Padrões de Engenharia

- **TypeScript Strict Mode:** obrigatório (`strict: true`, zero `any` implícito ou explícito sem justificativa).
- **Clean Code:** funções pequenas, responsabilidade única, guard clauses, sem over-engineering.
- **Validação Obrigatória:** toda entrega estrutural deve passar por `npm run build` sem erros de compilação ou tipagem.

---

## 9. Governança de Repositório Git (OBRIGATÓRIO)

- **Repositório Oficial:** `https://github.com/fsobrosa12tc-byte/ComandaX`
- **Confirmação Prévia Obrigatória:** SEMPRE solicitar confirmação explícita do usuário antes de executar qualquer `git commit` ou `git push`.
- **Relatório Pós-Salvamento:** após cada commit e push concluídos, SEMPRE entregar um relatório claro de salvamento (branch, hash do commit, resumo dos arquivos salvos e link do repositório).

---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
