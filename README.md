# LavaFácil SaaS 🚗💧

Plataforma SaaS multi-empresa (multi-tenant) em nuvem desenvolvida para gestão completa de lava-jatos e estética automotiva, combinando uma **Landing Page de alta conversão** com um **sistema operacional e financeiro em tempo real** para computador, tablet e celular.

---

## ✨ Visão Geral e Diferenciais

- **Arquitetura Multi-Tenant (`empresaId`):** Isolamento total de dados entre lava-jatos assinantes — cada loja opera no seu próprio ambiente sem visualização ou interferência de outras empresas.
- **Identidade Visual *Dark Automotive Luxury*:** Interface escura de alto contraste construída com tokens semânticos em `OKLCH`, superfícies em *glassmorphism*, tipografia **Sora** (títulos, placas e KPIs) e **Plus Jakarta Sans** (UI, tabelas e formulários).
- **Sincronização em Tempo Real:** Atualizações instantâneas via Cloud Firestore entre o celular da equipe no pátio, o computador da Frente de Caixa e o painel do Administrador.
- **Responsividade Nativa:** Adaptação automática entre desktop, tablet e smartphone sem necessidade de alternância manual de tela.

---

## 👥 Hierarquia de Perfis e Permissões (RBAC)

O sistema opera com **4 níveis de acesso** protegidos via Firebase Authentication e regras estritas no Firestore:

1. **Super Admin (`super_admin`) — Dono da Plataforma:**
   - Painel administrativo global exclusivo (sem exposição de dados operacionais de clientes).
   - Gestão de assinantes: aprovação/ativação, bloqueio por inadimplência, renovação (+30 dias), alteração de planos em tempo real, acompanhamento de MRR, vencimentos, contato rápido via WhatsApp e estrutura preparada para integração futura com gateways de pagamento (`manual`, `asaas`, `mercadopago`, `stripe`).
2. **Administrador (`admin`) — Dono do Lava-Jato:**
   - Controle completo da própria empresa: pátio, clientes/placas, múltiplos serviços, equipe e comissões individuais, alertas e recados, estoque com aviso de reposição, configurações de taxas de maquininha, financeiro completo (mês a mês) e relatórios em PDF com CNPJ.
3. **Frente de Caixa (`caixa`):**
   - Acesso focado no balcão (menus restritos a **Caixa** e **Financeiro**): acompanha atendimentos prontos, autoriza recebimentos (Pix, Dinheiro, Débito e Crédito 1x–12x), visualiza resumo financeiro simples e quantidade de lavagens.
   - **Segurança de Desconto:** Aplicação de desconto exige validação em tempo real de **login e senha do Administrador** da empresa (sem derrubar a sessão do Caixa).
   - **Repasse de Cartão:** Taxas configuradas para Débito e Crédito (1x a 12x) são aplicadas como **acréscimo** sobre o valor cobrado.
4. **Funcionário / Lavador (`funcionario`):**
   - Operação rápida no pátio pelo celular: acompanha veículos sob sua responsabilidade, cronômetro ao vivo de tempo de atendimento, confirmação de leitura de recados enviados pelo dono e consulta de comissões — sem acesso ao faturamento da empresa.

---

## 💳 Planos Comerciais e Controle de Recursos (Feature Gate)

| Recurso / Módulo | Pátio Organizado (`R$ 49,90/mês`) | Gestão Total Pro (`R$ 79,90/mês`) |
| :--- | :---: | :---: |
| Pátio, Busca por Placa e Múltiplos Serviços | ✅ | ✅ |
| Perfis de Equipe, Caixa e Comissões Automáticas | ✅ | ✅ |
| Alertas com Cronômetro e Recados Diretos | ✅ | ✅ |
| Resumo Financeiro Simples | ✅ | ✅ |
| Taxas de Maquininha (Débito e Crédito 1x–12x) | 🔒 | ✅ |
| Financeiro Completo (Despesas e Previsão Mês a Mês) | 🔒 | ✅ |
| Controle de Estoque e Alertas de Reposição | 🔒 | ✅ |
| Relatórios Profissionais em PDF com CNPJ | 🔒 | ✅ |

---

## 🛠️ Stack Tecnológica

- **Frontend:** React + TypeScript + Vite
- **Estilização & Design System:** Tailwind CSS + Tokens OKLCH (`src/styles.css`) + Google Fonts (`Sora` & `Plus Jakarta Sans`)
- **Backend & Cloud:** Firebase Authentication (`firebase/auth`) + Cloud Firestore (`onSnapshot` em tempo real)
- **Segurança:** `firestore.rules` com validação de schema, status ativo da empresa, isolamento por `empresaId` e controle granular por perfil.

