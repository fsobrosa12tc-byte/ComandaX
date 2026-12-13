import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "src");
const MIGRATION_PATH = path.join(
  ROOT,
  "supabase",
  "migrations",
  "001_schema_comandax.sql"
);

const FORBIDDEN_CLIENT_SECRETS = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "GEMINI_API_KEY",
  "GROQ_API_KEY",
  "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_GEMINI_API_KEY",
  "NEXT_PUBLIC_GROQ_API_KEY",
];

const EXPECTED_RLS_TABLES = [
  "restaurantes",
  "assinaturas",
  "equipe_usuarios",
  "mesas",
  "sessoes_mesa",
  "categorias",
  "produtos",
  "grupos_adicionais",
  "itens_adicionais",
  "pedidos",
  "pedido_itens",
  "fila_impressao",
  "chamados_garcom",
];

const ZERO_ANON_TABLES = ["assinaturas", "equipe_usuarios", "fila_impressao"];

function walkSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...walkSourceFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry)) {
      files.push(fullPath);
    }
  }
  return files;
}

function auditClientBundleSecrets(): void {
  const files = walkSourceFiles(SRC_DIR);
  const violations: string[] = [];

  for (const file of files) {
    const content = readFileSync(file, "utf8");
    const rel = path.relative(ROOT, file);
    const isClientFile =
      content.startsWith('"use client"') || content.startsWith("'use client'");

    if (/NEXT_PUBLIC_(SUPABASE_SERVICE_ROLE_KEY|GEMINI_API_KEY|GROQ_API_KEY)/.test(content)) {
      violations.push(`[NEXT_PUBLIC_ SECRET] ${rel}`);
    }

    if (isClientFile) {
      for (const secret of FORBIDDEN_CLIENT_SECRETS) {
        if (content.includes(secret)) {
          violations.push(`[CLIENT COMPONENT SECRET: ${secret}] ${rel}`);
        }
      }
    }
  }

  assert.equal(
    violations.length,
    0,
    `Segredos expostos no client bundle:\n${violations.join("\n")}`
  );
  console.log(
    `[PASS] Auditoria de segredos client-side: ${files.length} arquivos verificados, 0 vazamentos.`
  );
}

function auditSqlRlsPolicies(): void {
  const sql = readFileSync(MIGRATION_PATH, "utf8");

  for (const table of EXPECTED_RLS_TABLES) {
    const rlsRegex = new RegExp(
      `ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`,
      "i"
    );
    assert.ok(
      rlsRegex.test(sql),
      `Tabela public.${table} sem ENABLE ROW LEVEL SECURITY na migration.`
    );
  }

  for (const table of ZERO_ANON_TABLES) {
    const anonPolicyRegex = new RegExp(
      `ON public\\.${table}\\s+FOR\\s+[A-Z]+\\s+TO\\s+anon`,
      "i"
    );
    assert.equal(
      anonPolicyRegex.test(sql),
      false,
      `Tabela sensível public.${table} NÃO pode possuir política TO anon.`
    );
  }

  assert.ok(
    sql.includes("CREATE OR REPLACE FUNCTION public.get_user_restaurante_id()"),
    "Função auxiliar get_user_restaurante_id() não encontrada."
  );

  console.log(
    `[PASS] Auditoria SQL RLS: ${EXPECTED_RLS_TABLES.length}/13 tabelas com RLS ativo e 0 políticas anon em tabelas sensíveis.`
  );
}

