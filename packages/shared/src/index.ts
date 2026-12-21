export type LedgerType = 'expense' | 'income' | 'transfer';
export interface LedgerEntry {
  id: string;
  type: LedgerType;
  amountMinor: number;
  currency: string;
  categoryId: string;
  note: string;
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
}
export interface ApiError { code: string; message: string; requestId?: string }
