import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { InventoryItem, ShopSettings, Transaction } from '../types/lavafacil';
import { formatCurrencyBRL, formatPhoneDisplay, formatPlateDisplay } from '../data/fipeCatalog';

export interface PdfReportInput {
  shopSettings: ShopSettings;
  companyAddressLines: string[];
  companyContactLine: string;
  reportTitle: string;
  periodLabel: string;
  issuedAtLabel: string;
  includeBlocks: {
    financeiro: boolean;
    servicos: boolean;
    comissoes: boolean;
    pagamentos: boolean;
    clientes: boolean;
    estoque: boolean;
  };
  financialSummary: {
    gross: number;
    fees: number;
    net: number;
    expenses: number;
    balance: number;
  };
  servicesReport: {
    count: number;
    totalSales: number;
    ticketMedio: number;
    ranking: { name: string; qty: number; total: number }[];
  };
  commissionsReport: {
    rows: {
      staffId: string;
      name: string;
      carsCount: number;
      totalCommission: number;
      paidCommission: number;
      pendingCommission: number;
    }[];
    totals: {
      carsCount: number;
      totalCommission: number;
      paidCommission: number;
      pendingCommission: number;
    };
  };
  paymentReport: {
    label: string;
    count: number;
    gross: number;
    fee: number;
    net: number;
    parceladoCount: number;
  }[];
  customerRetention: {
    recurrent: {
      customer: { id: string; name: string; phone: string };
      plate: string;
      totalWashes: number;
      lastVisitIso: string | null;
    }[];
    inactive30Plus: {
      customer: { id: string; name: string; phone: string };
      daysSince: number | null;
      lastVisitIso: string | null;
    }[];
  };
  inventoryReport: {
    productExpenses: Transaction[];
    totalProductSpent: number;
    lowStockItems: InventoryItem[];
    allItems: InventoryItem[];
    totalItemsCount: number;
  };
}

function pdfSafeText(text: string): string {
  return text.replace(/[\u00A0\u202F]/g, ' ');
}

function money(value: number): string {
  return pdfSafeText(formatCurrencyBRL(value));
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const internal = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return internal.lastAutoTable?.finalY ?? fallbackY;
}

