import React from 'react';
import {
  ArrowLeft,
  Building2,
  Droplets,
  FileText,
  Lock,
  Mail,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { OPERATOR_LEGAL_INFO } from '../data/legalInfo';
import { APP_ROUTES } from '../utils/routes';

interface PrivacyPolicyPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
}

export function PrivacyPolicyPage({
  theme,
  onToggleTheme,
  isAuthenticated,
  onNavigate,
}: PrivacyPolicyPageProps) {
  return (
    <div className="luxury-glow-bg flex min-h-screen w-full flex-col bg-background text-foreground transition-colors">
      <header className="bg-surface-glass sticky top-0 z-30 w-full border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-[1120px] items-center justify-between gap-3 px-4 sm:px-6 md:h-16">
          <div className="flex items-center gap-3">
            <a
              href={APP_ROUTES.HOME}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(APP_ROUTES.HOME);
              }}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-primary/40 bg-primary/15 text-primary">
                <Droplets className="h-4 w-4" />
              </div>
              <span className="font-display text-base font-extrabold tracking-tight text-foreground">
                {OPERATOR_LEGAL_INFO.brandPlatform}
              </span>
            </a>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={APP_ROUTES.TERMS}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(APP_ROUTES.TERMS);
              }}
              className="hidden min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface/70 px-3 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-surface sm:inline-flex"
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span>Termos de Uso</span>
            </a>

            <button
              type="button"
              onClick={() => onNavigate(APP_ROUTES.HOME)}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-primary/40 bg-primary/12 px-3 text-xs font-bold text-sky-800 transition-colors hover:bg-primary/20 dark:text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isAuthenticated ? 'Voltar ao Painel' : 'Voltar ao Início'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'light'
                  ? 'Mudar para modo escuro'
                  : 'Mudar para modo claro'
              }
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-border bg-surface/70 text-foreground transition-colors hover:border-primary/40"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4 text-accent" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[920px] flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <article className="space-y-8">
          <header className="border-b border-border pb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-primary">
              Privacidade e Proteção de Dados · LGPD (Lei nº 13.709/2018)
            </p>
            <h1 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Política de Privacidade
            </h1>
            <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              Este documento explica como a plataforma{' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.brandPlatformFull}
              </strong>
              , operada por{' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.nomeFantasia}
              </strong>
              , coleta, utiliza, armazena e protege dados pessoais em conformidade com a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018).
            </p>
            <p className="font-kpi mt-3 text-xs text-muted-foreground">
              Última atualização: {OPERATOR_LEGAL_INFO.lastUpdatedLabel}
            </p>
          </header>

          {/* Identificação Oficial da Operadora / Controladora */}
          <section className="luxury-card rounded-2xl p-5 sm:p-6">
            <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-foreground sm:text-lg">
              <Building2 className="h-4.5 w-4.5 text-primary" />
              <span>1. Identificação da Operadora da Plataforma</span>
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 sm:text-sm">
              <div>
                <dt className="text-muted-foreground">Razão Social</dt>
                <dd className="font-semibold text-foreground">
                  {OPERATOR_LEGAL_INFO.razaoSocial}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Nome Fantasia</dt>
                <dd className="font-semibold text-foreground">
                  {OPERATOR_LEGAL_INFO.nomeFantasia}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">CNPJ / Natureza Jurídica</dt>
                <dd className="font-kpi font-semibold text-foreground">
                  {OPERATOR_LEGAL_INFO.cnpj} ({OPERATOR_LEGAL_INFO.tipoEstabelecimento}) ·{' '}
                  {OPERATOR_LEGAL_INFO.naturezaJuridica}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Responsável / Encarregado (DPO)</dt>
                <dd className="font-semibold text-foreground">
                  {OPERATOR_LEGAL_INFO.responsavelNome}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Endereço Sede</dt>
                <dd className="font-semibold text-foreground">
                  {OPERATOR_LEGAL_INFO.enderecoCompleto}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">E-mail Oficial</dt>
                <dd className="font-semibold text-sky-700 dark:text-primary">
                  <a
                    href={`mailto:${OPERATOR_LEGAL_INFO.emailOficial}`}
                    className="hover:underline"
                  >
                    {OPERATOR_LEGAL_INFO.emailOficial}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Telefone Oficial</dt>
                <dd className="font-kpi font-semibold text-foreground">
                  {OPERATOR_LEGAL_INFO.telefoneOficial}
                </dd>
              </div>
            </dl>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              2. Categorias de Dados Tratados
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              O tratamento de dados ocorre estritamente na medida necessária para a operação segura do sistema SaaS multi-empresa:
            </p>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">Dados de Conta e Equipe:</strong> nome completo, nome de usuário, e-mail, telefone, cargo/perfil de acesso (Administrador, Frente de Caixa ou Funcionário), percentual de comissão, escala e indicador de troca obrigatória de senha (
                <code className="font-kpi text-xs text-foreground">
                  mustChangePassword
                </code>
                ).
              </li>
              <li>
                <strong className="text-foreground">Dados Operacionais Inseridos pelo Assinante:</strong> cadastro de clientes finais e veículos (placa, modelo, cor, referência FIPE, nome, telefone, CPF e e-mail quando informados), ordens de serviço, histórico de atendimentos, movimentações financeiras, estornos, comissões e controle de estoque.
              </li>
              <li>
                <strong className="text-foreground">Dados Cadastrais e de Assinatura da Empresa:</strong> nome fantasia, CNPJ opcional, nome do responsável, e-mail, telefone de contato, plano contratado, status de ativação e histórico de faturamento.
              </li>
              <li>
                <strong className="text-foreground">Registros Técnicos, Autenticação e Preferências Locais:</strong> identificadores de sessão Firebase Authentication, datas/horas de registro e alteração, versão otimista de documentos e armazenamento local estritamente funcional no navegador (tema claro/escuro e cache operacional quando utilizado em modo local/offline).
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              3. Finalidades e Bases Legais (Art. 7º da LGPD)
            </h2>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">Execução de Contrato:</strong> viabilizar o cadastro da empresa assinante, controle de pátio, frente de caixa, cálculo de taxas e comissões, emissão de relatórios PDF e gestão de usuários autorizados.
              </li>
              <li>
                <strong className="text-foreground">Segurança e Prevenção a Fraudes (Legítimo Interesse):</strong> autenticar acessos, impor isolamento estrito entre empresas (
                <code className="font-kpi text-xs text-foreground">empresaId</code>
                ), exigir a definição de senha pessoal no primeiro acesso ou após redefinição administrativa (
                <code className="font-kpi text-xs text-foreground">
                  mustChangePassword
                </code>
                ) e registrar autorizações de desconto, cancelamento e estorno.
              </li>
              <li>
                <strong className="text-foreground">Cumprimento de Obrigação Legal ou Regulatória:</strong> atendimento a obrigações fiscais, contábeis ou requisições de autoridades competentes.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              4. Responsabilidade SaaS: Operadora vs. Controlador
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Em relação aos dados cadastrais das empresas assinantes e de cobrança da plataforma, a{' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.nomeFantasia}
              </strong>{' '}
              atua como <strong className="text-foreground">Controladora</strong>. Já em relação aos dados de clientes finais, placas, veículos, colaboradores e movimentações financeiras inseridos por cada lava-jato no seu ambiente exclusivo, o estabelecimento assinante é o{' '}
              <strong className="text-foreground">Controlador</strong> responsável pela coleta e pela base legal perante seus titulares, atuando a{' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.nomeFantasia}
              </strong>{' '}
              exclusivamente como <strong className="text-foreground">Operadora</strong> de tecnologia.
            </p>
          </section>

          <section className="luxury-card space-y-3 rounded-2xl p-5 sm:p-6">
            <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-foreground sm:text-lg">
              <Lock className="h-4.5 w-4.5 text-primary" />
              <span>5. Segurança, Isolamento Multi-Tenant e Retenção</span>
            </h2>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">Isolamento por Empresa:</strong> todas as coleções operacionais na nuvem exigem correspondência explícita do identificador{' '}
                <code className="font-kpi text-xs text-foreground">empresaId</code>{' '}
                validada em regras de segurança do servidor (Cloud Firestore Security Rules), impedindo leitura ou alteração cruzada entre estabelecimentos.
              </li>
              <li>
                <strong className="text-foreground">Bloqueio Preventivo de Primeiro Acesso:</strong> enquanto a flag{' '}
                <code className="font-kpi text-xs text-foreground">
                  mustChangePassword
                </code>{' '}
                estiver ativa para um usuário, leituras e gravações operacionais permanecem bloqueadas tanto na interface quanto nas regras de banco de dados até a definição da nova senha pessoal.
              </li>
              <li>
                <strong className="text-foreground">Criptografia e Credenciais:</strong> tráfego protegido via TLS/HTTPS, autenticação gerenciada por Firebase Authentication no modo nuvem e derivação criptográfica PBKDF2-SHA256 com salt aleatório no modo local.
              </li>
              <li>
                <strong className="text-foreground">Retenção e Eliminação:</strong> os dados permanecem armazenados durante a vigência da assinatura e pelo prazo necessário ao cumprimento de obrigações legais ou solicitação formal de exclusão pelo Controlador/Titular.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              6. Compartilhamento de Dados
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Não vendemos, alugamos ou cedemos dados pessoais para fins publicitários de terceiros. O compartilhamento restringe-se aos provedores essenciais de infraestrutura em nuvem (como Google Cloud / Firebase para autenticação e banco de dados) e às hipóteses legais ou determinações judiciais aplicáveis.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              7. Direitos dos Titulares (Art. 18 da LGPD)
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              O titular dos dados pessoais pode solicitar, a qualquer momento: confirmação da existência de tratamento; acesso aos dados; correção de dados incompletos, inexatos ou desatualizados; anonimização, bloqueio ou eliminação de dados desnecessários; portabilidade; e informações sobre compartilhamento. Caso seus dados tenham sido inseridos por um lava-jato específico, sua solicitação também pode ser direcionada diretamente ao estabelecimento responsável.
            </p>
          </section>

          <section className="luxury-card rounded-2xl p-5 sm:p-6">
            <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-foreground sm:text-lg">
              <ShieldCheck className="h-4.5 w-4.5 text-emerald-500" />
              <span>8. Canal de Atendimento de Privacidade</span>
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Para exercer direitos previstos na LGPD ou esclarecer dúvidas sobre esta Política de Privacidade, entre em contato pelos canais oficiais:
            </p>
            <div className="mt-4 flex flex-wrap gap-4 text-xs sm:text-sm">
              <a
                href={`mailto:${OPERATOR_LEGAL_INFO.emailOficial}`}
                className="inline-flex items-center gap-1.5 font-semibold text-sky-700 hover:underline dark:text-primary"
              >
                <Mail className="h-4 w-4" />
                <span>{OPERATOR_LEGAL_INFO.emailOficial}</span>
              </a>
              <span className="font-kpi inline-flex items-center gap-1.5 font-semibold text-foreground">
                <Phone className="h-4 w-4 text-primary" />
                <span>{OPERATOR_LEGAL_INFO.telefoneOficial}</span>
              </span>
            </div>
          </section>
        </article>
      </main>

      <footer className="border-t border-border bg-surface/40">
        <div className="mx-auto flex w-full max-w-[1120px] flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <span>
            © 2026 {OPERATOR_LEGAL_INFO.nomeFantasia} ({OPERATOR_LEGAL_INFO.razaoSocial}) · CNPJ{' '}
            {OPERATOR_LEGAL_INFO.cnpj}
          </span>
          <div className="flex items-center gap-4">
            <a
              href={APP_ROUTES.TERMS}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(APP_ROUTES.TERMS);
              }}
              className="font-semibold text-foreground hover:underline"
            >
              Termos de Uso
            </a>
            <a
              href={APP_ROUTES.HOME}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(APP_ROUTES.HOME);
              }}
              className="font-semibold text-sky-700 hover:underline dark:text-primary"
            >
              {isAuthenticated ? 'Painel' : 'Início'}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
