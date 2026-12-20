const FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function isValidFirestoreId(value?: string | null): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return (
    trimmed.length >= 1 &&
    trimmed.length <= 128 &&
    FIRESTORE_ID_REGEX.test(trimmed)
  );
}

export function sanitizeFirestoreId(value?: string | null): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return isValidFirestoreId(trimmed) ? trimmed : undefined;
}

export function buildNormalizedOrderServiceAndNotes(params: {
  serviceNames?: string[];
  rawServiceType?: string;
  existingNotes?: string;
}): { serviceType: string; notes: string | undefined } {
  const cleanFromArray = (params.serviceNames || [])
    .map((name) => name.trim())
    .filter(Boolean);

  const cleanParts =
    cleanFromArray.length > 0
      ? cleanFromArray
      : (params.rawServiceType || '')
          .split('+')
          .map((part) => part.trim())
          .filter(Boolean);

  const fullLabel = cleanParts.join(' + ') || 'Lavagem Simples';
  const cleanNotes = (params.existingNotes || '').trim();

  if (fullLabel.length <= 200) {
    return {
      serviceType: fullLabel,
      notes: cleanNotes ? cleanNotes.slice(0, 400) : undefined,
    };
  }

  let summarized = '';
  if (cleanParts.length <= 1) {
    summarized = `${fullLabel.slice(0, 197).trimEnd()}...`;
  } else {
    const kept: string[] = [];
    for (let i = 0; i < cleanParts.length; i++) {
      const remaining = cleanParts.length - (i + 1);
      const suffix =
        remaining > 0
          ? ` + ${remaining} serviço${remaining === 1 ? '' : 's'}`
          : '';
      const candidate = `${[...kept, cleanParts[i]].join(' + ')}${suffix}`;
      if (candidate.length <= 200) {
        kept.push(cleanParts[i]);
      } else {
        break;
      }
    }

    if (kept.length === 0) {
      const remaining = cleanParts.length - 1;
      const suffix = ` + ${remaining} serviço${remaining === 1 ? '' : 's'}`;
      const headBudget = Math.max(10, 200 - suffix.length - 3);
      summarized = `${cleanParts[0].slice(0, headBudget).trimEnd()}...${suffix}`;
    } else {
      const remaining = cleanParts.length - kept.length;
      summarized =
        remaining > 0
          ? `${kept.join(' + ')} + ${remaining} serviço${remaining === 1 ? '' : 's'}`
          : kept.join(' + ');
    }
  }

  const detailPrefix = cleanNotes
    ? `${cleanNotes} | Serviços: ${fullLabel}`
    : `Serviços: ${fullLabel}`;

  return {
    serviceType: summarized.slice(0, 200),
    notes: detailPrefix.slice(0, 400),
  };
}

export function translateOrderWriteError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('permission') ||
    lower.includes('insufficient') ||
    lower.includes('permission-denied')
  ) {
    return 'Não foi possível gravar a OS na nuvem por permissão ou regra de validação. Verifique se seu perfil está ativo, com a senha trocada e a assinatura da empresa em dia.';
  }
  if (
    lower.includes('offline') ||
    lower.includes('network') ||
    lower.includes('unavailable') ||
    lower.includes('failed to fetch')
  ) {
    return 'Sem conexão estável com o servidor para salvar a OS. Verifique a internet e tente novamente.';
  }
  if (lower.includes('unauthenticated') || lower.includes('auth')) {
    return 'Sua sessão expirou. Faça login novamente para lançar atendimentos.';
  }
  return 'Não foi possível salvar a ordem de serviço na nuvem. Tente novamente.';
}

export type OrderStatusLike = {
  status?: string;
  plate?: string;
  empresaId?: string;
  createdAt?: string;
};

export function isOrderActive(order?: OrderStatusLike | null): boolean {
  if (!order?.status) return false;
  return (
    order.status === 'Aguardando' ||
    order.status === 'Lavando' ||
    order.status === 'Pronto'
  );
}

export function isOrderTerminal(order?: OrderStatusLike | null): boolean {
  if (!order?.status) return false;
  return (
    order.status === 'Concluído' ||
    order.status === 'Cancelado' ||
    order.status === 'Estornado'
  );
}

export function findActiveOrderByPlate<T extends OrderStatusLike>(
  orders: T[],
  plate: string | undefined | null,
  empresaId?: string | null
): T | undefined {
  const cleanPlate = String(plate || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!cleanPlate) return undefined;

  return orders.find((order) => {
    if (!isOrderActive(order)) return false;
    if (empresaId && order.empresaId && order.empresaId !== empresaId) {
      return false;
    }
    const orderPlate = String(order.plate || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    return orderPlate === cleanPlate;
  });
}

export function formatOrderDateTimeBR(iso?: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} · ${hh}:${min}`;
}

