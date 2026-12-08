import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Application } from './pb-types';
import { calculateTHP, type PTKPCategory } from './thp-calculator.ts';

export { cn } from './cn.ts';

export const idr = (n: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n);

export const salary = (a: Application): string => {
  if (a.pay && a.pay.trim().length > 0) {
    return a.pay.trim();
  }
  if (a.salaryMin > 0 || a.salaryMax > 0) {
    const periodLabel = a.salaryPeriod === 'hourly' ? 'jam' : a.salaryPeriod === 'monthly' ? 'mo' : 'yr';
    if (a.salaryMin > 0 && a.salaryMax > a.salaryMin) {
      return `${idr(a.salaryMin)} - ${idr(a.salaryMax)} / ${periodLabel}`;
    }
    const val = a.salaryMax > 0 ? a.salaryMax : a.salaryMin;
    return `${idr(val)} / ${periodLabel}`;
  }
  return 'Dirahasiakan';
};

export function getEffectiveMaxSalary(app: Pick<Application, 'salaryMin' | 'salaryMax'>): number {
  if (app.salaryMax > 0) return app.salaryMax;
  if (app.salaryMin > 0) return app.salaryMin;
  return 0;
}

export function getEffectiveMonthlySalary(
  app: Pick<Application, 'salaryMin' | 'salaryMax' | 'salaryPeriod'>
): number {
  const maxVal = getEffectiveMaxSalary(app);
  if (maxVal <= 0) return 0;
  return app.salaryPeriod === 'annual' ? maxVal / 12 : maxVal;
}

export const daysSince = (date: string): number => {
  if (!date) return 0;
  const time = new Date(date).getTime();
  if (Number.isNaN(time)) return 0;
  return Math.max(0, Math.floor((Date.now() - time) / 86400000));
};

/**
 * @deprecated Use `calculateTHP` from `./thp-calculator` for compliant PPh 21 TER 2024 & BPJS statutory calculations.
 */
export const thp = (
  base: number,
  allowance: number = 0,
  taxRatePercent?: number,
  ptkp: PTKPCategory = 'TK/0'
): number => {
  const result = calculateTHP({
    id: 'util-calc',
    name: 'Quick THP',
    company: 'Company',
    position: 'Position',
    placementType: 'In-house',
    workMode: 'Hybrid',
    baseSalary: base,
    fixedAllowance: allowance,
    onCallAllowance: 0,
    shiftAllowance: 0,
    wfhAllowance: 0,
    thrMultiplier: 1.0,
    bonusMonths: 0,
    hasBpjs: true,
    ptkpCategory: ptkp,
    customTaxRatePercent: taxRatePercent,
    monthlyCommuteCost: 0,
  });
  return result.netMonthlyTHP;
};

export const responseRate = (responses: number, applications: number) =>
  applications > 0 ? Math.round((responses / applications) * 100) : 0;

/**
 * Sanitizes external URLs to prevent XSS / malicious schemes (javascript:, data:).
 * Enforces http, https, or mailto protocols.
 */
export function sanitizeUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^mailto:/i.test(trimmed)) return trimmed;
  if (/^(?:javascript|data|vbscript):/i.test(trimmed) || trimmed.startsWith('//')) {
    return '#';
  }
  if (!trimmed.includes('://')) {
    return `https://${trimmed}`;
  }
  return '#';
}

export function parsePaySummary(rawPay?: string): {
  pay?: string;
  salaryPeriod: Application['salaryPeriod'];
  salaryMin: number;
  salaryMax: number;
} {
  const trimmedPay = rawPay?.trim() || '';
  let salaryPeriod: Application['salaryPeriod'] = 'monthly';
  let salaryMin = 0;
  let salaryMax = 0;

  if (trimmedPay) {
    if (/(?:^|\W)(?:hr|hrs|hour|hours|jam)(?:\W|$)/i.test(trimmedPay)) {
      salaryPeriod = 'hourly';
    } else if (/\/yr\b|\b(?:annual|annually|year|yr|thn|tahun)\b/i.test(trimmedPay)) {
      salaryPeriod = 'annual';
    }

    const digitsMatch = trimmedPay.replace(/[,.]/g, '').match(/\d+/g);
    if (digitsMatch && digitsMatch.length > 0) {
      salaryMin = parseInt(digitsMatch[0], 10) || 0;
      if (digitsMatch.length > 1) {
        salaryMax = parseInt(digitsMatch[1], 10) || 0;
      }
      if (salaryMin > 0 && salaryMax > 0 && salaryMax < salaryMin) {
        [salaryMin, salaryMax] = [salaryMax, salaryMin];
      }
    }
  }

  return {
    pay: trimmedPay || undefined,
    salaryPeriod,
    salaryMin,
    salaryMax,
  };
}
