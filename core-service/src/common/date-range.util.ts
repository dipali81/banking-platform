import { BadRequestException } from '@nestjs/common';

function parseBoundary(value: string | undefined, endOfDay: boolean): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException(`Invalid date value: ${value}`);
  }
  if (endOfDay) date.setHours(23, 59, 59, 999);
  else date.setHours(0, 0, 0, 0);
  return date;
}

export function startOfDay(value: string | undefined): Date | undefined {
  return parseBoundary(value, false);
}

export function endOfDay(value: string | undefined): Date | undefined {
  return parseBoundary(value, true);
}
