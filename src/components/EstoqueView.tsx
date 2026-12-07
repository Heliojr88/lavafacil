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
  const { state, isAdmin, desktopView, adjustInventory, addInventoryItem, showToast } =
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

  const isWide = desktopView === 'wide';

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
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Estoque de Produtos
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Controle simples de materiais de trabalho
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNewProductOpen(true)}
          className="flex min-h-[46px] items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white transition-colors hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
        >
          <Plus className="h-4 w-4" />
          <span>Novo Produto</span>
        </button>
      </div>

      {/* Low stock alert banner */}
      {lowStockItems.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="text-sm">
            <p className="font-bold">
              {lowStockItems.length}{' '}
              {lowStockItems.length === 1
                ? 'produto está acabando'
                : 'produtos estão acabando'}
            </p>
            <p className="mt-0.5 text-amber-800 dark:text-amber-300">
              {lowStockItems.map((i) => i.name).join(' · ')}
            </p>
          </div>
        </div>
      )}

      {/* Inventory grid */}
      <div
        className={`grid gap-3 ${
          isWide ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'
        }`}
      >
        {state.inventory.map((item) => {
          const isLow = item.quantity <= item.minQuantity;

          return (
            <article
              key={item.id}
              className={`flex flex-col justify-between gap-4 rounded-2xl border bg-white p-4 dark:bg-slate-900 ${
                isLow
                  ? 'border-amber-300 dark:border-amber-700'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                    <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">
                      {item.name}
                    </h3>
                  </div>

                  {isLow ? (
                    <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Estoque baixo (mín. {item.minQuantity})</span>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Alerta abaixo de {item.minQuantity} {item.unit}
                    </p>
                  )}
                </div>

                <div className="shrink-0 text-right">
                  <span
                    className={`font-mono-num text-2xl font-bold ${
                      isLow
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {item.quantity}
                  </span>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {item.unit}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={item.quantity <= 0}
                  onClick={() => adjustInventory(item.id, -1)}
                  className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  <Minus className="h-4 w-4" />
                  <span>Usar 1</span>
                </button>

                <button
                  type="button"
                  onClick={() => openRestock(item)}
                  className="flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 text-sm font-bold text-white transition-colors hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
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
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Quantidade comprada ({restockItem?.unit})
            </label>
            <input
              type="number"
              min={1}
              required
              autoFocus
              value={restockQty}
              onChange={(e) => setRestockQty(e.target.value)}
              className="font-mono-num w-full min-h-[50px] rounded-xl border border-slate-300 bg-white px-4 text-xl font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {isAdmin && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Quanto custou? (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={restockCost}
                    onChange={(e) => setRestockCost(e.target.value)}
                    placeholder="Opcional"
                    className="font-mono-num w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Forma de pagto
                  </label>
                  <select
                    value={restockPayMethod}
                    onChange={(e) =>
                      setRestockPayMethod(e.target.value as PaymentMethod)
                    }
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="Pix">Pix</option>
                    <option value="Dinheiro">Dinheiro</option>
                    <option value="Cartão">Cartão</option>
                  </select>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Se informar o custo, o gasto já entra automaticamente no Financeiro.
              </p>
            </>
          )}

          <button
            type="submit"
            className="flex min-h-[52px] w-full items-center justify-center rounded-xl bg-emerald-600 px-5 text-base font-bold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950"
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
            <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Nome do produto *
            </label>
            <input
              type="text"
              required
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex: Silicone para painel"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Unidade
              </label>
              <select
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value as InventoryUnit)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="litros">Litros</option>
                <option value="frascos">Frascos</option>
                <option value="unidades">Unidades</option>
                <option value="kg">Kg</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Quantidade inicial
              </label>
              <input
                type="number"
                min={0}
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                className="font-mono-num w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Avisar quando chegar em
              </label>
              <input
                type="number"
                min={0}
                value={newMin}
                onChange={(e) => setNewMin(e.target.value)}
                className="font-mono-num w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {isAdmin && (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Valor pago (opcional)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  placeholder="R$ 0,00"
                  className="font-mono-num w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            className="flex min-h-[52px] w-full items-center justify-center rounded-xl bg-sky-600 px-5 text-base font-bold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
          >
            Salvar no Estoque
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
