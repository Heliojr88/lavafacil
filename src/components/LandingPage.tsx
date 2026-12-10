import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BellRing,
  Building2,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Crown,
  Droplets,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  Menu,
  MessageCircle,
  Package,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { formatPhoneMask } from '../data/fipeCatalog';
import { OPERATOR_LEGAL_INFO, buildSupportWhatsAppUrl } from '../data/legalInfo';
import { EmpresaPlan } from '../types/lavafacil';
import { normalizeUsername } from '../utils/auth';
import { APP_ROUTES } from '../utils/routes';
import { BottomSheet } from './BottomSheet';

// Insira aqui o link de checkout externo futuro (ex.: Asaas / Mercado Pago / Stripe) quando estiver pronto
const LINK_CHECKOUT_FUTURO = '';

interface LandingPageProps {
  onGoToLogin: () => void;
  onNavigate?: (path: string) => void;
}

type DemoTabId = 'patio' | 'caixa' | 'maquininha' | 'pdf';

interface HeroVehicle {
  id: string;
  plate: string;
  model: string;
  service: string;
  washers: string;
  elapsed: string;
  status: 'Lavando' | 'Pronto';
  price: number;
}

const HERO_VEHICLES: HeroVehicle[] = [
  {
    id: 'v1',
    plate: 'ABC1D23',
    model: 'Honda Civic Touring',
    service: 'Lavagem Completa + Cera',
    washers: 'João Silva',
    elapsed: '14m 22s',
    status: 'Pronto',
    price: 95,
  },
  {
    id: 'v2',
    plate: 'KLM4820',
    model: 'Toyota Hilux SRX',
    service: 'Lavagem SUV + Higienização',
    washers: 'Gabriel Costa',
    elapsed: '23m 08s',
    status: 'Lavando',
    price: 160,
  },
  {
    id: 'v3',
    plate: 'BRA9E12',
    model: 'VW Nivus Highline',
    service: 'Ducha + Pretinho',
    washers: 'João Silva',
    elapsed: '07m 45s',
    status: 'Pronto',
    price: 60,
  },
];

const INSTALLMENT_SIMULATION: {
  label: string;
  parcelas: number;
  taxa: number;
}[] = [
  { label: 'Débito', parcelas: 1, taxa: 1.99 },
  { label: 'Crédito 1x', parcelas: 1, taxa: 3.49 },
  { label: 'Crédito 2x', parcelas: 2, taxa: 4.29 },
  { label: 'Crédito 3x', parcelas: 3, taxa: 4.99 },
  { label: 'Crédito 6x', parcelas: 6, taxa: 7.49 },
  { label: 'Crédito 12x', parcelas: 12, taxa: 12.9 },
];

const PAIN_SOLUTIONS = [
  {
    pain: 'Desconto dado sem autorização?',
    solution:
      'No Caixa, qualquer desconto só é liberado mediante login e senha do Administrador.',
    tag: 'Frente de Caixa Blindada',
    icon: Lock,
  },
  {
    pain: 'Taxa da maquininha comendo seu lucro?',
    solution:
      'Cadastre suas taxas de Débito e Crédito (1x a 12x) e o sistema acrescenta automaticamente na cobrança.',
    tag: 'Repasse Automático',
    icon: CreditCard,
  },
  {
    pain: 'Carro parado no pátio atrasando entrega?',
    solution:
      'Alertas individuais com cronômetro ao vivo para cada lavador e recados diretos do dono.',
    tag: 'Tempo Real',
    icon: Clock,
  },
  {
    pain: 'Funcionário vendo quanto o lava-jato fatura?',
    solution:
      'Acesso blindado por perfil: cada pessoa vê apenas o que precisa para trabalhar.',
    tag: 'Isolamento por Perfil',
    icon: ShieldCheck,
  },
];

const PROFILES = [
  {
    index: '01.',
    title: 'Administrador (Dono)',
    subtitle: 'Visão executiva e lucro líquido real',
    highlight: 'Controle total da empresa',
    icon: Crown,
    accentTone: 'accent' as const,
    bullets: [
      'Financeiro completo com previsão de parcelas mês a mês',
      'Cadastro de taxas de maquininha (Débito e Crédito 1x–12x)',
      'Gestão de estoque, equipe, auditoria de tempo e recados',
      'Relatórios profissionais em PDF com CNPJ da empresa',
    ],
  },
  {
    index: '02.',
    title: 'Frente de Caixa',
    subtitle: 'Operação de balcão ágil e protegida',
    highlight: 'Recebimento sem brechas',
    icon: CreditCard,
    accentTone: 'primary' as const,
    bullets: [
      'Visualiza carros prontos e aguardando pagamento no balcão',
      'Recebe em Pix, Dinheiro, Débito e Crédito 1x–12x com acréscimo automático',
      'Aplica descontos somente mediante login e senha do Administrador',
      'Visualiza apenas o resumo simples de entradas do caixa',
    ],
  },
  {
    index: '03.',
    title: 'Funcionário / Lavador',
    subtitle: 'Tela enxuta e direta no celular',
    highlight: 'Produtividade no pátio',
    icon: Wrench,
    accentTone: 'emerald' as const,
    bullets: [
      'Acompanha apenas os carros sob sua responsabilidade no pátio',
      'Cronômetro ao vivo de lavagem e alertas de entrega',
      'Recebe recados diretos enviados pelo Administrador',
      'Consulta suas próprias comissões sem ver o faturamento da loja',
    ],
  },
];

