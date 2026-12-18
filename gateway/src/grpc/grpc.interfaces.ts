import { CallOptions, Metadata } from '@grpc/grpc-js';
import { Observable } from 'rxjs';

export interface CustomerResponse {
  id: number; name: string; email: string; mobile: string;
  city: string; state: string; status: string; createdAt: string;
}

export interface AccountResponse {
  id: number; customerId: number; accountNumber: string;
  accountType: string; balance: number; status: string; createdAt: string;
}

export interface TransferResponse {
  id: number; idempotencyKey: string; fromAccountId: number; toAccountId: number;
  amount: number; status: string; remarks: string; failureReason: string;
  initiatedBy: string; createdAt: string; updatedAt: string;
}

export interface StatementEntry {
  transferId: number; date: string; type: string; amount: number;
  counterpartyAccountId: number; remarks: string; status: string;
}

export interface StatementResponse {
  data: StatementEntry[]; total: number; page: number; limit: number;
  format: string; fileName: string; fileContentBase64: string; contentType: string;
}

export interface SearchHit extends CustomerResponse {}

export interface CustomerGrpcService {
  createCustomer(data: unknown, metadata?: Metadata, options?: CallOptions): Observable<CustomerResponse>;
  findCustomers(data: unknown, metadata?: Metadata, options?: CallOptions): Observable<{ data: CustomerResponse[]; total: number; page: number; limit: number }>;
}

export interface AccountGrpcService {
  createAccount(data: unknown, metadata?: Metadata, options?: CallOptions): Observable<AccountResponse>;
}

export interface TransferGrpcService {
  createTransfer(data: unknown, metadata?: Metadata, options?: CallOptions): Observable<TransferResponse>;
  getTransfer(data: unknown, metadata?: Metadata, options?: CallOptions): Observable<TransferResponse>;
}

export interface StatementGrpcService {
  getStatement(data: unknown, metadata?: Metadata, options?: CallOptions): Observable<StatementResponse>;
}

export interface SearchGrpcService {
  searchCustomers(data: unknown, metadata?: Metadata, options?: CallOptions): Observable<{ data: SearchHit[]; tookMs: number }>;
}
