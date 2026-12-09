import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Minus,
  Package,
  Plus,
} from 'lucide-react';
import { useLavaFacil } from '../context/LavaFacilContext';
import { InventoryItem, InventoryUnit, PaymentMethod } from '../types/lavafacil';
import { BottomSheet } from './BottomSheet';

export function EstoqueView() {
  const { state, isAdmin, adjustInventory, addInventoryItem, showToast } =
    useLavaFacil();

  const [restockItem, setRestockItem] = useState<InventoryItem | null>(null);
  const [restockQty, setRestockQty] = useState('5');
  const [restockCost, setRestockCost] = useState('');
  const [restockPayMethod, setRestockPayMethod] = useState<PaymentMethod>('Pix');

  const [newProductOpen, setNewProductOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState<InventoryUnit>('litros');
  const [newQty, setNewQty] = useState('5');
  const [newMin, setNewMin] = useState('2');
  const [newCost, setNewCost] = useState('');

  const lowStockItems = useMemo(
    () => state.inventory.filter((item) => item.quantity <= item.minQuantity),
    [state.inventory]
  );

  if (!isAdmin) return null;

  const openRestock = (item: InventoryItem) => {
    setRestockItem(item);
    setRestockQty('5');
    setRestockCost(item.lastCost ? String(item.lastCost) : '');
    setRestockPayMethod('Pix');
  };

  const handleConfirmRestock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockItem) return;
    const qty = Math.max(1, Number(restockQty) || 0);
    const cost = Number(restockCost.replace(',', '.')) || 0;
    adjustInventory(restockItem.id, qty, cost, restockPayMethod);
    setRestockItem(null);
  };

  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      showToast('Informe o nome do produto.', 'warning');
      return;
    }
    addInventoryItem({
      name: newName,
      unit: newUnit,
      quantity: Math.max(0, Number(newQty) || 0),
      minQuantity: Math.max(0, Number(newMin) || 1),
      initialCost: Number(newCost.replace(',', '.')) || 0,
      paymentMethod: 'Pix',
    });
    setNewName('');
    setNewQty('5');
    setNewMin('2');
    setNewCost('');
    setNewProductOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
            Estoque de Produtos
          </h2>
          <p className="text-sm text-muted-foreground">
            Controle simples de materiais de trabalho
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNewProductOpen(true)}
          className="btn-electric flex min-h-[46px] items-center gap-1.5 rounded-xl px-4 text-sm whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Novo Produto</span>
        </button>
      </div>

      {/* Low stock alert banner */}
      {lowStockItems.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-accent/40 bg-accent/12 p-4 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-accent" />
          <div className="text-sm">
            <p className="font-bold">
              {lowStockItems.length}{' '}
              {lowStockItems.length === 1
                ? 'produto está acabando'
                : 'produtos estão acabando'}
            </p>
            <p className="mt-0.5 text-amber-800 dark:text-amber-300/90">
              {lowStockItems.map((i) => i.name).join(' · ')}
            </p>
          </div>
        </div>
      )}

      {/* Inventory grid */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {state.inventory.map((item) => {
          const isLow = item.quantity <= item.minQuantity;

          return (
            <article
              key={item.id}
              className={`luxury-card luxury-card-hover flex flex-col justify-between gap-4 rounded-2xl p-4 ${
                isLow ? 'border-accent/45' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 shrink-0 text-sky-700 dark:text-primary" />
                    <h3 className="truncate text-base font-bold text-foreground">
                      {item.name}
                    </h3>
                  </div>

                  {isLow ? (
                    <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:text-accent">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Estoque baixo (mín. {item.minQuantity})</span>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Alerta abaixo de {item.minQuantity} {item.unit}
                    </p>
                  )}
                </div>

                <div className="shrink-0 text-right">
                  <span
                    className={`font-kpi text-2xl font-bold ${
                      isLow
                        ? 'text-amber-700 dark:text-accent'
                        : 'text-foreground'
                    }`}
                  >
                    {item.quantity}
                  </span>
                  <p className="text-xs font-medium text-muted-foreground">
                    {item.unit}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={item.quantity <= 0}
                  onClick={() => adjustInventory(item.id, -1)}
                  className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-background/60 px-3 text-sm font-bold text-foreground transition-colors hover:border-primary/40 disabled:opacity-40 whitespace-nowrap"
                >
                  <Minus className="h-4 w-4" />
                  <span>Usar 1</span>
                </button>

                <button
                  type="button"
                  onClick={() => openRestock(item)}
                  className="btn-electric flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  <span>Comprar / Repor</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Restock Sheet */}
      <BottomSheet
        open={Boolean(restockItem)}
        onClose={() => setRestockItem(null)}
        title={`Repor: ${restockItem?.name || ''}`}
        subtitle={`Atual: ${restockItem?.quantity ?? 0} ${restockItem?.unit ?? ''}`}
      >
        <form onSubmit={handleConfirmRestock} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              Quantidade comprada ({restockItem?.unit})
            </label>
            <input
              type="number"
              min={1}
              required
              autoFocus
              value={restockQty}
              onChange={(e) => setRestockQty(e.target.value)}
              className="luxury-input font-kpi w-full min-h-[50px] rounded-xl px-4 text-xl font-bold"
            />
          </div>

          {isAdmin && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-foreground">
                    Quanto custou? (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={restockCost}
                    onChange={(e) => setRestockCost(e.target.value)}
                    placeholder="Opcional"
                    className="luxury-input font-kpi w-full min-h-[48px] rounded-xl px-3.5 text-base font-bold"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-foreground">
                    Forma de pagto
                  </label>
                  <select
                    value={restockPayMethod}
                    onChange={(e) =>
                      setRestockPayMethod(e.target.value as PaymentMethod)
                    }
                    className="luxury-input w-full min-h-[48px] rounded-xl px-3 text-sm font-semibold"
                  >
                    <option value="Pix">Pix</option>
                    <option value="Dinheiro">Dinheiro</option>
                    <option value="Cartão">Cartão</option>
                  </select>
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                Se informar o custo, o gasto já entra automaticamente no Financeiro.
              </p>
            </>
          )}

          <button
            type="submit"
            className="btn-luxury-primary flex min-h-[52px] w-full items-center justify-center rounded-xl px-5 text-base"
          >
            Confirmar Reposição
          </button>
        </form>
      </BottomSheet>

      {/* New Product Sheet */}
      <BottomSheet
        open={newProductOpen}
        onClose={() => setNewProductOpen(false)}
        title="Cadastrar Novo Produto"
        subtitle="Adicione materiais de limpeza ou acessórios ao estoque"
      >
        <form onSubmit={handleAddProduct} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-foreground">
              Nome do produto *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex: Silicone para painel"
              className="luxury-input w-full min-h-[48px] rounded-xl px-4 text-base"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Unidade
              </label>
              <select
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value as InventoryUnit)}
                className="luxury-input w-full min-h-[48px] rounded-xl px-3 text-sm font-semibold"
              >
                <option value="litros">Litros</option>
                <option value="frascos">Frascos</option>
                <option value="unidades">Unidades</option>
                <option value="kg">Kg</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Quantidade inicial
              </label>
              <input
                type="number"
                min={0}
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                className="luxury-input font-kpi w-full min-h-[48px] rounded-xl px-4 text-base font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-foreground">
                Avisar quando chegar em
              </label>
              <input
                type="number"
                min={0}
                value={newMin}
                onChange={(e) => setNewMin(e.target.value)}
                className="luxury-input font-kpi w-full min-h-[48px] rounded-xl px-4 text-base font-bold"
              />
            </div>

            {isAdmin && (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-foreground">
                  Valor pago (opcional)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  placeholder="R$ 0,00"
                  className="luxury-input font-kpi w-full min-h-[48px] rounded-xl px-4 text-base font-bold"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            className="btn-electric flex min-h-[52px] w-full items-center justify-center rounded-xl px-5 text-base"
          >
            Salvar no Estoque
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
