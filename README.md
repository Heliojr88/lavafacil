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
VITE_FIREBASE_FIRESTORE_DATABASE_ID="seu-database-id"
```

No Console do Firebase:
1. Ative o provedor **E-mail/Senha** em **Authentication > Sign-in method**.
2. Publique as regras de segurança definidas em `firestore.rules`.

### 4. Comandos Disponíveis
```bash
# Ambiente de desenvolvimento (porta 3000)
npm run dev

# Verificação de tipos TypeScript
npm run lint

# Build de produção
npm run build
```

---

## 🔒 Segurança e Isolamento no Servidor (`firestore.rules`)

- **Isolamento Multi-Tenant (`empresaId`):** Todas as coleções operacionais (`empresa_config`, `usuarios`, `clientes_veiculos`, `atendimentos`, `financeiro_movimentacoes`, `estoque` e `mensagens_alertas`) validam no servidor que o usuário pertence àquela empresa e bloqueiam trocas de `empresaId` ou leituras cruzadas.
- **Vencimento e Bloqueio Real no Servidor (`dueAt`):** Além do bloqueio visual no app (`EmpresaLockScreen`), as regras exigem `status == 'ativo'`, `ativo == true` e `request.time <= dueAt` (`Timestamp` salvo para `23:59:59` do dia de vencimento). Apenas o `super_admin` pode alterar `dueAt`, planos e renovações na coleção `empresas`.
- **Concorrência Segura:** Avanços de status, pagamentos no caixa e estornos utilizam transações atômicas (`runTransaction`) com controle de versão.

---

## ✅ Checklist Rápido Antes do 1º Cliente Piloto

1. **Isolamento entre empresas (`empresaId`):** Cadastre uma placa exclusiva na Empresa A, entre em outra empresa (ou aba anônima) e confirme que placa, financeiro e cabeçalho/CNPJ do PDF não se misturam.
2. **Caixa, Desconto e Cartão:** Logado como `caixa`, teste aplicar um desconto (confirmando a solicitação de login/senha do Administrador sem encerrar a sessão do Caixa) e conclua um pagamento no Cartão verificando a taxa como acréscimo.
3. **Estorno exclusivo do Admin:** Logado como `admin`, estorne uma lavagem concluída informando o motivo e confirme o lançamento de saída no financeiro e o cancelamento da comissão vinculada.
4. **Bloqueio e Renovação (+30 dias):** Pelo Super Admin, ajuste o vencimento de uma loja de teste para ontem, confirme o bloqueio ativo para o dono e clique em **Confirmar Pagamento (+30d)** para validar a liberação imediata.

