import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { Prisma } from '@medrishi/db';
import { generateUuidV7, roundMoney } from '@medrishi/shared';
import { PrismaService } from '../prisma/prisma.module.js';

export interface JournalLineInput {
  accountCode: string;
  debit: number;
  credit: number;
}

@Injectable()
export class AccountingService {
  constructor(private readonly prisma: PrismaService) {}

  async postJournalEntry(
    tx: Prisma.TransactionClient,
    params: {
      organizationId: string;
      branchId?: string | null;
      referenceType: string;
      referenceId: string;
      description: string;
      actorUserId: string;
      lines: JournalLineInput[];
    },
  ): Promise<string> {
    const filtered = params.lines.filter((l) => roundMoney(l.debit) > 0 || roundMoney(l.credit) > 0);
    const totalDebit = roundMoney(filtered.reduce((s, l) => s + l.debit, 0));
    const totalCredit = roundMoney(filtered.reduce((s, l) => s + l.credit, 0));

    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new InternalServerErrorException({
        code: 'UNBALANCED_JOURNAL_ENTRY',
        message: `Unbalanced accounting entry (${totalDebit} Dr vs ${totalCredit} Cr)`,
      });
    }

    const accounts = await tx.accountingAccount.findMany({
      where: {
        organizationId: params.organizationId,
        code: { in: Array.from(new Set(filtered.map((l) => l.accountCode))) },
      },
    });
    const accountByCode = new Map(accounts.map((a) => [a.code, a.id]));

    const entryId = generateUuidV7();
    await tx.journalEntry.create({
      data: {
        id: entryId,
        organizationId: params.organizationId,
        branchId: params.branchId ?? null,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        description: params.description,
        actorUserId: params.actorUserId,
      },
    });

    await tx.journalLine.createMany({
      data: filtered.map((line) => {
        const accountId = accountByCode.get(line.accountCode);
        if (!accountId) {
          throw new InternalServerErrorException(`Missing chart of accounts code: ${line.accountCode}`);
        }
        return {
          id: generateUuidV7(),
          organizationId: params.organizationId,
          journalEntryId: entryId,
          accountId,
          debit: roundMoney(line.debit),
          credit: roundMoney(line.credit),
        };
      }),
    });