---

## 🚀 Como Configurar e Executar Localmente

### 1. Pré-requisitos
- Node.js (v18 ou superior)
- Projeto configurado no [Console do Firebase](https://console.firebase.google.com/)

### 2. Instalação
```bash
# Clone o repositório
git clone <url-do-seu-repositorio>
cd lavafacil

# Instale as dependências
npm install
```

### 3. Configuração do Firebase e Variáveis de Ambiente
O aplicativo lê automaticamente o arquivo `firebase-applet-config.json` na raiz ou variáveis `VITE_FIREBASE_*` definidas em `.env` (use `.env.example` como referência):

```env
VITE_FIREBASE_API_KEY="sua-api-key"
VITE_FIREBASE_AUTH_DOMAIN="seu-projeto.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="seu-projeto"
VITE_FIREBASE_STORAGE_BUCKET="seu-projeto.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="seu-sender-id"
VITE_FIREBASE_APP_ID="seu-app-id"
VITE_FIREBASE_FIRESTORE_DATABASE_ID="ai-studio-lavafcil-cc4c4be8-1fc9-4e4b-9372-9c13407368b5"

# Produção vs. Demonstração (padrão: "false")
VITE_ENABLE_DEMO_QUICK_LOGIN="false"
```

No Console do Firebase:
1. Ative o provedor **E-mail/Senha** em **Authentication > Sign-in method**.
2. Publique as regras de segurança definidas em `firestore.rules` (em **Firestore Database > Regras**).

### 4. Modo Produção vs. Modo Demonstração (`VITE_ENABLE_DEMO_QUICK_LOGIN`)
- **Produção (`"false"` ou variável ausente — padrão):**
  - O card **"Acesso Rápido para Teste"** e as credenciais de demonstração (`123456`) ficam ocultos na tela de login, assim como o botão de restaurar dados de exemplo.
  - A criação automática de contas demo (`admin@lavafacil.app`, `caixa@lavafacil.app`, etc.) e lojas fictícias no Firestore/localStorage é desativada.
  - Para o primeiro acesso administrativo da operadora (**H. G. DE L. JUNIOR & L. L. R. DOS S. LIMA LTDA / ARCO E FLECHA DIGITAL**), utilize o Super Admin oficial `hjdf1988@gmail.com` (senha inicial `123456` com troca obrigatória no primeiro acesso via `mustChangePassword: true` — também compatível com `superadmin@lavafacil.app` caso já provisionado). No primeiro login, o sistema inicializa automaticamente `usuarios/{uid}` e bloqueia todas as telas e coleções até a definição de uma nova senha segura; após a troca, `plataforma_config/perfil_operadora` é inicializado sem criar dados fictícios de clientes.
- **Homologação / Demo (`"true"`):**
  - Habilita os atalhos de acesso rápido na tela de login e o seed inicial apenas para ambientes internos de demonstração e testes locais.

### 5. Comandos Disponíveis
```bash
# Ambiente de desenvolvimento full-stack (Express + Vite na porta 3000)
npm run dev

# Verificação de tipos TypeScript
npm run lint

# Build de produção do frontend
npm run build

# Executar servidor de produção (após npm run build)
NODE_ENV=production npm start
```

---

## 💳 Pagamentos com Mercado Pago (Checkout Pro · Dois Planos)

A plataforma integra o **Mercado Pago Checkout Pro** (Pix, Boleto e Cartão) para os dois planos comerciais do LavaFácil:

- **Pátio Organizado (`patio_organizado`):** `R$ 49,90/mês`
- **Gestão Total Pro (`gestao_total`):** `R$ 79,90/mês`

### Arquitetura Segura
1. **Segredos apenas no Servidor:** `MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET` ficam exclusivamente em variáveis de ambiente do backend (`server.ts` / `server/mercadopago.ts`) e nunca vão para o bundle do navegador.
2. **Catálogo e Autorização no Backend:** `POST /api/mercadopago/create-preference` valida o Firebase ID Token (`Authorization: Bearer`), verifica se o solicitante é o **Super Admin** ou o **Administrador (`admin`)** vinculado àquele `empresaId` e usa os preços autoritativos do servidor (`49.90` / `79.90`).
3. **Webhook + Idempotência:** `POST /api/mercadopago/webhook` valida o cabeçalho `x-signature` (HMAC-SHA256 com `ts`, `v1`, `x-request-id` e `data.id`), consulta diretamente `GET /v1/payments/{id}` na API oficial do Mercado Pago e executa uma transação atômica no Firestore (`pagamentos_mp/mp_{id}` + `empresas/{empresaId}`) garantindo:
   - Ativação imediata da loja (`status: 'ativo'`, `ativo: true`) e atualização do `plano`.
   - Recálculo consistente de vencimento (`+30 dias`) em `dueDate`, `assinaturaProximoVencimento` e `dueAt`.
   - Registro único em `historicoAssinatura` e `paymentHistory`, sem renovação duplicada em reenvios do webhook.

### Variáveis de Ambiente (Sandbox e Produção)
Configure no arquivo `.env` ou no painel de **Secrets** do ambiente:

```env
# Credenciais privadas do Mercado Pago (nunca prefixar com VITE_)
MERCADOPAGO_ACCESS_TOKEN="TEST-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
MERCADOPAGO_WEBHOOK_SECRET="sua-assinatura-secreta-do-webhook"
MERCADOPAGO_SANDBOX="true"
# Opcional: URL pública do webhook (se omitida, usa ${APP_URL}/api/mercadopago/webhook)
MERCADOPAGO_WEBHOOK_URL="https://seu-dominio.run.app/api/mercadopago/webhook"

# Chave pública (opcional para uso futuro no frontend)
VITE_MERCADOPAGO_PUBLIC_KEY="TEST-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

- **Em Produção:** substitua pelas credenciais `APP_USR-...` e defina `MERCADOPAGO_SANDBOX="false"`.
- **Permissão no Google Cloud (Firebase Admin SDK):** para que o servidor atualize o Firestore automaticamente no webhook, conceda o papel **`roles/datastore.user`** (*Usuário do Cloud Datastore*) à conta de serviço do ambiente no Console Google Cloud / IAM do seu projeto (`gen-lang-client-0232127514`).

### Como Configurar e Testar no Sandbox
1. Acesse o painel [Mercado Pago Developers](https://www.mercadopago.com.br/developers/pt) com sua conta e crie/selecione sua aplicação (**Checkout Pro**).
2. Em **Suas integrações > Credenciais de teste**, copie o **Access Token** (`TEST-...`) para `MERCADOPAGO_ACCESS_TOKEN` e mantenha `MERCADOPAGO_SANDBOX="true"`.
3. Em **Webhooks > Configurar notificações**:
   - **URL de produção / teste:** `https://<sua-url-publica>/api/mercadopago/webhook`
   - **Eventos:** marque **Pagamentos (`payment`)**.
   - Copie a **Assinatura secreta** gerada e salve em `MERCADOPAGO_WEBHOOK_SECRET`.
4. **Roteiro de Teste Sandbox:**
   - Acesse uma loja em `aguardando_aprovacao` ou vencida (`EmpresaLockScreen`), ou clique em um recurso Pro bloqueado (`ProUpgradeGate`), ou gere o link pelo botão **Link MP** no **Painel do Super Admin**.
   - Escolha o plano (**Pátio Organizado** ou **Gestão Total Pro**) e abra o **Checkout Pro** (`sandbox_init_point`).
   - Utilize uma **conta de comprador de teste** e um **cartão de teste do Mercado Pago** (ou simulação Pix) conforme a documentação oficial.
   - Após aprovar o pagamento, verifique que a loja é liberada automaticamente com `+30 dias` de vencimento e que o ID do pagamento aparece em `historicoAssinatura` sem duplicação.

---

## 🔒 Segurança e Isolamento no Servidor (`firestore.rules`)

- **Isolamento Multi-Tenant (`empresaId`):** Todas as coleções operacionais (`empresa_config`, `usuarios`, `clientes_veiculos`, `atendimentos`, `financeiro_movimentacoes`, `estoque` e `mensagens_alertas`) validam no servidor que o usuário pertence àquela empresa e bloqueiam trocas de `empresaId` ou leituras cruzadas.
- **Troca Obrigatória de Senha (`mustChangePassword`):** Enquanto `mustChangePassword == true` no documento `usuarios/{uid}`, as regras do Firestore bloqueiam leituras e gravações nas coleções operacionais e permitem apenas a atualização controlada pelo próprio usuário para concluir a definição da nova senha.
- **Vencimento e Bloqueio Real no Servidor (`dueAt`):** Além do bloqueio visual no app (`EmpresaLockScreen`), as regras exigem `status == 'ativo'`, `ativo == true` e `request.time <= dueAt` (`Timestamp` salvo para `23:59:59` do dia de vencimento). Apenas o `super_admin` (ou o backend validado pelo Mercado Pago via Admin SDK) pode alterar `dueAt`, planos e renovações na coleção `empresas`.
- **Concorrência Segura:** Avanços de status, pagamentos no caixa e estornos utilizam transações atômicas (`runTransaction`) com controle de versão.

---

## 💾 Backup e Exportações Agendadas do Cloud Firestore

O código da aplicação não executa backups automáticos; em produção, configure backups gerenciados e/ou exportações agendadas diretamente no **Google Cloud** para o banco `ai-studio-lavafcil-cc4c4be8-1fc9-4e4b-9372-9c13407368b5`:

### Opção A — Backups Gerenciados do Cloud Firestore (Recomendado)
Ative backups diários ou semanais diretamente no banco pelo **Google Cloud CLI (`gcloud`)**:

```bash
# Defina o projeto do Firebase/GCP (ex.: gen-lang-client-0232127514)
export PROJECT_ID="<SEU_PROJECT_ID>"
export DATABASE_ID="ai-studio-lavafcil-cc4c4be8-1fc9-4e4b-9372-9c13407368b5"

# Exemplo: backup diário com retenção de 7 dias
gcloud firestore backups schedules create \
  --project="$PROJECT_ID" \
  --database="$DATABASE_ID" \
  --recurrence="daily" \
  --retention="7d"
```

### Opção B — Exportação Agendada para Cloud Storage (Bucket GCS)
1. **Crie um bucket dedicado com retenção/ciclo de vida (ex.: apagar após 30 dias):**
   ```bash
   export BACKUP_BUCKET="gs://${PROJECT_ID}-firestore-backups"
   gcloud storage buckets create "$BACKUP_BUCKET" --project="$PROJECT_ID" --location="southamerica-east1" --uniform-bucket-level-access
   ```
2. **Garanta as permissões na conta de serviço do Cloud Scheduler / App Engine:**
   - `roles/datastore.importExportAdmin` no projeto.
   - `roles/storage.objectAdmin` no bucket de backup.
3. **Execute uma exportação manual de teste:**
   ```bash
   gcloud firestore export "${BACKUP_BUCKET}/manual-$(date +%F)" \
     --project="$PROJECT_ID" \
     --database="$DATABASE_ID"
   ```
4. **Agende via Cloud Scheduler + Cloud Run / Cloud Functions (ou workflow diário às 03:00 BRT)** invocando o endpoint `exportDocuments` para `${BACKUP_BUCKET}/daily/$(date)`.
5. **Procedimento de restauração (se necessário):**
   ```bash
   gcloud firestore import "${BACKUP_BUCKET}/<PASTA_DO_BACKUP>" \
     --project="$PROJECT_ID" \
     --database="$DATABASE_ID"
   ```

---

## 🧹 Limpeza Pré-Produção (Firestore + Firebase Auth + LocalStorage)

Antes de cadastrar o primeiro cliente pagante em produção (`VITE_ENABLE_DEMO_QUICK_LOGIN="false"`):

1. **Backup Prévio (Obrigatório):**
   - Execute a exportação/backup no GCP (opções acima) ou gere o arquivo JSON em **Painel Super Admin > Limpeza / Produção > Baixar Backup JSON**.
2. **Limpeza Automática em Produção e pelo Painel Super Admin:**
   - Com `VITE_ENABLE_DEMO_QUICK_LOGIN="false"`, o app **não** cria lojas ou usuários fictícios automaticamente e remove resíduos demo do `localStorage`/`sessionStorage` na inicialização, preservando apenas o Super Admin e os dados da operadora (**ARCO E FLECHA DIGITAL / CNPJ 59.242.686/0001-70**).
   - No **Painel Super Admin > Limpeza / Produção**, faça a revisão do inventário e execute a remoção segura dos registros de teste em `empresas`, `empresa_config`, `usuarios/{uid}` (exceto `super_admin`) e `plataforma_config/aviso_global`.
3. **Conferência Complementar no Firebase Console:**
   - **Firestore (`ai-studio-lavafcil-cc4c4be8-1fc9-4e4b-9372-9c13407368b5`):** caso a base tenha sido populada em modo demo anteriormente, remova documentos residuais cujo `empresaId` seja `emp_modelo_a`, `emp_modelo_b` ou `emp_modelo_basico` nas coleções operacionais (`clientes_veiculos`, `atendimentos`, `financeiro_movimentacoes`, `estoque`, `mensagens_alertas`), pois as regras `firestore.rules` bloqueiam acesso do Super Admin a dados operacionais de lojas.
   - **Firebase Authentication:** remova as contas de demonstração se existirem (`admin@lavafacil.app`, `joao@lavafacil.app`, `gabriel@lavafacil.app`, `patricia@lavafacil.app`, `caixa@lavafacil.app`, `rafael@lavafacil.app`, `adminb@lavafacil.app`, `basico@lavafacil.app`), preservando `hjdf1988@gmail.com`.

---

## 🧪 Roteiro de Validação Ao Vivo (Navegador + Firebase Console)

Execute este roteiro em ambiente real conectado ao Firebase antes de liberar o sistema para clientes pagantes:

1. **Publicação e Conferência das Regras (`firestore.rules`):**
   - No **Firebase Console > Firestore Database > Regras**, confirme que o conteúdo publicado corresponde ao arquivo `firestore.rules` do repositório (incluindo isolamento por `empresaId`, checagem de `dueAt` e bloqueio quando `mustChangePassword == true`).
2. **Acesso de Produção e Onboarding Comercial:**
   - Confirme no build com `VITE_ENABLE_DEMO_QUICK_LOGIN="false"` que a tela `/login` **não** exibe o card "Acesso Rápido para Teste" nem senhas de exemplo.
   - Na Landing Page (`/`), cadastre uma nova loja piloto: valide que ela entra com status `aguardando_aprovacao` e que o dono vê a tela de bloqueio (`EmpresaLockScreen`) até a liberação.
   - Acesse com o Super Admin `hjdf1988@gmail.com` (no primeiro login com `123456`, confirme o bloqueio obrigatório em **"Definir Nova Senha"** e troque para a senha definitiva antes de liberar o painel), abra o `SuperAdminDashboard`, verifique os dados da operadora (**ARCO E FLECHA DIGITAL / CNPJ 59.242.686/0001-70**) e do responsável (**Hélio Gomes de Lima Júnior**) em **Perfil & Empresa**, e clique em **Confirmar Pagamento e Ativar (+30d)**. Confirme que a loja piloto passa a `ativo` e libera o acesso imediatamente.
3. **Fluxo de Bloqueio por Vencimento e Renovação (+30 dias):**
   - No `SuperAdminDashboard`, altere a data de vencimento de uma loja de teste para ontem e confirme o bloqueio visual (`EmpresaLockScreen`) e no servidor (`dueAt`).
   - Clique em **Renovar (+30d) e Reativar** e confirme a liberação imediata para o proprietário.
4. **Primeiro Acesso Obrigatório e Redefinição de Senha (`mustChangePassword`):**
   - Logado como Administrador da loja, cadastre um funcionário na aba **Equipe** com uma senha inicial temporária (confirme o indicador de troca pendente).
   - Em janela anônima, faça login com esse funcionário:
     - Valide que a tela **"Definir Nova Senha"** (`ForcePasswordChangeScreen`) bloqueia dashboards, menus e rotas.
     - No DevTools (aba *Network* / Console), confirme que listeners operacionais ficam suspensos enquanto `mustChangePassword == true`.
     - Tente repetir a senha inicial (deve recusar) e depois defina uma nova senha válida: confirme que o acesso é liberado e `mustChangePassword` volta para `false`.
   - Volte ao perfil do Administrador em **Equipe**, clique em **Redefinir Senha** para esse funcionário e valide no próximo login dele que `mustChangePassword` retorna para `true` e exige nova troca obrigatória.
5. **Operação Multi-Tenant, Caixa, Desconto, Cartão e Estorno:**
   - **Isolamento (`empresaId`):** Cadastre uma placa exclusiva na Empresa A, acesse outra empresa e confirme que placa, financeiro e CNPJ do PDF não se misturam.
   - **Caixa, Desconto e Cartão:** Logado como `caixa`, tente aplicar desconto (confirmando que solicita login e senha do Administrador sem derrubar a sessão do Caixa) e receba um pagamento no Cartão conferindo a taxa como acréscimo.
   - **Estorno exclusivo do Admin:** Logado como `admin`, estorne uma lavagem concluída informando o motivo e verifique a saída compensatória no financeiro e o cancelamento da comissão vinculada.
