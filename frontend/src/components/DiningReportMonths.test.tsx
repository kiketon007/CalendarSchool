import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from '../i18n/i18n';
import { calendarReportOf } from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { formatEuros } from '../utils/euros';
import { formatIsoDate } from '../utils/isoDates';
import { DiningReportMonths } from './DiningReportMonths';

const report = calendarReportOf();

function renderMonths(wide = true) {
  return render(
    <DiningReportMonths
      report={report}
      wide={wide}
      euros={(cents) => formatEuros(cents, 'es')}
      date={(value) => formatIsoDate(value, 'es')}
    />,
  );
}

const toggle = (month: string) => screen.getByRole('button', { name: `Ver los días de ${month}` });

describe('DiningReportMonths', () => {
  afterEach(async () => {
    await i18n.changeLanguage('es');
  });

  it('shows one row per month, folded, with its days, attendees, cost and notes', () => {
    renderMonths();

    const table = screen.getByRole('table');
    const headers = within(table).getAllByRole('rowheader');
    expect(headers.map((header) => header.textContent)).toEqual([
      'Octubre de 2026',
      'Noviembre de 2026',
      'Enero de 2027',
    ]);
    expect(screen.getByText('1 sin lista · 1 incompleto · 2 pendientes · hasta hoy')).toBeVisible();
    expect(screen.getByText('Completo')).toBeVisible();
    expect(screen.getByText('Pendiente')).toBeVisible();
    expect(screen.getByText('143,00 €')).toBeVisible();
    for (const month of ['octubre de 2026', 'noviembre de 2026', 'enero de 2027']) {
      expect(toggle(month)).toHaveAttribute('aria-expanded', 'false');
    }
    expect(screen.queryByText(formatIsoDate('2026-10-05', 'es'))).toBeNull();
  });

  it('expands a month with its days and folds it again', async () => {
    renderMonths();
    const user = userEvent.setup();

    await user.click(toggle('octubre de 2026'));

    expect(toggle('octubre de 2026')).toHaveAttribute('aria-expanded', 'true');
    const panel = document.getElementById(
      toggle('octubre de 2026').getAttribute('aria-controls') ?? '',
    );
    expect(panel).not.toBeNull();
    expect(within(panel as HTMLElement).getByText(formatIsoDate('2026-10-05', 'es'))).toBeVisible();
    expect(within(panel as HTMLElement).getAllByText('Completo')).toHaveLength(2);
    expect(within(panel as HTMLElement).getByText('65,00 €')).toBeVisible();

    await user.click(toggle('octubre de 2026'));

    expect(toggle('octubre de 2026')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(formatIsoDate('2026-10-05', 'es'))).toBeNull();
  });

  it('lets several months be open at once', async () => {
    renderMonths();
    const user = userEvent.setup();

    await user.click(toggle('octubre de 2026'));
    await user.click(toggle('noviembre de 2026'));

    expect(toggle('octubre de 2026')).toHaveAttribute('aria-expanded', 'true');
    expect(toggle('noviembre de 2026')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(formatIsoDate('2026-11-11', 'es'))).toBeVisible();
  });

  it('draws months and their days as cards on a narrow screen', async () => {
    renderMonths(false);

    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('heading', { name: /Noviembre de 2026/u })).toBeVisible();
    await userEvent.setup().click(toggle('noviembre de 2026'));
    expect(screen.getByText(formatIsoDate('2026-11-11', 'es'))).toBeVisible();
  });

  it('names the months in English', async () => {
    await i18n.changeLanguage('en');
    renderMonths();

    expect(screen.getByRole('button', { name: 'Show the days of October 2026' })).toBeVisible();
    expect(screen.getByText('Complete')).toBeVisible();
  });

  it('has no accessibility violations, folded and expanded, wide and narrow', async () => {
    const { container, unmount } = renderMonths();
    await userEvent.setup().click(toggle('noviembre de 2026'));
    expect(await wcagViolations(container)).toEqual([]);
    unmount();

    const narrow = renderMonths(false);
    await userEvent.setup().click(toggle('noviembre de 2026'));
    expect(await wcagViolations(narrow.container)).toEqual([]);
  });
});