async function runLiveTenantIsolationTest(): Promise<void> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.log(
      "[SKIP] Teste Live RLS (Restaurante A vs B): defina NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY para executar contra uma instância Supabase."
    );
    return;
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const suffix = Date.now().toString();
  const emailA = `qa-tenant-a-${suffix}@comandax.test`;
  const emailB = `qa-tenant-b-${suffix}@comandax.test`;
  const password = `QaPass!${suffix}`;

  let userAId = "";
  let userBId = "";
  let restAId = "";
  let restBId = "";

  try {
    const { data: userA, error: errUA } = await admin.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
    });
    assert.ifError(errUA);
    userAId = userA.user.id;

    const { data: userB, error: errUB } = await admin.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
    });
    assert.ifError(errUB);
    userBId = userB.user.id;

    const { data: restA, error: errRA } = await admin
      .from("restaurantes")
      .insert({ nome: "Restaurante A QA", slug: `qa-rest-a-${suffix}` })
      .select("id")
      .single();
    assert.ifError(errRA);
    restAId = restA.id;

    const { data: restB, error: errRB } = await admin
      .from("restaurantes")
      .insert({ nome: "Restaurante B QA", slug: `qa-rest-b-${suffix}` })
      .select("id")
      .single();
    assert.ifError(errRB);
    restBId = restB.id;

    await admin.from("equipe_usuarios").insert([
      { restaurante_id: restAId, user_id: userAId, role: "owner", ativo: true },
      { restaurante_id: restBId, user_id: userBId, role: "owner", ativo: true },
    ]);

    const { data: mesaB } = await admin
      .from("mesas")
      .insert({ restaurante_id: restBId, numero_identificador: "B01" })
      .select("id")
      .single();
    assert.ok(mesaB);

    const { data: catB } = await admin
      .from("categorias")
      .insert({ restaurante_id: restBId, nome: "Categoria B" })
      .select("id")
      .single();
    assert.ok(catB);

    const { data: prodB } = await admin
      .from("produtos")
      .insert({
        restaurante_id: restBId,
        categoria_id: catB.id,
        nome: "Produto Secreto B",
        preco: 50,
      })
      .select("id")
      .single();
    assert.ok(prodB);

    // Autentica como Staff do Restaurante A
    const clientA = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: signInErr } = await clientA.auth.signInWithPassword({
      email: emailA,
      password,
    });
    assert.ifError(signInErr);

    // Tenta ler e alterar dados do Restaurante B usando sessão do Restaurante A
    const { data: readMesasB } = await clientA
      .from("mesas")
      .select("id")
      .eq("restaurante_id", restBId);
    assert.equal(
      readMesasB?.length ?? 0,
      0,
      "VAZAMENTO RLS: Tenant A leu mesas do Tenant B!"
    );

    const { data: readProdutosB } = await clientA
      .from("produtos")
      .select("id")
      .eq("restaurante_id", restBId);
    assert.equal(
      readProdutosB?.length ?? 0,
      0,
      "VAZAMENTO RLS: Tenant A leu produtos do Tenant B!"
    );

    const { data: updateMesaB } = await clientA
      .from("mesas")
      .update({ status: "ocupada" })
      .eq("id", mesaB.id)
      .select("id");
    assert.equal(
      updateMesaB?.length ?? 0,
      0,
      "VAZAMENTO RLS: Tenant A alterou mesa do Tenant B!"
    );

    const { error: insertCrossErr } = await clientA.from("mesas").insert({
      restaurante_id: restBId,
      numero_identificador: "HACK-99",
    });
    assert.ok(
      insertCrossErr,
      "VAZAMENTO RLS: Tenant A conseguiu inserir mesa no Tenant B!"
    );

    console.log(
      "[PASS] Teste Live RLS Multi-Tenant (Restaurante A vs B): 100% bloqueio confirmado."
    );
  } finally {
    if (restAId) await admin.from("restaurantes").delete().eq("id", restAId);
    if (restBId) await admin.from("restaurantes").delete().eq("id", restBId);
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
  }
}

async function main() {
  console.log("=== ComandaX — Auditoria de Segurança & Isolamento RLS ===");
  auditClientBundleSecrets();
  auditSqlRlsPolicies();
  await runLiveTenantIsolationTest();
  console.log("=== Auditoria concluída com sucesso ===");
}

void main();