const BENTO_FEATURES = [
  {
    title: 'Atendimento Relâmpago pela Placa',
    desc: 'Busca instantânea por placa, histórico completo do cliente e seleção de múltiplos serviços com soma automática.',
    span: 'md:col-span-4',
    icon: Search,
    badge: 'Agilidade no pátio',
  },
  {
    title: 'Frente de Caixa Blindada',
    desc: 'Conferência de carros prontos, recebimento rápido, desconto protegido por senha do dono e cálculo automático no cartão.',
    span: 'md:col-span-2',
    icon: Lock,
    badge: 'Segurança no balcão',
  },
  {
    title: 'Alertas com Cronômetro e Recados',
    desc: 'Tempo em tempo real por veículo e mensagens diretas na tela do lavador para evitar carros esquecidos no pátio.',
    span: 'md:col-span-2',
    icon: BellRing,
    badge: 'Entrega no prazo',
  },
  {
    title: 'Taxas de Maquininha (Débito e Crédito 1x–12x)',
    desc: 'Cadastro único das taxas da sua maquininha com acréscimo automático no momento da cobrança, preservando seu preço líquido.',
    span: 'md:col-span-4',
    icon: CreditCard,
    badge: 'Lucro protegido',
  },
  {
    title: 'Financeiro Simples e Completo (Mês a Mês)',
    desc: 'Entradas, despesas, comissões automáticas da equipe e previsão exata de recebimentos futuros por mês.',
    span: 'md:col-span-3',
    icon: Wallet,
    badge: 'Previsibilidade',
  },
  {
    title: 'Relatórios em PDF com CNPJ',
    desc: 'Geração profissional por período com cabeçalho oficial da empresa pronto para baixar ou enviar no WhatsApp.',
    span: 'md:col-span-3',
    icon: FileText,
    badge: 'Documento oficial',
  },
  {
    title: 'Controle de Estoque Inteligente',
    desc: 'Baixa rápida de shampoo, cera e insumos com alerta automático antes de acabar no sábado cheio.',
    span: 'md:col-span-3',
    icon: Package,
    badge: 'Zero falta de insumos',
  },
  {
    title: 'Nuvem Multi-Dispositivo Segura',
    desc: 'Dados 100% isolados por empresa com sincronização instantânea entre celular, tablet e computador.',
    span: 'md:col-span-3',
    icon: Building2,
    badge: 'Multi-empresa em nuvem',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Como funciona a senha de desconto na Frente de Caixa?',
    a: 'Quando o operador do Caixa precisa conceder um desconto, o botão "Aplicar Desconto" solicita o usuário e a senha de um Administrador ativo do próprio lava-jato. Sem a autorização do dono ou gerente, o valor original do serviço não pode ser reduzido.',
  },
  {
    q: 'Como é calculado o acréscimo de cartão (Débito e Crédito 1x a 12x)?',
    a: 'Você cadastra uma única vez as porcentagens cobradas pela sua maquininha para Débito e para cada faixa de Crédito (1x até 12x). Na hora de receber, o sistema calcula e soma o acréscimo automaticamente sobre o valor do serviço, garantindo que seu lava-jato receba 100% do valor líquido combinado.',
  },
  {
    q: 'Os dados do meu lava-jato ficam separados de outras empresas?',
    a: 'Sim. O LavaFácil SaaS opera com isolamento completo por empresa em banco em nuvem e regras rígidas de segurança. Placas, clientes, atendimentos, estoque, equipe e financeiro são exclusivos da sua loja e nunca se misturam com outras contas.',
  },
  {
    q: 'Posso trocar de plano (Pátio Organizado para Gestão Total Pro) depois?',
    a: 'Sim! Você pode começar no plano Pátio Organizado (R$ 49,90/mês) e evoluir para o Gestão Total Pro (R$ 79,90/mês) a qualquer momento sem perder nenhum histórico de placas, clientes ou atendimentos já lançados.',
  },
  {
    q: 'Posso usar ao mesmo tempo no celular dos lavadores, tablet do caixa e computador?',
    a: 'Sim. Como o sistema roda direto no navegador em nuvem, toda a equipe trabalha simultaneamente: o lavador registra ou acompanha no celular, o Caixa recebe no tablet ou balcão e o dono acompanha o faturamento líquido no computador de qualquer lugar.',
  },
];