export function generateRelatorioPdf(data: PdfReportInput): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 14;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 18) {
      doc.addPage();
      y = 16;
    }
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafeText(title.toUpperCase()), marginX, y);
    y += 2;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 5;
  };

  // ==========================================================
  // 1. CABECALHO INSTITUCIONAL DA LAVA-JATO
  // ==========================================================
  const leftMaxW = 104;
  const rightBoxW = 72;
  const rightBoxX = pageWidth - marginX - rightBoxW;
  let leftY = y;

  // Nome da empresa
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  const shopName = pdfSafeText(data.shopSettings.name?.trim() || 'LavaFácil');
  const nameLines = doc.splitTextToSize(shopName, leftMaxW) as string[];
  doc.text(nameLines, marginX, leftY + 4);
  leftY += nameLines.length * 5.5 + 2.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  if (data.shopSettings.cnpj?.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.text(pdfSafeText(`CNPJ: ${data.shopSettings.cnpj.trim()}`), marginX, leftY);
    doc.setFont('helvetica', 'normal');
    leftY += 4;
  }

  for (const addrLine of data.companyAddressLines) {
    const wrapped = doc.splitTextToSize(pdfSafeText(addrLine), leftMaxW) as string[];
    doc.text(wrapped, marginX, leftY);
    leftY += wrapped.length * 3.8;
  }

  if (data.companyContactLine) {
    const wrappedContact = doc.splitTextToSize(
      pdfSafeText(data.companyContactLine),
      leftMaxW
    ) as string[];
    doc.text(wrappedContact, marginX, leftY);
    leftY += wrappedContact.length * 3.8;
  }

  // Bloco direito: Titulo, Periodo e Emissao
  const titleLines = doc.splitTextToSize(
    pdfSafeText(data.reportTitle.toUpperCase()),
    rightBoxW - 6
  ) as string[];
  const periodLines = doc.splitTextToSize(
    pdfSafeText(data.periodLabel),
    rightBoxW - 6
  ) as string[];
  const rightBoxH = Math.max(
    22,
    6 + titleLines.length * 4 + periodLines.length * 3.8 + 6
  );

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(rightBoxX, y - 1, rightBoxW, rightBoxH, 2, 2, 'FD');

  let rightY = y + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161);
  doc.text(titleLines, rightBoxX + rightBoxW - 3, rightY, { align: 'right' });
  rightY += titleLines.length * 4 + 1;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(periodLines, rightBoxX + rightBoxW - 3, rightY, { align: 'right' });
  rightY += periodLines.length * 3.8 + 0.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    pdfSafeText(`Emitido em: ${data.issuedAtLabel}`),
    rightBoxX + rightBoxW - 3,
    rightY,
    { align: 'right' }
  );

  y = Math.max(leftY, y + rightBoxH) + 3;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  // ==========================================================
  // 2. BLOCO 1: RESUMO FINANCEIRO
  // ==========================================================
  if (data.includeBlocks.financeiro) {
    drawSectionTitle('1. Resumo Financeiro');

    const cardGap = 2.5;
    const cardW = (contentWidth - cardGap * 4) / 5;
    const cardH = 16;

    const kpis: {
      label: string;
      value: string;
      highlight?: boolean;
      negative?: boolean;
      positive?: boolean;
    }[] = [
      {
        label: 'Faturamento Bruto',
        value: money(data.financialSummary.gross),
      },
      {
        label: 'Taxas Maquininha',
        value: `- ${money(data.financialSummary.fees)}`,
        negative: true,
      },
      {
        label: 'Faturamento Líquido',
        value: money(data.financialSummary.net),
      },
      {
        label: 'Total de Gastos',
        value: `- ${money(data.financialSummary.expenses)}`,
        negative: true,
      },
      {
        label: 'Saldo Final',
        value: money(data.financialSummary.balance),
        highlight: true,
        positive: data.financialSummary.balance >= 0,
        negative: data.financialSummary.balance < 0,
      },
    ];

    ensureSpace(cardH + 5);
    kpis.forEach((kpi, idx) => {
      const cx = marginX + idx * (cardW + cardGap);
      if (kpi.highlight) {
        doc.setFillColor(kpi.positive ? 236 : 254, kpi.positive ? 253 : 242, kpi.positive ? 245 : 242);
        doc.setDrawColor(kpi.positive ? 110 : 252, kpi.positive ? 231 : 165, kpi.positive ? 183 : 165);
      } else {
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
      }
      doc.setLineWidth(0.3);
      doc.roundedRect(cx, y, cardW, cardH, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text(pdfSafeText(kpi.label), cx + 2.5, y + 5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      if (kpi.negative) {
        doc.setTextColor(190, 18, 60);
      } else if (kpi.positive) {
        doc.setTextColor(4, 120, 87);
      } else {
        doc.setTextColor(15, 23, 42);
      }
      doc.text(kpi.value, cx + 2.5, y + 12);
    });

    y += cardH + 8;
  }

  // ==========================================================
  // 3. BLOCO 2: CARROS LAVADOS E SERVICOS
  // ==========================================================
  if (data.includeBlocks.servicos) {
    drawSectionTitle('2. Carros Lavados e Serviços');

    const boxGap = 4;
    const boxW = (contentWidth - boxGap) / 2;
    const boxH = 14;
    ensureSpace(boxH + 6);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, y, boxW, boxH, 1.5, 1.5, 'FD');
    doc.roundedRect(marginX + boxW + boxGap, y, boxW, boxH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Total de Veículos Atendidos', marginX + 3, y + 5);
    doc.text('Ticket Médio por Veículo', marginX + boxW + boxGap + 3, y + 5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(String(data.servicesReport.count), marginX + 3, y + 11.2);
    doc.setTextColor(3, 105, 161);
    doc.text(
      money(data.servicesReport.ticketMedio),
      marginX + boxW + boxGap + 3,
      y + 11.2
    );

    y += boxH + 4;

    if (data.servicesReport.ranking.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Nenhuma lavagem concluída no período selecionado.', marginX, y + 3);
      y += 9;
    } else {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX },
        head: [['Serviço', 'Quantidade', 'Faturamento']],
        body: data.servicesReport.ranking.map((s) => [
          pdfSafeText(s.name),
          String(s.qty),
          money(s.total),
        ]),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8.5,
          cellPadding: 2.5,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [51, 65, 85],
          fontStyle: 'bold',
        },
        columnStyles: {
          1: { halign: 'right', cellWidth: 28 },
          2: { halign: 'right', cellWidth: 40, fontStyle: 'bold' },
        },
      });
      y = getLastTableY(doc, y) + 8;
    }
  }

  // ==========================================================
  // 4. BLOCO 3: COMISSOES POR FUNCIONARIO
  // ==========================================================
  if (data.includeBlocks.comissoes) {
    drawSectionTitle('3. Comissões por Funcionário');

    if (data.commissionsReport.rows.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'Nenhuma comissão registrada para funcionários neste período.',
        marginX,
        y + 3
      );
      y += 9;
    } else {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX },
        head: [['Lavador / Funcionário', 'Carros', 'Comissão Gerada', 'Já Pago', 'Pendente']],
        body: data.commissionsReport.rows.map((r) => [
          pdfSafeText(r.name),
          String(r.carsCount),
          money(r.totalCommission),
          money(r.paidCommission),
          money(r.pendingCommission),
        ]),
        foot: [
          [
            'Total',
            String(data.commissionsReport.totals.carsCount),
            money(data.commissionsReport.totals.totalCommission),
            money(data.commissionsReport.totals.paidCommission),
            money(data.commissionsReport.totals.pendingCommission),
          ],
        ],
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8.5,
          cellPadding: 2.5,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [51, 65, 85],
          fontStyle: 'bold',
        },
        footStyles: {
          fillColor: [248, 250, 252],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
        },
        columnStyles: {
          1: { halign: 'right', cellWidth: 20 },
          2: { halign: 'right', cellWidth: 34, fontStyle: 'bold' },
          3: { halign: 'right', cellWidth: 32, textColor: [4, 120, 87] },
          4: { halign: 'right', cellWidth: 32, textColor: [180, 83, 9] },
        },
      });
      y = getLastTableY(doc, y) + 8;
    }
  }

  // ==========================================================
  // 5. BLOCO 4: MEIOS DE PAGAMENTO E TAXAS
  // ==========================================================
  if (data.includeBlocks.pagamentos) {
    drawSectionTitle('4. Meios de Pagamento e Taxas');

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      head: [['Meio de Pagamento', 'Qtd', 'Valor Bruto', 'Taxas Descontadas', 'Valor Líquido']],
      body: data.paymentReport.map((row) => [
        pdfSafeText(
          row.parceladoCount > 0
            ? `${row.label} (${row.parceladoCount} parcelado${row.parceladoCount > 1 ? 's' : ''})`
            : row.label
        ),
        String(row.count),
        money(row.gross),
        row.fee > 0 ? `- ${money(row.fee)}` : money(0),
        money(row.net),
      ]),
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 2.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [51, 65, 85],
        fontStyle: 'bold',
      },
      columnStyles: {
        1: { halign: 'right', cellWidth: 18 },
        2: { halign: 'right', cellWidth: 32 },
        3: { halign: 'right', cellWidth: 36, textColor: [190, 18, 60] },
        4: { halign: 'right', cellWidth: 34, fontStyle: 'bold' },
      },
    });
    y = getLastTableY(doc, y) + 8;
  }

  // ==========================================================
  // 6. BLOCO 5: CLIENTES RECORRENTES (quando ativo)
  // ==========================================================
  if (data.includeBlocks.clientes) {
    drawSectionTitle('5. Clientes Recorrentes e Sem Retorno (+30 dias)');

    const recurrentRows = data.customerRetention.recurrent.slice(0, 12).map((item) => [
      pdfSafeText(item.customer.name),
      item.plate ? formatPlateDisplay(item.plate) : '-',
      `${item.totalWashes}x`,
      item.lastVisitIso
        ? new Date(item.lastVisitIso).toLocaleDateString('pt-BR')
        : '-',
    ]);

    if (recurrentRows.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Clientes recorrentes (2+ lavagens): 0 · Sem retorno (+30 dias): ${data.customerRetention.inactive30Plus.length}`,
        marginX,
        y + 3
      );
      y += 9;
    } else {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX },
        head: [['Cliente Recorrente', 'Placa', 'Lavagens', 'Última Visita']],
        body: recurrentRows,
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8.5,
          cellPadding: 2.3,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [51, 65, 85],
          fontStyle: 'bold',
        },
        columnStyles: {
          1: { cellWidth: 28 },
          2: { halign: 'right', cellWidth: 24, fontStyle: 'bold' },
          3: { halign: 'right', cellWidth: 30 },
        },
      });
      y = getLastTableY(doc, y) + 4;

      if (data.customerRetention.inactive30Plus.length > 0) {
        ensureSpace(10);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(180, 83, 9);
        const namesList = data.customerRetention.inactive30Plus
          .slice(0, 6)
          .map(
            (i) =>
              `${i.customer.name} (${i.daysSince ?? 30}d${
                i.customer.phone ? ` · ${formatPhoneDisplay(i.customer.phone)}` : ''
              })`
          )
          .join(', ');
        const wrapped = doc.splitTextToSize(
          pdfSafeText(
            `Sem retorno há +30 dias (${data.customerRetention.inactive30Plus.length}): ${namesList}`
          ),
          contentWidth
        ) as string[];
        doc.text(wrapped, marginX, y + 2);
        y += wrapped.length * 4 + 5;
      } else {
        y += 4;
      }
    }
  }

  // ==========================================================
  // 7. BLOCO 6: ESTOQUE E ALERTAS DE ESTOQUE BAIXO
  // ==========================================================
  if (data.includeBlocks.estoque) {
    drawSectionTitle('6. Estoque e Alertas');

    ensureSpace(14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(
      pdfSafeText(
        `Produtos cadastrados: ${data.inventoryReport.totalItemsCount}  ·  Itens em estoque baixo: ${data.inventoryReport.lowStockItems.length}  ·  Gastos com produtos no período: ${money(data.inventoryReport.totalProductSpent)}`
      ),
      marginX,
      y + 2
    );
    y += 6;

    const stockRows = data.inventoryReport.allItems.map((item) => {
      const isLow = item.quantity <= item.minQuantity;
      return [
        pdfSafeText(item.name),
        `${item.quantity} ${item.unit}`,
        `${item.minQuantity} ${item.unit}`,
        isLow ? 'ESTOQUE BAIXO' : 'Normal',
      ];
    });

    if (stockRows.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX },
        head: [['Produto / Insumo', 'Qtd Atual', 'Mínimo', 'Situação']],
        body: stockRows,
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8.5,
          cellPadding: 2.3,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [51, 65, 85],
          fontStyle: 'bold',
        },
        columnStyles: {
          1: { halign: 'right', cellWidth: 28 },
          2: { halign: 'right', cellWidth: 28 },
          3: { halign: 'center', cellWidth: 34, fontStyle: 'bold' },
        },
        didParseCell: (hookData) => {
          if (hookData.section === 'body' && hookData.column.index === 3) {
            const val = String(hookData.cell.raw || '');
            if (val === 'ESTOQUE BAIXO') {
              hookData.cell.styles.textColor = [190, 18, 60];
              hookData.cell.styles.fillColor = [255, 241, 242];
            } else {
              hookData.cell.styles.textColor = [4, 120, 87];
            }
          }
        },
      });
      y = getLastTableY(doc, y) + 6;
    }
  }

  // ==========================================================
  // RODAPE EM TODAS AS PAGINAS
  // ==========================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfSafeText(`LavaFácil · ${shopName}`),
      marginX,
      pageHeight - 8.5
    );
    doc.text(
      `Página ${p} de ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8.5,
      { align: 'right' }
    );
  }

  doc.save('relatorio-lavafacil.pdf');
}
