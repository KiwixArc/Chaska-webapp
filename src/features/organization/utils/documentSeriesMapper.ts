import type {
  DocumentaryValue,
  DocumentSeriesItem,
} from '../../documents/types/documents.types';
import type { DocumentSeriesResource } from '../types/organization.types';

export function mapDocumentaryValueCode(raw: string): {
  code: DocumentaryValue;
  label: string;
} {
  const upper = (raw || '').toUpperCase();
  if (upper.includes('LEGAL') || upper.includes('FINANC')) {
    return { code: 'LEGAL_FINANCIAL', label: 'Legal / Financiero' };
  }
  if (upper.includes('TECH') || upper.includes('TECNIC') || upper.includes('OPER')) {
    return { code: 'TECHNICAL_OPERATIVE', label: 'Técnico / Operativo' };
  }
  return { code: 'ADMINISTRATIVE_HR', label: 'Administrativo / RRHH' };
}

export function toDocumentSeriesItem(
  series: DocumentSeriesResource,
  fallbackDepartmentName = ''
): DocumentSeriesItem & { departmentId: number; departmentName: string } {
  const mappedVal = mapDocumentaryValueCode(series.documentaryValue);
  const isPermanent = series.retentionYears >= 50;

  return {
    seriesId: series.documentSeriesId,
    documentSeriesId: series.documentSeriesId,
    seriesCode: series.seriesCode,
    name: series.name,
    description: series.description,
    departmentId: series.departmentId,
    departmentName: series.departmentName || fallbackDepartmentName,
    documentaryValue: mappedVal.code,
    documentaryValueLabel: mappedVal.label,
    retentionYears: series.retentionYears,
    retentionYearsLabel: isPermanent ? 'Permanente' : `${series.retentionYears} años`,
    retentionDetail: isPermanent ? '(custodia histórica)' : '(archivo central)',
    associatedExpedientsCount: series.associatedExpedientsCount ?? 0,
    sidebarGroupLabel: series.name,
  };
}
