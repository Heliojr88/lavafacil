import React from 'react';
import {
  ArrowLeft,
  Building2,
  Droplets,
  FileText,
  Mail,
  Moon,
  Phone,
  Scale,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { OPERATOR_LEGAL_INFO } from '../data/legalInfo';
import { APP_ROUTES } from '../utils/routes';

interface TermsOfUsePageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
}

export function TermsOfUsePage({
  theme,
  onToggleTheme,
  isAuthenticated,
  onNavigate,
}: TermsOfUsePageProps) {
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
              href={APP_ROUTES.PRIVACY}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(APP_ROUTES.PRIVACY);
              }}
              className="hidden min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface/70 px-3 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-surface sm:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              <span>Política de Privacidade</span>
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
            <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-accent">
              Condições Gerais de Uso da Plataforma SaaS
            </p>
            <h1 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Termos de Uso
            </h1>
            <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
              Estes Termos de Uso regulam o acesso e a utilização do software como serviço (SaaS){' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.brandPlatformFull}
              </strong>
              , disponibilizado por{' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.razaoSocial}
              </strong>{' '}
              ({OPERATOR_LEGAL_INFO.nomeFantasia}).
            </p>
            <p className="font-kpi mt-3 text-xs text-muted-foreground">
              Última atualização: {OPERATOR_LEGAL_INFO.lastUpdatedLabel}
            </p>
          </header>

          <section className="luxury-card rounded-2xl p-5 sm:p-6">
            <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-foreground sm:text-lg">
              <Building2 className="h-4.5 w-4.5 text-primary" />
              <span>1. Objeto, Licenciamento e Aceitação</span>
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Ao cadastrar um lava-jato, acessar ou utilizar qualquer funcionalidade do{' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.brandPlatform}
              </strong>
              , o usuário e o estabelecimento assinante declaram ter lido, compreendido e concordado integralmente com estes Termos de Uso e com a{' '}
              <a
                href={APP_ROUTES.PRIVACY}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(APP_ROUTES.PRIVACY);
                }}
                className="font-semibold text-sky-700 hover:underline dark:text-primary"
              >
                Política de Privacidade
              </a>
              . O serviço consiste na licença de uso não exclusiva, intransferível e por prazo determinado de plataforma web em nuvem para gestão operacional e financeira de lava-jatos e estéticas automotivas.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              2. Cadastro, Credenciais e Segurança de Acesso
            </h2>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">Veracidade Cadastral:</strong> o administrador responsável deve fornecer informações verdadeiras e atualizadas do estabelecimento e manter o sigilo de suas credenciais.
              </li>
              <li>
                <strong className="text-foreground">Troca Obrigatória de Senha no Primeiro Acesso:</strong> ao cadastrar colaboradores (Administradores, Frente de Caixa ou Funcionários) com senha provisória, o sistema exige obrigatoriamente a definição de uma nova senha pessoal no primeiro acesso (
                <code className="font-kpi text-xs text-foreground">
                  mustChangePassword
                </code>
                ), bloqueando menus e operações até a conclusão do procedimento.
              </li>
              <li>
                <strong className="text-foreground">Gestão e Redefinição pela Loja:</strong> o proprietário ou administrador do lava-jato é responsável pelas permissões concedidas à sua equipe, podendo suspender acessos ou exigir nova troca obrigatória de senha a qualquer tempo pelo painel de Equipe.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              3. Planos, Cobrança, Vencimento e Suspensão
            </h2>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">Modalidades Disponíveis:</strong> o acesso é ofertado nos planos <em>Básico</em>, <em>Intermediário</em> e <em>Completo</em> (com ciclos Mensal ou Anual e período de teste grátis de 7 dias quando aplicável), com valores e recursos exibidos na página comercial no momento da contratação.
              </li>
              <li>
                <strong className="text-foreground">Ativação e Renovação:</strong> novos cadastros aguardam aprovação e confirmação de pagamento pelo administrador da plataforma antes da liberação integral do painel operacional. A continuidade do acesso depende da renovação mensal até a data de vencimento contratada.
              </li>
              <li>
                <strong className="text-foreground">Suspensão por Inadimplência ou Expiração:</strong> após o vencimento ou em caso de bloqueio administrativo, o acesso operacional é temporariamente suspenso sem eliminação imediata do histórico cadastrado, sendo reestabelecido após confirmação de regularização.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              4. Uso Aceitável e Proibições
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              É expressamente proibido utilizar o sistema para finalidades ilícitas ou contrárias à boa-fé, incluindo:
            </p>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
              <li>
                Tentar acessar, enumerar, modificar ou extrair dados pertencentes a outros estabelecimentos (
                <code className="font-kpi text-xs text-foreground">empresaId</code>{' '}
                distintos) ou contornar regras de segurança e controle de acesso.
              </li>
              <li>
                Realizar engenharia reversa, descompilação, cópia não autorizada de interface ou automação abusiva que prejudique a estabilidade dos servidores.
              </li>
              <li>
                Inserir dados de terceiros sem base legal adequada ou em violação à legislação trabalhista, consumerista ou de proteção de dados.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              5. Propriedade Intelectual
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Todos os direitos relativos ao código-fonte, marcas{' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.brandPlatform}
              </strong>{' '}
              e{' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.nomeFantasia}
              </strong>
              , identidade visual, fluxos, relatórios e documentação pertencem exclusivamente à{' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.razaoSocial}
              </strong>
              . Os dados comerciais, clientes e lançamentos financeiros registrados pertencem ao respectivo lava-jato assinante.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              6. Disponibilidade, Suporte e Limitação de Responsabilidade
            </h2>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">Disponibilidade:</strong> empregamos boas práticas de nuvem e redundância para manter o sistema disponível, sujeitando-se o acesso à qualidade da conexão de internet e dispositivos utilizados pelo assinante.
              </li>
              <li>
                <strong className="text-foreground">Responsabilidade Operacional e Fiscal:</strong> os relatórios financeiros, cálculos de taxas de maquininha e comissões têm caráter gerencial, cabendo exclusivamente ao assinante a conferência contábil, emissão de documentos fiscais exigidos por lei e cumprimento de obrigações trabalhistas.
              </li>
              <li>
                <strong className="text-foreground">Modo Local/Offline:</strong> quando utilizado sem configuração de nuvem, os dados residem localmente no navegador do dispositivo, sendo responsabilidade do operador evitar a limpeza do armazenamento local sem exportação prévia.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-foreground">
              7. Cancelamento e Rescisão
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              A assinatura não possui fidelidade, podendo o assinante solicitar o cancelamento da renovação futura pelos canais oficiais de suporte sem multa rescisória. A operadora poderá rescindir ou suspender contas que violem gravemente estes Termos de Uso ou pratiquem fraudes.
            </p>
          </section>

          <section className="luxury-card rounded-2xl p-5 sm:p-6">
            <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-foreground sm:text-lg">
              <Scale className="h-4.5 w-4.5 text-amber-700 dark:text-accent" />
              <span>8. Foro e Contato Oficial</span>
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Estes Termos são regidos pelas leis da República Federativa do Brasil, elegendo-se o foro da comarca de{' '}
              <strong className="text-foreground">
                {OPERATOR_LEGAL_INFO.foroComarca}
              </strong>{' '}
              para dirimir quaisquer controvérsias oriundas deste instrumento.
            </p>
            <div className="mt-4 space-y-1.5 border-t border-border pt-4 text-xs text-muted-foreground sm:text-sm">
              <p className="font-semibold text-foreground">
                {OPERATOR_LEGAL_INFO.razaoSocial} ({OPERATOR_LEGAL_INFO.nomeFantasia}) · CNPJ{' '}
                <span className="font-kpi">{OPERATOR_LEGAL_INFO.cnpj}</span>
              </p>
              <p>{OPERATOR_LEGAL_INFO.enderecoCompleto}</p>
              <div className="flex flex-wrap gap-4 pt-1">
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
            </div>
          </section>
        </article>
      </main>

      <footer className="border-t border-border bg-surface/40">
        <div className="mx-auto flex w-full max-w-[1120px] flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <span>
            © 2026 {OPERATOR_LEGAL_INFO.nomeFantasia} · {OPERATOR_LEGAL_INFO.brandPlatformFull}
          </span>
          <div className="flex items-center gap-4">
            <a
              href={APP_ROUTES.PRIVACY}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(APP_ROUTES.PRIVACY);
              }}
              className="inline-flex items-center gap-1 font-semibold text-foreground hover:underline"
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span>Política de Privacidade</span>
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