    return entryId;
  }

  async getTrialBalance(organizationId: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const accounts = await tx.accountingAccount.findMany({
        where: { organizationId },
        include: { journalLines: { select: { debit: true, credit: true } } },
        orderBy: { code: 'asc' },
      });

      const rows = accounts.map((acc) => {
        const totalDebit = roundMoney(acc.journalLines.reduce((s, l) => s + Number(l.debit), 0));
        const totalCredit = roundMoney(acc.journalLines.reduce((s, l) => s + Number(l.credit), 0));
        return {
          code: acc.code,
          name: acc.name,
          accountType: acc.accountType,
          totalDebit,
          totalCredit,
          netBalance: roundMoney(totalDebit - totalCredit),
        };
      });

      return {
        rows,
        totals: {
          debit: roundMoney(rows.reduce((s, r) => s + r.totalDebit, 0)),
          credit: roundMoney(rows.reduce((s, r) => s + r.totalCredit, 0)),
        },
      };
    });
  }

  async getFinancialStatements(organizationId: string) {
    const tb = await this.getTrialBalance(organizationId);
    const byType = (types: string[]) => tb.rows.filter((r) => types.includes(r.accountType));

    const revenueRows = byType(['REVENUE', 'INCOME']).map((r) => ({
      code: r.code,
      name: r.name,
      amount: roundMoney(r.totalCredit - r.totalDebit),
    }));
    const expenseRows = byType(['EXPENSE', 'COGS']).map((r) => ({
      code: r.code,
      name: r.name,
      amount: roundMoney(r.totalDebit - r.totalCredit),
    }));
    const assetRows = byType(['ASSET']).map((r) => ({
      code: r.code,
      name: r.name,
      amount: roundMoney(r.totalDebit - r.totalCredit),
    }));
    const liabilityRows = byType(['LIABILITY']).map((r) => ({
      code: r.code,
      name: r.name,
      amount: roundMoney(r.totalCredit - r.totalDebit),
    }));
    const equityRows = byType(['EQUITY']).map((r) => ({
      code: r.code,
      name: r.name,
      amount: roundMoney(r.totalCredit - r.totalDebit),
    }));

    const totalRevenue = roundMoney(revenueRows.reduce((s, r) => s + r.amount, 0));
    const totalExpenses = roundMoney(expenseRows.reduce((s, r) => s + r.amount, 0));
    const netProfit = roundMoney(totalRevenue - totalExpenses);

    const totalAssets = roundMoney(assetRows.reduce((s, r) => s + r.amount, 0));
    const totalLiabilities = roundMoney(liabilityRows.reduce((s, r) => s + r.amount, 0));
    const totalEquityBeforeProfit = roundMoney(equityRows.reduce((s, r) => s + r.amount, 0));
    const totalLiabilitiesAndEquity = roundMoney(totalLiabilities + totalEquityBeforeProfit + netProfit);

    return {
      profitAndLoss: {
        revenue: revenueRows,
        expenses: expenseRows,
        totalRevenue,
        totalExpenses,
        netProfit,
      },
      balanceSheet: {
        assets: assetRows,
        liabilities: liabilityRows,
        equity: equityRows,
        retainedCurrentProfit: netProfit,
        totalAssets,
        totalLiabilities,
        totalEquity: roundMoney(totalEquityBeforeProfit + netProfit),
        totalLiabilitiesAndEquity,
        balanced: Math.abs(totalAssets - totalLiabilitiesAndEquity) < 0.05,
      },
    };
  }

  async listJournalEntries(organizationId: string, limit = 50) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const entries = await tx.journalEntry.findMany({
        where: { organizationId },
        include: {
          lines: { include: { account: { select: { code: true, name: true } } } },
        },
        orderBy: { entryDate: 'desc' },
        take: limit,
      });
      return entries.map((e) => ({
        id: e.id,
        entryDate: e.entryDate.toISOString(),
        referenceType: e.referenceType,
        referenceId: e.referenceId,
        description: e.description,
        lines: e.lines.map((l) => ({
          accountCode: l.account.code,
          accountName: l.account.name,
          debit: Number(l.debit),
          credit: Number(l.credit),
        })),
      }));
    });
  }

  async getGstSummary(organizationId: string, branchId?: string | null) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const items = await tx.salesInvoiceItem.findMany({
        where: {
          organizationId,
          ...(branchId ? { invoice: { branchId } } : {}),
        },
      });

      const byHsnAndRate = new Map<
        string,
        {
          hsnCode: string;
          gstRate: number;
          taxableValue: number;
          cgstAmount: number;
          sgstAmount: number;
          igstAmount: number;
          totalInvoiceValue: number;
        }
      >();

      for (const item of items) {
        const rate = Number(item.gstRate);
        const key = `${item.hsnCode}__${rate}`;
        const existing = byHsnAndRate.get(key) ?? {
          hsnCode: item.hsnCode,
          gstRate: rate,
          taxableValue: 0,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          totalInvoiceValue: 0,
        };
        existing.taxableValue = roundMoney(existing.taxableValue + Number(item.taxableValue));
        existing.cgstAmount = roundMoney(existing.cgstAmount + Number(item.cgstAmount));
        existing.sgstAmount = roundMoney(existing.sgstAmount + Number(item.sgstAmount));
        existing.igstAmount = roundMoney(existing.igstAmount + Number(item.igstAmount));
        existing.totalInvoiceValue = roundMoney(existing.totalInvoiceValue + Number(item.lineTotal));
        byHsnAndRate.set(key, existing);
      }

      const grnItems = await tx.grnItem.findMany({
        where: {
          organizationId,
          ...(branchId ? { grn: { branchId } } : {}),
        },
      });
      const inputTaxCredit = roundMoney(grnItems.reduce((s, i) => s + Number(i.gstAmount), 0));
      const hsnRows = Array.from(byHsnAndRate.values());
      const outputTaxTotal = roundMoney(
        hsnRows.reduce((s, r) => s + r.cgstAmount + r.sgstAmount + r.igstAmount, 0),
      );

      return {
        hsnSummary: hsnRows,
        gstr3bSummary: {
          outwardTaxableSupplies: roundMoney(hsnRows.reduce((s, r) => s + r.taxableValue, 0)),
          outputTaxTotal,
          eligibleInputTaxCredit: inputTaxCredit,
          netGstPayable: roundMoney(outputTaxTotal - inputTaxCredit),
        },
      };
    });
  }

  async listStatutoryRegisters(
    organizationId: string,
    params: { branchId?: string | null; type?: 'SCHEDULE_H1' | 'SCHEDULE_X' | 'NDPS' },
  ) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      return tx.statutoryRegisterEntry.findMany({
        where: {
          organizationId,
          ...(params.branchId ? { branchId: params.branchId } : {}),
          ...(params.type ? { registerType: params.type } : {}),
        },
        orderBy: [{ entryDate: 'desc' }, { serialNo: 'desc' }],
        take: 200,
      });
    });
  }
}
