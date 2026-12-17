import Badge from 'react-bootstrap/Badge';
import { useTranslation } from 'react-i18next';
import type { DiningReportDay } from '../services/diningReportsService';

/** El estado de un día de comedor del informe, como texto en una insignia (el color nunca es la única pista). */
export function DiningDayStatus({ day }: { day: DiningReportDay }) {
  const { t } = useTranslation();
  const variant = {
    COMPLETE: 'success',
    INCOMPLETE: 'warning',
    NO_LIST: 'danger',
    PENDING: 'secondary',
  }[day.status];
  return (
    <Badge bg={variant} text={variant === 'warning' ? 'dark' : undefined}>
      {t(`dining.report.status.${day.status}`)}
    </Badge>
  );
}
