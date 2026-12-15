export const OPERATOR_LEGAL_INFO = {
  brandPlatform: 'LavaFácil',
  brandPlatformFull: 'LavaFácil SaaS',
  razaoSocial: 'H. G. DE L. JUNIOR & L. L. R. DOS S. LIMA LTDA',
  nomeFantasia: 'ARCO E FLECHA DIGITAL',
  cnpj: '59.242.686/0001-70',
  tipoEstabelecimento: 'Matriz',
  naturezaJuridica: '206-2 - Sociedade Empresária Limitada',
  enderecoCompleto:
    'ST SETOR LESTE Q 28 LT 20, S/N, CASA 01 — Gama — Brasília/DF — CEP 72.460-280',
  enderecoLogradouro: 'ST SETOR LESTE Q 28 LT 20, S/N, CASA 01',
  enderecoBairro: 'Gama',
  enderecoCidadeUf: 'Brasília/DF',
  enderecoCep: '72.460-280',
  emailOficial: 'CONTATO@ARCOEFLECHA.DIGITAL',
  telefoneOficial: '(61) 9117-3156',
  responsavelNome: 'Hélio Gomes de Lima Júnior',
  responsavelEmail: 'hjdf1988@gmail.com',
  responsavelTelefoneDisplay: '(61) 99116-9226',
  supportWhatsappDigits: '5561991169226',
  commercialWhatsappDigits: '5561991173156',
  foroComarca: 'Brasília/DF',
  lastUpdatedLabel: '10 de dezembro de 2026',
} as const;

export function buildSupportWhatsAppUrl(message: string): string {
  return `https://api.whatsapp.com/send?phone=${
    OPERATOR_LEGAL_INFO.supportWhatsappDigits
  }&text=${encodeURIComponent(message)}`;
}

export function buildCommercialWhatsAppUrl(message: string): string {
  return `https://api.whatsapp.com/send?phone=${
    OPERATOR_LEGAL_INFO.commercialWhatsappDigits
  }&text=${encodeURIComponent(message)}`;
}