function formatBrl(val: number): string {
  return val.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function LandingPage({ onGoToLogin, onNavigate }: LandingPageProps) {
  const { registerEmpresa } = useLavaFacil();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modal de cadastro real na Landing Page
  const [signupModalOpen, setSignupModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] =
    useState<EmpresaPlan>('patio_organizado');
  const [leadName, setLeadName] = useState('');
  const [leadShopName, setLeadShopName] = useState('');
  const [leadCnpj, setLeadCnpj] = useState('');
  const [leadWhatsapp, setLeadWhatsapp] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadUsername, setLeadUsername] = useState('');
  const [leadPassword, setLeadPassword] = useState('');
  const [showLeadPassword, setShowLeadPassword] = useState(false);
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [leadError, setLeadError] = useState('');
  const [preSignupNotice, setPreSignupNotice] = useState<{
    shopName: string;
    planTitle: string;
  } | null>(null);

  // Interatividade do Mockup Hero
  const [selectedHeroVehicleId, setSelectedHeroVehicleId] =
    useState<string>('v1');
  const [heroPayMode, setHeroPayMode] = useState<'pix' | 'credito3x'>(
    'credito3x'
  );

  // Interatividade das Abas de Demonstração
  const [activeDemoTab, setActiveDemoTab] = useState<DemoTabId>('patio');
  const [demoPlateQuery, setDemoPlateQuery] = useState('QWE7G88');
  const [demoDiscountUnlocked, setDemoDiscountUnlocked] = useState(false);
  const [demoDiscountValue, setDemoDiscountValue] = useState(15);
  const [selectedInstallmentIdx, setSelectedInstallmentIdx] = useState(3); // Crédito 3x

  // Interatividade FAQ
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const activeHeroVehicle =
    HERO_VEHICLES.find((v) => v.id === selectedHeroVehicleId) ||
    HERO_VEHICLES[0];
  const heroFeePercent = heroPayMode === 'credito3x' ? 4.99 : 0;
  const heroTotalToCharge =
    activeHeroVehicle.price * (1 + heroFeePercent / 100);

  const selectedInstallment =
    INSTALLMENT_SIMULATION[selectedInstallmentIdx] || INSTALLMENT_SIMULATION[0];
  const simBasePrice = 180;
  const simFeeAmount = simBasePrice * (selectedInstallment.taxa / 100);
  const simGrossClient = simBasePrice + simFeeAmount;
  const simPerInstallment = simGrossClient / selectedInstallment.parcelas;

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openSignupModal = (plan?: EmpresaPlan) => {
    if (plan) {
      setSelectedPlan(plan);
    }
    setLeadError('');
    setMobileMenuOpen(false);
    setSignupModalOpen(true);
  };

  const handlePreSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegistering) return;
    setLeadError('');

    const cleanName = leadName.trim();
    const cleanShop = leadShopName.trim();
    const cleanCnpj = leadCnpj.trim();
    const whatsappDigits = leadWhatsapp.replace(/\D/g, '');
    const cleanEmail = leadEmail.trim();
    const cleanUser = normalizeUsername(leadUsername);

    if (cleanName.length < 2) {
      setLeadError('Informe o seu nome completo.');
      return;
    }
    if (cleanShop.length < 2) {
      setLeadError('Informe o nome do seu lava-jato.');
      return;
    }
    if (whatsappDigits.length < 10 || whatsappDigits.length > 11) {
      setLeadError('Informe um WhatsApp válido com DDD (10 ou 11 dígitos).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLeadError('Informe um e-mail válido.');
      return;
    }
    if (cleanUser.length < 3) {
      setLeadError('Defina um usuário de acesso com pelo menos 3 caracteres.');
      return;
    }
    if (leadPassword.trim().length < 6) {
      setLeadError('A senha de acesso deve ter no mínimo 6 caracteres.');
      return;
    }
    if (!acceptedLegal) {
      setLeadError(
        'Para continuar, confirme a leitura dos Termos de Uso e da Política de Privacidade.'
      );
      return;
    }

    // Sem redirecionamento externo enquanto LINK_CHECKOUT_FUTURO estiver vazio
    if (LINK_CHECKOUT_FUTURO) {
      window.location.href = LINK_CHECKOUT_FUTURO;
      return;
    }

    setIsRegistering(true);
    try {
      const result = await registerEmpresa({
        nomeFantasia: cleanShop,
        cnpj: cleanCnpj,
        nomeDono: cleanName,
        email: cleanEmail,
        telefone: leadWhatsapp.trim(),
        plano: selectedPlan,
        username: cleanUser,
        password: leadPassword,
        assinaturaMetodo: 'pix',
      });
      if (!result.ok) {
        setLeadError(
          result.error || 'Não foi possível concluir o cadastro agora.'
        );
        return;
      }

      const planTitle =
        selectedPlan === 'gestao_total'
          ? 'Gestão Total Pro'
          : 'Pátio Organizado';

      setSignupModalOpen(false);
      setPreSignupNotice({ shopName: cleanShop, planTitle });
      setLeadName('');
      setLeadShopName('');
      setLeadCnpj('');
      setLeadWhatsapp('');
      setLeadEmail('');
      setLeadUsername('');
      setLeadPassword('');
      setAcceptedLegal(false);
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <div className="luxury-glow-bg min-h-screen w-full bg-background text-foreground selection:bg-primary/30 selection:text-foreground">
      {/* 1. NAVBAR FLUTUANTE EM GLASSMORPHISM */}
      <header className="bg-surface-glass sticky top-0 z-40 w-full border-b border-border">
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
          {/* Esquerda: Logotipo */}
          <a
            href="#topo"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/40 bg-primary/15 text-primary shadow-[0_0_16px_color-mix(in_oklch,var(--primary)_28%,transparent)]">
              <Droplets className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-extrabold tracking-tight text-foreground">
              LavaFácil
            </span>
          </a>

          {/* Centro: Links suaves de navegação */}
          <nav
            aria-label="Navegação da página"
            className="hidden lg:flex items-center gap-6"
          >
            {[
              { id: 'como-funciona', label: 'Como Funciona' },
              { id: 'perfis', label: 'Perfis' },
              { id: 'funcionalidades', label: 'Funcionalidades' },
              { id: 'planos', label: 'Planos' },
              { id: 'duvidas', label: 'Dúvidas' },
            ].map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => scrollToSection(link.id)}
                className="min-h-[40px] text-sm font-semibold whitespace-nowrap shrink-0 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md px-1"
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Canto Superior Direito: Área de Membros + Cadastrar Lava-Jato */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={onGoToLogin}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-primary/45 bg-primary/10 px-3 text-xs font-bold whitespace-nowrap shrink-0 text-foreground shadow-[0_0_18px_color-mix(in_oklch,var(--primary)_20%,transparent)] transition-all hover:border-primary hover:bg-primary/18 sm:px-3.5 sm:text-sm"
            >
              <Lock className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>Área de Membros</span>
            </button>

            <button
              type="button"
              onClick={() => openSignupModal()}
              className="btn-luxury-primary hidden min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs whitespace-nowrap shrink-0 sm:inline-flex sm:text-sm"
            >
              <span>Cadastrar Lava-Jato</span>
            </button>

            {/* Mobile Hamburger Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileMenuOpen}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:border-primary/40 lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-border bg-surface/95 px-4 py-4 backdrop-blur-xl lg:hidden">
            <div className="flex flex-col gap-1.5">
              {[
                { id: 'como-funciona', label: 'Como Funciona' },
                { id: 'perfis', label: 'Perfis' },
                { id: 'funcionalidades', label: 'Funcionalidades' },
                { id: 'planos', label: 'Planos' },
                { id: 'duvidas', label: 'Dúvidas' },
              ].map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => scrollToSection(link.id)}
                  className="flex min-h-[44px] items-center rounded-xl px-3 text-left text-sm font-semibold text-foreground transition-colors hover:bg-background/60"
                >
                  {link.label}
                </button>
              ))}
              <div className="mt-2 border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() => openSignupModal()}
                  className="btn-luxury-primary flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm"
                >
                  <span>Cadastrar Lava-Jato</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main id="topo">
        {/* 2. HERO SECTION (PRIMEIRA DOBA DE ALTO IMPACTO) */}
        <section className="mx-auto w-full max-w-[1280px] px-4 pt-10 pb-14 sm:px-6 sm:pt-14 sm:pb-20 lg:px-8 lg:pt-16">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10">
            {/* Coluna de Conversão */}
            <div className="lg:col-span-6">
              <p className="inline-flex items-center gap-2 rounded-lg border border-primary/35 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Plataforma SaaS em Nuvem · PC, Tablet e Celular · Dados 100% Isolados
                </span>
              </p>

              <h1 className="font-display mt-5 text-[clamp(2rem,4vw,3.35rem)] leading-[1.08] font-extrabold tracking-tight text-foreground text-balance">
                Pare de perder dinheiro no caderninho. Controle seu Lava-Jato inteiro com precisão.
              </h1>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Cadastre carros pela placa em segundos, organize lavadores com alertas de tempo, tenha uma Frente de Caixa blindada com desconto travado por senha do dono e repasse automático das taxas de cartão.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => openSignupModal()}
                  className="btn-luxury-primary inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl px-6 text-sm whitespace-nowrap sm:text-base"
                >
                  <span>Criar Conta e Testar Agora</span>
                  <ArrowRight className="h-4.5 w-4.5" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('demonstracao')}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-border bg-surface/75 px-5 text-sm font-bold whitespace-nowrap text-foreground backdrop-blur-md transition-colors hover:border-primary/45 hover:bg-surface sm:text-base"
                >
                  <span>Ver o Sistema por Dentro</span>
                </button>
              </div>

              <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 text-foreground/90">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  Setup em 2 minutos
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-foreground/90">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  Perfis para Dono, Caixa e Lavador
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-foreground/90">
                  <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
                  Relatórios em PDF com CNPJ
                </span>
              </p>
            </div>

            {/* Visual de Destaque: Mockup Interativo em Glassmorphism */}
            <div className="lg:col-span-6">
              <div className="luxury-card relative rounded-2xl border-primary/25 p-4 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)] sm:p-5">
                {/* Barra de título do painel simulado */}
                <div className="flex items-center justify-between gap-3 border-b border-border pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/35 bg-primary/15 text-primary">
                      <Car className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-foreground">
                        Pátio Ao Vivo · Painel LavaFácil
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Clique em um veículo para simular o recebimento no Caixa
                      </p>
                    </div>
                  </div>
                  <span className="font-kpi rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-emerald-400">
                    3 carros no pátio
                  </span>
                </div>

                {/* Lista de carros no pátio com placa e cronômetro */}
                <div className="mt-3.5 space-y-2">
                  {HERO_VEHICLES.map((v) => {
                    const selected = v.id === activeHeroVehicle.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedHeroVehicleId(v.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                          selected
                            ? 'border-primary/60 bg-primary/10 shadow-[0_0_20px_color-mix(in_oklch,var(--primary)_14%,transparent)]'
                            : 'border-border bg-background/55 hover:border-primary/30'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-kpi rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-extrabold tracking-wider text-foreground">
                              {v.plate}
                            </span>
                            <span className="truncate text-xs font-semibold text-foreground">
                              {v.model}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-[11px] text-muted-foreground">
                            {v.service} · Lavador: {v.washers}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                v.status === 'Pronto'
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-accent/15 text-accent'
                              }`}
                            >
                              {v.status}
                            </span>
                            <span className="font-kpi inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                              <Clock className="h-3 w-3 text-primary" />
                              {v.elapsed}
                            </span>
                          </div>
                          <p className="font-kpi mt-1 text-sm font-extrabold text-foreground">
                            {formatBrl(v.price)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Frente de Caixa pronta para receber + Resumo líquido do dia */}
                <div className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-background/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                        Frente de Caixa
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-accent">
                        <Lock className="h-3 w-3" />
                        Desconto c/ senha
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-foreground">
                      Receber <span className="font-kpi">{activeHeroVehicle.plate}</span>
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setHeroPayMode('pix')}
                        className={`min-h-[32px] rounded-lg border px-2 text-[11px] font-bold transition-colors ${
                          heroPayMode === 'pix'
                            ? 'border-primary bg-primary text-slate-950'
                            : 'border-border bg-surface text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Pix (0%)
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroPayMode('credito3x')}
                        className={`min-h-[32px] rounded-lg border px-2 text-[11px] font-bold transition-colors ${
                          heroPayMode === 'credito3x'
                            ? 'border-primary bg-primary text-slate-950'
                            : 'border-border bg-surface text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        3x (+4,99%)
                      </button>
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between border-t border-border pt-2">
                      <span className="text-[11px] text-muted-foreground">
                        Cobrar cliente:
                      </span>
                      <span className="font-kpi text-base font-extrabold text-primary">
                        {formatBrl(heroTotalToCharge)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-border bg-background/70 p-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-accent">
                        Resumo Líquido Hoje
                      </span>
                      <p className="font-kpi mt-1 text-2xl font-extrabold text-foreground">
                        R$ 1.492,00
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        18 veículos concluídos · Taxas repassadas
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-border pt-2 text-[11px]">
                      <span className="text-muted-foreground">Comissões equipe</span>
                      <span className="font-kpi font-bold text-emerald-400">
                        R$ 348,00
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. SEÇÃO DOR X SOLUÇÃO */}
        <section
          id="como-funciona"
          className="border-t border-border bg-surface/30 py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Controle Financeiro e Operacional
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl text-balance">
                O que trava o lucro do seu lava-jato — e como o LavaFácil resolve
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
              {PAIN_SOLUTIONS.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.pain}
                    className="luxury-card luxury-card-hover flex flex-col justify-between rounded-2xl p-6"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-bold text-accent">
                          {item.tag}
                        </span>
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                      </div>
                      <h3 className="font-display mt-3 text-lg font-extrabold text-foreground">
                        {item.pain}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {item.solution}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. SEÇÃO HIERARQUIA E PERFIS DE ACESSO */}
        <section id="perfis" className="py-16 sm:py-20">
          <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Perfis e Permissões Reais
                </p>
                <h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl text-balance">
                  Cada função no seu lugar
                </h2>
              </div>
              <p className="max-w-md text-sm text-muted-foreground">
                Separação operacional entre dono, frente de caixa e lavadores com login individual e dados isolados.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
              {PROFILES.map((profile) => {
                const Icon = profile.icon;
                const isAccent = profile.accentTone === 'accent';
                const isEmerald = profile.accentTone === 'emerald';
                return (
                  <article
                    key={profile.title}
                    className={`luxury-card luxury-card-hover flex flex-col justify-between rounded-2xl p-6 ${
                      isAccent ? 'border-accent/40' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-kpi text-xs font-extrabold text-muted-foreground">
                          {profile.index} {profile.highlight}
                        </span>
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                            isAccent
                              ? 'border-accent/40 bg-accent/15 text-accent'
                              : isEmerald
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                              : 'border-primary/40 bg-primary/15 text-primary'
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                      </div>

                      <h3 className="font-display mt-4 text-xl font-extrabold text-foreground">
                        {profile.title}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-muted-foreground">
                        {profile.subtitle}
                      </p>

                      <ul className="mt-5 space-y-2.5 border-t border-border pt-4">
                        {profile.bullets.map((bullet) => (
                          <li
                            key={bullet}
                            className="flex items-start gap-2.5 text-sm text-muted-foreground"
                          >
                            <Check
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                isAccent
                                  ? 'text-accent'
                                  : isEmerald
                                  ? 'text-emerald-400'
                                  : 'text-primary'
                              }`}
                            />
                            <span className="text-foreground/90">{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. BENTO GRID DE FUNCIONALIDADES COMPLETAS (8 CARDS) */}
        <section
          id="funcionalidades"
          className="border-t border-border bg-surface/30 py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Recursos Completos do Sistema
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl text-balance">
                Tudo que seu lava-jato precisa em uma única plataforma
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-6">
              {BENTO_FEATURES.map((feat, idx) => {
                const Icon = feat.icon;
                return (
                  <article
                    key={feat.title}
                    className={`luxury-card luxury-card-hover flex flex-col justify-between rounded-2xl p-6 ${feat.span}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-kpi text-xs font-bold text-primary">
                          0{idx + 1}. {feat.badge}
                        </span>
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background/70 text-primary">
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                      </div>
                      <h3 className="font-display mt-4 text-lg font-extrabold text-foreground">
                        {feat.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {feat.desc}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. DEMONSTRAÇÃO INTERATIVA EM ABAS */}
        <section id="demonstracao" className="py-16 sm:py-20">
          <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Demonstração Interativa
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl text-balance">
                Veja o LavaFácil funcionando por dentro
              </h2>
            </div>

            {/* Seletor de 4 Abas */}
            <div
              role="tablist"
              aria-label="Telas de demonstração do sistema"
              className="mt-8 flex flex-wrap gap-2"
            >
              {(
                [
                  { id: 'patio', label: 'Pátio & Placa Rápida' },
                  { id: 'caixa', label: 'Frente de Caixa & Senha de Desconto' },
                  { id: 'maquininha', label: 'Cartão 1x–12x & Previsão Mês a Mês' },
                  { id: 'pdf', label: 'Relatório PDF com CNPJ' },
                ] as const
              ).map((tab) => {
                const active = activeDemoTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveDemoTab(tab.id)}
                    className={`min-h-[44px] rounded-xl border px-4 text-xs font-bold whitespace-nowrap transition-all sm:text-sm ${
                      active
                        ? 'btn-electric border-primary'
                        : 'border-border bg-surface text-muted-foreground hover:border-primary/40 hover:text-foreground'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Prévia Interativa */}
            <div className="luxury-card mt-5 rounded-2xl p-5 sm:p-7">
              {activeDemoTab === 'patio' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-5">
                    <h3 className="font-display text-xl font-extrabold text-foreground">
                      Cadastro por placa em segundos
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Digite a placa para puxar o histórico do cliente, veículo e serviços frequentes automaticamente.
                    </p>
                    <div>
                      <label
                        htmlFor="demo-plate-input"
                        className="mb-1.5 block text-xs font-semibold text-foreground"
                      >
                        Simular busca por placa
                      </label>
                      <div className="relative">
                        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-primary" />
                        <input
                          id="demo-plate-input"
                          type="text"
                          value={demoPlateQuery}
                          onChange={(e) =>
                            setDemoPlateQuery(e.target.value.toUpperCase())
                          }
                          maxLength={8}
                          className="luxury-input font-kpi min-h-[46px] w-full rounded-xl pr-4 pl-10 text-base font-bold uppercase tracking-wider"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-primary/35 bg-primary/10 p-3.5 text-xs">
                      <p className="font-bold text-primary">
                        Cliente localizado automaticamente
                      </p>
                      <p className="mt-1 font-semibold text-foreground">
                        Placa {demoPlateQuery || 'QWE7G88'} · Jeep Compass Limited
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        Proprietário: Marcos Oliveira · 6ª lavagem na loja
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5 lg:col-span-7">
                    <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                      <span>Fila do Pátio em Tempo Real</span>
                      <span className="font-kpi text-primary">
                        Atualização instantânea
                      </span>
                    </div>
                    {HERO_VEHICLES.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/65 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-kpi rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-extrabold text-foreground">
                              {item.plate}
                            </span>
                            <span className="truncate text-sm font-bold text-foreground">
                              {item.model}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {item.service} · Lavador: {item.washers}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${
                              item.status === 'Pronto'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'bg-accent/15 text-accent'
                            }`}
                          >
                            {item.status}
                          </span>
                          <p className="font-kpi mt-1 text-sm font-extrabold text-foreground">
                            {formatBrl(item.price)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeDemoTab === 'caixa' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-6">
                    <h3 className="font-display text-xl font-extrabold text-foreground">
                      Desconto liberado somente com senha do dono
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      O perfil Caixa não pode reduzir preços por conta própria. Ao solicitar desconto, o sistema exige usuário e senha de um Administrador ativo da loja.
                    </p>

                    <div className="rounded-xl border border-border bg-background/65 p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-foreground">
                            Status da trava de desconto
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {demoDiscountUnlocked
                              ? 'Autorizado por Carlos (Administrador)'
                              : 'Bloqueado — valor fixo do serviço'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDemoDiscountUnlocked((prev) => !prev)
                          }
                          className={`min-h-[38px] rounded-xl px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
                            demoDiscountUnlocked
                              ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                              : 'btn-electric'
                          }`}
                        >
                          {demoDiscountUnlocked
                            ? 'Travar Novamente'
                            : 'Simular Autorização Admin'}
                        </button>
                      </div>

                      {demoDiscountUnlocked && (
                        <div className="mt-3 border-t border-border pt-3">
                          <label className="mb-1 block text-xs font-semibold text-foreground">
                            Desconto autorizado (R$)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={demoDiscountValue}
                            onChange={(e) =>
                              setDemoDiscountValue(
                                Math.max(0, Math.min(60, Number(e.target.value) || 0))
                              )
                            }
                            className="luxury-input font-kpi min-h-[40px] w-full rounded-xl px-3 text-sm font-bold"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-border bg-background/70 p-5 lg:col-span-6">
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <div>
                        <span className="font-kpi text-sm font-extrabold text-foreground">
                          ABC1D23 · Honda Civic Touring
                        </span>
                        <p className="text-xs text-muted-foreground">
                          Lavagem Completa + Cera · Caixa: Patrícia
                        </p>
                      </div>
                      <span className="rounded-md bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-400">
                        Pronto p/ Receber
                      </span>
                    </div>

                    <div className="mt-4 space-y-2.5 text-sm">
                      <div className="flex justify-between text-muted-foreground">
                        <span>Valor original do serviço</span>
                        <span className="font-kpi font-bold text-foreground">
                          R$ 95,00
                        </span>
                      </div>
                      <div className="flex justify-between text-muted-foreground">
                        <span>Desconto autorizado</span>
                        <span className="font-kpi font-bold text-accent">
                          - {formatBrl(demoDiscountUnlocked ? demoDiscountValue : 0)}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between border-t border-border pt-3">
                        <span className="font-bold text-foreground">
                          Total a receber no Caixa
                        </span>
                        <span className="font-kpi text-2xl font-extrabold text-primary">
                          {formatBrl(
                            95 - (demoDiscountUnlocked ? demoDiscountValue : 0)
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeDemoTab === 'maquininha' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-6">
                    <h3 className="font-display text-xl font-extrabold text-foreground">
                      Repasse automático no cartão (Débito e 1x–12x)
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Selecione a modalidade abaixo para ver como o sistema preserva os R$ 180,00 líquidos do seu serviço e distribui a previsão mês a mês.
                    </p>

                    <div className="grid grid-cols-3 gap-2">
                      {INSTALLMENT_SIMULATION.map((opt, idx) => {
                        const selected = idx === selectedInstallmentIdx;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setSelectedInstallmentIdx(idx)}
                            className={`min-h-[44px] rounded-xl border px-2 text-xs font-bold transition-colors ${
                              selected
                                ? 'border-primary bg-primary text-slate-950'
                                : 'border-border bg-background/60 text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {opt.label} ({opt.taxa.toFixed(2).replace('.', ',')}%)
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-border bg-background/70 p-3.5 text-center">
                      <div>
                        <span className="block text-[11px] text-muted-foreground">
                          Seu Líquido
                        </span>
                        <strong className="font-kpi text-base text-emerald-400">
                          {formatBrl(simBasePrice)}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[11px] text-muted-foreground">
                          Acréscimo Maquininha
                        </span>
                        <strong className="font-kpi text-base text-accent">
                          + {formatBrl(simFeeAmount)}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[11px] text-muted-foreground">
                          Valor no Cartão
                        </span>
                        <strong className="font-kpi text-base text-primary">
                          {formatBrl(simGrossClient)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-border bg-background/70 p-5 lg:col-span-6">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-accent">
                        Previsão Mês a Mês
                      </span>
                      <span className="font-kpi text-xs font-bold text-foreground">
                        {selectedInstallment.parcelas}x de {formatBrl(simPerInstallment)}
                      </span>
                    </div>
                    <div className="mt-4 space-y-2.5">
                      {[
                        { mes: 'Dezembro', valor: 'R$ 14.280,00', pct: '88%' },
                        { mes: 'Janeiro', valor: 'R$ 6.420,00', pct: '54%' },
                        { mes: 'Fevereiro', valor: 'R$ 3.890,00', pct: '36%' },
                        { mes: 'Março', valor: 'R$ 2.150,00', pct: '22%' },
                      ].map((row) => (
                        <div key={row.mes} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold text-foreground">
                              {row.mes}
                            </span>
                            <span className="font-kpi font-bold text-primary">
                              {row.valor}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                              style={{ width: row.pct }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeDemoTab === 'pdf' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-5">
                    <h3 className="font-display text-xl font-extrabold text-foreground">
                      Fechamento executivo em PDF com seu CNPJ
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Gere relatórios limpos por período (Hoje, Semana, Mês ou Anual) com identificação da empresa, lucro líquido real, comissões da equipe e despesas para prestar contas ou enviar ao contador.
                    </p>
                    <ul className="space-y-2 text-sm text-foreground/90">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                        <span>Cabeçalho oficial com Nome Fantasia e CNPJ</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                        <span>Totais separados por Pix, Dinheiro e Cartão</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                        <span>Comissões apuradas por lavador</span>
                      </li>
                    </ul>
                  </div>

                  <div className="rounded-xl border border-border bg-white p-5 text-slate-900 shadow-lg lg:col-span-7">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                      <div>
                        <p className="font-display text-base font-extrabold text-slate-950">
                          ESTÉTICA AUTOMOTIVA BRILHO LTDA
                        </p>
                        <p className="font-kpi text-xs text-slate-600">
                          CNPJ: 38.412.905/0001-44 · Fechamento Mensal
                        </p>
                      </div>
                      <span className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white">
                        RELATÓRIO PDF
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <div className="rounded-lg bg-slate-100 p-2.5">
                        <span className="block text-[10px] font-semibold text-slate-500">
                          Entradas Líquidas
                        </span>
                        <strong className="font-kpi text-sm text-slate-900">
                          R$ 18.420,00
                        </strong>
                      </div>
                      <div className="rounded-lg bg-slate-100 p-2.5">
                        <span className="block text-[10px] font-semibold text-slate-500">
                          Despesas + Comissões
                        </span>
                        <strong className="font-kpi text-sm text-rose-700">
                          R$ 5.140,00
                        </strong>
                      </div>
                      <div className="rounded-lg bg-emerald-50 p-2.5">
                        <span className="block text-[10px] font-semibold text-emerald-700">
                          Lucro Real
                        </span>
                        <strong className="font-kpi text-sm text-emerald-800">
                          R$ 13.280,00
                        </strong>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-slate-200 pt-2.5 text-xs text-slate-600">
                      <div className="flex justify-between py-1">
                        <span>Lavagens concluídas no período</span>
                        <strong className="font-kpi text-slate-900">214 carros</strong>
                      </div>
                      <div className="flex justify-between py-1">
                        <span>Ticket médio líquido</span>
                        <strong className="font-kpi text-slate-900">R$ 86,07</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 7. PLANOS E PREÇOS (COM DESTAQUE DOURADO PRO) */}
        <section
          id="planos"
          className="border-t border-border bg-surface/30 py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-[1120px] px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-accent">
                Planos Transparentes
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl text-balance">
                Escolha o plano ideal para o momento do seu lava-jato
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Sem fidelidade. Comece hoje e evolua de plano quando quiser.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
              {/* Plano Pátio Organizado */}
              <article className="luxury-card flex flex-col justify-between rounded-2xl p-6 sm:p-8">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-primary">
                    Essencial para Operação
                  </span>
                  <h3 className="font-display mt-2 text-2xl font-extrabold text-foreground">
                    Plano Pátio Organizado
                  </h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    Ideal para organizar o pátio, caixa e equipe.
                  </p>

                  <div className="mt-5 flex items-baseline gap-1.5 border-b border-border pb-5">
                    <span className="font-kpi text-4xl font-extrabold text-foreground">
                      R$ 49,90
                    </span>
                    <span className="text-sm font-medium text-muted-foreground">
                      /mês
                    </span>
                  </div>

                  <ul className="mt-5 space-y-3 text-sm">
                    {[
                      'Acesso em nuvem (PC, tablet e celular)',
                      'Cadastro ilimitado de placas e múltiplos serviços',
                      'Alertas com cronômetro ao vivo e recados para lavadores',
                      'Comissões automáticas da equipe',
                      'Perfil Frente de Caixa com senha de desconto do dono',
                      'Financeiro simples de entradas do dia e mês',
                    ].map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2.5 text-foreground/90"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => openSignupModal('patio_organizado')}
                  className="btn-electric mt-8 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm"
                >
                  <span>Começar com Pátio Organizado</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </article>

              {/* Plano Gestão Total Pro */}
              <article className="luxury-card relative flex flex-col justify-between rounded-2xl border-accent/65 p-6 shadow-[0_0_40px_-10px_color-mix(in_oklch,var(--accent)_28%,transparent)] sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent">
                      <Crown className="h-3.5 w-3.5" />
                      Gestão Completa
                    </span>
                    <span className="rounded-lg bg-accent px-3 py-1 text-xs font-extrabold text-slate-950">
                      Mais Escolhido
                    </span>
                  </div>

                  <h3 className="font-display mt-2 text-2xl font-extrabold text-foreground">
                    Plano Gestão Total Pro
                  </h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    Controle financeiro e operacional completo.
                  </p>

                  <div className="mt-5 flex items-baseline gap-1.5 border-b border-border pb-5">
                    <span className="font-kpi text-4xl font-extrabold text-accent">
                      R$ 79,90
                    </span>
                    <span className="text-sm font-medium text-muted-foreground">
                      /mês
                    </span>
                  </div>

                  <ul className="mt-5 space-y-3 text-sm">
                    {[
                      'Tudo do plano Pátio Organizado incluído',
                      'Taxas de maquininha (Débito e Crédito 1x a 12x) com acréscimo automático',
                      'Financeiro Completo com despesas e lucro líquido real',
                      'Previsão de recebimentos mês a mês no cartão',
                      'Controle de Estoque inteligente com alertas de reposição',
                      'Relatórios Profissionais em PDF com CNPJ da empresa',
                    ].map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2.5 text-foreground"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => openSignupModal('gestao_total')}
                  className="btn-luxury-primary mt-8 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm"
                >
                  <span>Começar com Gestão Total Pro</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </article>
            </div>
          </div>
        </section>

        {/* 8. FAQ INTERATIVO (ACORDEÃO) */}
        <section id="duvidas" className="py-16 sm:py-20">
          <div className="mx-auto w-full max-w-[920px] px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Perguntas Frequentes
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl text-balance">
                Dúvidas comuns antes de começar
              </h2>
            </div>

            <div className="mt-9 space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.q}
                    className="luxury-card overflow-hidden rounded-2xl transition-colors"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setOpenFaqIndex((prev) => (prev === idx ? null : idx))
                      }
                      className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    >
                      <span className="font-display text-sm font-bold text-foreground sm:text-base">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-primary transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-border px-5 pt-3 pb-4 text-sm leading-relaxed text-muted-foreground">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 9. CTA FINAL DE FECHAMENTO */}
        <section className="px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8">
          <div className="luxury-card relative mx-auto max-w-[1120px] overflow-hidden rounded-2xl border-primary/35 p-7 text-center sm:p-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_60%_at_20%_0%,color-mix(in_oklch,var(--primary)_18%,transparent),transparent),radial-gradient(ellipse_55%_55%_at_80%_100%,color-mix(in_oklch,var(--accent)_16%,transparent),transparent)]"
            />
            <div className="relative z-10 mx-auto max-w-2xl">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl text-balance">
                Pronto para profissionalizar seu lava-jato?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Crie sua conta agora em menos de 2 minutos e tenha pátio, Frente de Caixa blindada, comissões e financeiro real na palma da mão.
              </p>

              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => openSignupModal('gestao_total')}
                  className="btn-luxury-primary inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-6 text-sm whitespace-nowrap sm:w-auto sm:text-base"
                >
                  <span>Cadastrar Meu Lava-Jato</span>
                  <ArrowRight className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-6 text-sm font-bold whitespace-nowrap text-foreground transition-colors hover:bg-primary/20 sm:w-auto"
                >
                  <UserCheck className="h-4 w-4 text-primary" />
                  <span>Acessar Área de Membros</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* RODAPÉ LIMPO */}
      <footer className="border-t border-border bg-surface/40">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Droplets className="h-4 w-4 text-primary" />
            <span className="font-display font-bold text-foreground">
              {OPERATOR_LEGAL_INFO.brandPlatformFull}
            </span>
            <span>· Gestão Inteligente para Lava-Jatos</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => scrollToSection('planos')}
              className="hover:text-foreground"
            >
              Planos
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('duvidas')}
              className="hover:text-foreground"
            >
              Dúvidas
            </button>
            <button
              type="button"
              onClick={onGoToLogin}
              className="font-semibold text-primary hover:underline"
            >
              Área de Membros
            </button>
            <a
              href={APP_ROUTES.PRIVACY}
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate(APP_ROUTES.PRIVACY);
                }
              }}
              className="hover:text-foreground hover:underline"
            >
              Privacidade
            </a>
            <a
              href={APP_ROUTES.TERMS}
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate(APP_ROUTES.TERMS);
                }
              }}
              className="hover:text-foreground hover:underline"
            >
              Termos de Uso
            </a>
            <a
              href={buildSupportWhatsAppUrl(
                'Olá! Gostaria de tirar uma dúvida sobre o LavaFácil SaaS.'
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-500 hover:underline dark:text-emerald-400"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Suporte WhatsApp</span>
            </a>
          </div>

          <p>
            © 2026 {OPERATOR_LEGAL_INFO.nomeFantasia} · {OPERATOR_LEGAL_INFO.brandPlatformFull}.
          </p>
        </div>
      </footer>

      {/* AVISO LOCAL DE PRÉ-CADASTRO RECEBIDO */}
      {preSignupNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 left-4 z-50 mx-auto flex max-w-md items-start justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-surface-glass px-4 py-3.5 text-sm text-foreground shadow-[0_20px_50px_-12px_rgba(0,0,0,0.8)] sm:top-20 sm:bottom-auto sm:left-auto"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-display text-sm font-bold text-foreground">
                Pré-cadastro registrado!
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Recebemos os dados de{' '}
                <strong className="text-foreground">
                  {preSignupNotice.shopName}
                </strong>{' '}
                no plano{' '}
                <strong className="text-accent">
                  {preSignupNotice.planTitle}
                </strong>
                .
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPreSignupNotice(null)}
            aria-label="Fechar aviso de pré-cadastro"
            className="shrink-0 rounded-lg p-1 text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* MODAL POPUP "CADASTRE SEU LAVA-JATO" */}
      <BottomSheet
        open={signupModalOpen}
        onClose={() => setSignupModalOpen(false)}
        title="Cadastre seu lava-jato"
        subtitle="7 dias grátis para testar na prática. Sem fidelidade."
      >
        <form onSubmit={handlePreSignupSubmit} className="space-y-4">
          {leadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-3 text-xs font-medium text-rose-200 sm:text-sm"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{leadError}</span>
            </div>
          )}

          {/* Seletor de Plano */}
          <div>
            <span className="mb-2 block text-xs font-semibold text-foreground">
              Escolha seu plano *
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSelectedPlan('patio_organizado')}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  selectedPlan === 'patio_organizado'
                    ? 'border-primary/70 bg-primary/12 shadow-[0_0_20px_color-mix(in_oklch,var(--primary)_20%,transparent)]'
                    : 'border-border bg-background/60 hover:border-primary/40 hover:bg-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-extrabold text-foreground">
                    Pátio Organizado
                  </span>
                  {selectedPlan === 'patio_organizado' && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                  )}
                </div>
                <p className="font-kpi mt-1 text-base font-extrabold text-primary">
                  R$ 49,90
                  <span className="text-xs font-medium text-muted-foreground">
                    /mês
                  </span>
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedPlan('gestao_total')}
                className={`rounded-xl border p-3.5 text-left transition-all ${
                  selectedPlan === 'gestao_total'
                    ? 'border-accent/75 bg-accent/14 shadow-[0_0_22px_color-mix(in_oklch,var(--accent)_24%,transparent)]'
                    : 'border-border bg-background/60 hover:border-accent/45 hover:bg-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display flex items-center gap-1.5 text-sm font-extrabold text-foreground">
                    <Crown className="h-3.5 w-3.5 text-accent" />
                    <span>Gestão Total Pro</span>
                  </span>
                  {selectedPlan === 'gestao_total' && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
                  )}
                </div>
                <p className="font-kpi mt-1 text-base font-extrabold text-accent">
                  R$ 79,90
                  <span className="text-xs font-medium text-muted-foreground">
                    /mês
                  </span>
                </p>
              </button>
            </div>
          </div>

          {/* Campos do Formulário */}
          <div>
            <label
              htmlFor="lead-name"
              className="mb-1.5 block text-xs font-semibold text-foreground"
            >
              Seu nome *
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="lead-name"
                type="text"
                required
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                placeholder="Ex: Carlos Alberto Souza"
                className="luxury-input min-h-[46px] w-full rounded-xl pr-3 pl-10 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="lead-shop"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                Nome do lava-jato *
              </label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="lead-shop"
                  type="text"
                  required
                  value={leadShopName}
                  onChange={(e) => setLeadShopName(e.target.value)}
                  placeholder="Ex: Estética Automotiva Brilho"
                  className="luxury-input min-h-[46px] w-full rounded-xl pr-3 pl-10 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="lead-cnpj"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                CNPJ (opcional)
              </label>
              <input
                id="lead-cnpj"
                type="text"
                value={leadCnpj}
                onChange={(e) => setLeadCnpj(e.target.value)}
                placeholder="00.000.000/0001-00"
                className="luxury-input font-kpi min-h-[46px] w-full rounded-xl px-3.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="lead-whatsapp"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                WhatsApp (DDD + número) *
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="lead-whatsapp"
                  type="tel"
                  required
                  value={leadWhatsapp}
                  onChange={(e) =>
                    setLeadWhatsapp(formatPhoneMask(e.target.value))
                  }
                  placeholder="(61) 99999-9999"
                  className="luxury-input font-kpi min-h-[46px] w-full rounded-xl pr-3 pl-10 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="lead-email"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                Seu e-mail *
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="lead-email"
                  type="email"
                  required
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="contato@seulavajato.com.br"
                  className="luxury-input min-h-[46px] w-full rounded-xl pr-3 pl-10 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="lead-username"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                Usuário de acesso *
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="lead-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={leadUsername}
                  onChange={(e) =>
                    setLeadUsername(normalizeUsername(e.target.value))
                  }
                  placeholder="Ex: autolava"
                  className="luxury-input font-kpi min-h-[46px] w-full rounded-xl pr-3 pl-10 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="lead-password"
                className="mb-1.5 block text-xs font-semibold text-foreground"
              >
                Senha de acesso *
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="lead-password"
                  type={showLeadPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={leadPassword}
                  onChange={(e) => setLeadPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="luxury-input min-h-[46px] w-full rounded-xl pr-10 pl-10 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowLeadPassword((prev) => !prev)}
                  aria-label={
                    showLeadPassword ? 'Ocultar senha' : 'Mostrar senha'
                  }
                  className="absolute top-1/2 right-1 flex min-h-[38px] min-w-[38px] -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
                >
                  {showLeadPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-background/60 p-3 text-xs leading-relaxed text-muted-foreground">
            <input
              type="checkbox"
              checked={acceptedLegal}
              onChange={(e) => setAcceptedLegal(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-primary"
            />
            <span>
              Li e concordo com os{' '}
              <a
                href={APP_ROUTES.TERMS}
                onClick={(e) => {
                  if (onNavigate) {
                    e.preventDefault();
                    setSignupModalOpen(false);
                    onNavigate(APP_ROUTES.TERMS);
                  }
                }}
                className="font-semibold text-sky-700 hover:underline dark:text-primary"
              >
                Termos de Uso
              </a>{' '}
              e a{' '}
              <a
                href={APP_ROUTES.PRIVACY}
                onClick={(e) => {
                  if (onNavigate) {
                    e.preventDefault();
                    setSignupModalOpen(false);
                    onNavigate(APP_ROUTES.PRIVACY);
                  }
                }}
                className="font-semibold text-sky-700 hover:underline dark:text-primary"
              >
                Política de Privacidade (LGPD)
              </a>
              .
            </span>
          </label>

          <button
            type="submit"
            disabled={isRegistering}
            className="btn-luxury-primary flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>
              {isRegistering ? 'Criando conta...' : 'Cadastrar meu Lava-Jato'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
