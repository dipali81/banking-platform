import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import PDFDocument from 'pdfkit';
import { Brackets, Repository } from 'typeorm';
import { Transfer } from '../entities/transfer.entity';
import { endOfDay, startOfDay } from '../common/date-range.util';
import { GetStatementDto } from './dto/statement.dto';

export interface StatementEntry {
  transferId: number;
  date: string;
  type: 'CREDIT' | 'DEBIT';
  amount: number;
  counterpartyAccountId: number;
  remarks: string;
  status: string;
}

@Injectable()
export class StatementsService {
  constructor(@InjectRepository(Transfer) private readonly transfers: Repository<Transfer>) {}

  async getStatement(dto: GetStatementDto): Promise<{
    data: StatementEntry[];
    total: number;
    page: number;
    limit: number;
    format: string;
    fileName: string;
    fileContentBase64: string;
    contentType: string;
  }> {
    const page = Number(dto.page) || 1;
    const limit = Number(dto.limit) || 20;
    const type = dto.type || 'ALL';

    const qb = this.transfers
      .createQueryBuilder('t')
      .where(
        new Brackets((q) => {
          if (type === 'DEBIT') {
            q.where('t.fromAccountId = :accountId', { accountId: dto.accountId });
          } else if (type === 'CREDIT') {
            q.where('t.toAccountId = :accountId', { accountId: dto.accountId });
          } else {
            q.where('t.fromAccountId = :accountId', { accountId: dto.accountId }).orWhere('t.toAccountId = :accountId', { accountId: dto.accountId });
          }
        }),
      );
    const fromDate = startOfDay(dto.fromDate);
    const toDate = endOfDay(dto.toDate);
    if (fromDate) qb.andWhere('t.createdAt >= :fromDate', { fromDate });
    if (toDate) qb.andWhere('t.createdAt <= :toDate', { toDate });
    qb.orderBy('t.createdAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const data: StatementEntry[] = rows.map((row) => ({
      transferId: row.id,
      date: new Date(row.createdAt).toISOString(),
      type: row.fromAccountId === dto.accountId ? 'DEBIT' : 'CREDIT',
      amount: Number(row.amount),
      counterpartyAccountId: row.fromAccountId === dto.accountId ? row.toAccountId : row.fromAccountId,
      remarks: row.remarks ?? '',
      status: row.status,
    }));

    const format = dto.format || 'JSON';
    const fileName = `statement-${dto.accountId}.${format === 'JSON' ? 'json' : format.toLowerCase()}`;
    if (format === 'CSV') {
      return {
        data,
        total,
        page,
        limit,
        format,
        fileName,
        fileContentBase64: this.toCsv(data).toString('base64'),
        contentType: 'text/csv',
      };
    }
    if (format === 'PDF') {
      return {
        data,
        total,
        page,
        limit,
        format,
        fileName,
        fileContentBase64: (await this.toPdf(data, dto.accountId)).toString('base64'),
        contentType: 'application/pdf',
      };
    }
    return { data, total, page, limit, format, fileName, fileContentBase64: '', contentType: 'application/json' };
  }

  private toCsv(data: StatementEntry[]): Buffer {
    const lines = ['TransferId,Date,Type,Amount,CounterpartyAccountId,Remarks,Status'];
    for (const e of data) {
      lines.push([e.transferId, e.date, e.type, e.amount, e.counterpartyAccountId, `"${e.remarks.replace(/"/g, '""')}"`, e.status].join(','));
    }
    return Buffer.from(lines.join('\n'), 'utf8');
  }

  private async toPdf(data: StatementEntry[], accountId: number): Promise<Buffer> {
    const doc = new PDFDocument({ margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
    doc.fontSize(16).text(`Account Statement - Account #${accountId}`);
    doc.moveDown().fontSize(10);
    for (const e of data) {
      doc.text(`${e.date} | ${e.type} | ${e.amount} | A/C ${e.counterpartyAccountId} | ${e.status} | ${e.remarks}`);
    }
    if (!data.length) doc.text('No transactions found.');
    doc.end();
    return done;
  }
}
