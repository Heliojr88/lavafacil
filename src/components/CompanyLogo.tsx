import React, { useEffect, useId, useRef, useState } from 'react';
import { Droplets, ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';
import {
  estimateDataUrlSizeKb,
  isValidLogoDataUrl,
  processCompanyLogoFile,
} from '../utils/logoProcessor';

interface CompanyLogoProps {
  logoDataUrl?: string | null;
  companyName?: string | null;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'header' | 'document' | 'preview';
  className?: string;
}

export function CompanyLogo({
  logoDataUrl,
  companyName,
  size = 'md',
  variant = 'header',
  className = '',
}: CompanyLogoProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [logoDataUrl]);

  const validLogo =
    !hasError && isValidLogoDataUrl(logoDataUrl) ? logoDataUrl!.trim() : '';
  const altText = companyName?.trim()
    ? `Logo de ${companyName.trim()}`
    : 'Emblema do sistema';

  const sizeClasses =
    size === 'sm'
      ? 'h-8 max-w-[92px] min-w-[32px]'
      : size === 'lg'
        ? 'h-14 max-w-[168px] min-w-[56px]'
        : 'h-9 max-w-[124px] min-w-[36px]';

  const iconSizeClasses =
    size === 'sm'
      ? 'h-8 w-8'
      : size === 'lg'
        ? 'h-14 w-14'
        : 'h-9 w-9';

  if (validLogo) {
    const surfaceClasses =
      variant === 'document'
        ? 'border border-slate-200 bg-white px-1.5 py-1'
        : variant === 'preview'
          ? 'border border-border bg-white/90 px-2 py-1.5 dark:bg-slate-900/75'
          : 'border border-border/80 bg-white/85 px-1.5 py-1 shadow-xs dark:border-white/12 dark:bg-slate-900/80';

    return (
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl ${sizeClasses} ${surfaceClasses} ${className}`}
      >
        <img
          src={validLogo}
          alt={altText}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className="h-full w-auto max-w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl border ${
        variant === 'document'
          ? 'border-sky-200 bg-sky-50 text-sky-700'
          : 'border-primary/40 bg-primary/15 text-primary shadow-[0_0_16px_color-mix(in_oklch,var(--primary)_25%,transparent)]'
      } ${iconSizeClasses} ${className}`}
    >
      <Droplets
        className={
          size === 'lg' ? 'h-6 w-6' : size === 'sm' ? 'h-4 w-4' : 'h-4.5 w-4.5'
        }
      />
    </div>
  );
}

interface CompanyLogoUploadFieldProps {
  value?: string;
  companyName?: string;
  onChange: (nextLogoDataUrl: string) => void;
  label?: string;
  disabled?: boolean;
}

export function CompanyLogoUploadField({
  value,
  companyName,
  onChange,
  label = 'Logo da empresa (opcional)',
  disabled = false,
}: CompanyLogoUploadFieldProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [metaText, setMetaText] = useState('');

  const hasLogo = isValidLogoDataUrl(value);
  const sizeKb = hasLogo ? estimateDataUrlSizeKb(value) : 0;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setProcessing(true);
    try {
      const processed = await processCompanyLogoFile(file);
      onChange(processed.dataUrl);
      setMetaText(
        `${processed.width}×${processed.height}px · ${processed.formatLabel} · ${processed.sizeKb} KB`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível processar a imagem selecionada.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleRemove = () => {
    setErrorMsg('');
    setMetaText('');
    onChange('');
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-border bg-background/55 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-xs font-bold text-foreground"
        >
          {label}
        </label>
        {hasLogo && (
          <span className="font-kpi tabular-nums text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            {metaText || `Otimizada (${sizeKb} KB)`}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <CompanyLogo
            logoDataUrl={value}
            companyName={companyName}
            size="lg"
            variant="preview"
          />
          <div className="min-w-0 space-y-0.5 sm:hidden">
            <p className="text-xs font-semibold text-foreground">
              {hasLogo ? 'Logo configurada' : 'Sem logo personalizada'}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {hasLogo
                ? 'Exibida no topo, relatórios e recibos.'
                : 'Usando emblema padrão do sistema.'}
            </p>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            <strong className="text-foreground">Formato ideal:</strong> PNG ou
            WebP com fundo transparente, proporção quadrada (1:1) ou horizontal
            (até 3:1). Redimensionamos e comprimimos automaticamente no navegador.
          </p>

          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept="image/png,image/webp,image/jpeg,image/jpg,image/svg+xml"
            disabled={disabled || processing}
            onChange={(e) => {
              void handleFileChange(e);
            }}
            className="sr-only"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || processing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/12 px-3.5 text-xs font-bold text-sky-800 transition-colors hover:bg-primary/20 disabled:opacity-60 dark:text-primary"
            >
              {processing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : hasLogo ? (
                <Upload className="h-3.5 w-3.5" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              <span>
                {processing
                  ? 'Otimizando...'
                  : hasLogo
                    ? 'Trocar logo'
                    : 'Enviar logo'}
              </span>
            </button>

            {hasLogo && (
              <button
                type="button"
                disabled={disabled || processing}
                onClick={handleRemove}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-500/18 disabled:opacity-60 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remover</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
        >
          {errorMsg}
        </p>
      )}
    </div>
  );
}
