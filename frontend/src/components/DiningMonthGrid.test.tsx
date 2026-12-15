import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import i18n from '../i18n/i18n';
import { wcagViolations } from '../testSupport/wcag';
import { DiningMonthGrid } from './DiningMonthGrid';

// Periodo corto que cruza de mes: del lunes 28 de diciembre de 2026 al viernes 8 de enero de 2027.
const START = '2026-12-28';
const END = '2027-01-08';

function renderGrid(
  props: Partial<React.ComponentProps<typeof DiningMonthGrid>> = {},
  closed: string[] = [],
) {
  const onToggle = vi.fn<(date: string) => void>();
  const view = render(
    <DiningMonthGrid
      startDate={START}
      endDate={END}
      closedDays={new Set(closed)}
      onToggle={onToggle}
      {...props}
    />,
  );
  return { ...view, onToggle };
}

describe('DiningMonthGrid', () => {
  it('draws one table per month of the period, named by its caption', async () => {
    await i18n.changeLanguage('es');
    renderGrid();

    const tables = screen.getAllByRole('table');

    expect(tables).toHaveLength(2);
    expect(within(tables[0] as HTMLElement).getByText('diciembre de 2026')).toBeInTheDocument();
    expect(within(tables[1] as HTMLElement).getByText('enero de 2027')).toBeInTheDocument();
  });

  it('puts the weeks from Monday to Sunday with the full name of each day hidden in the header', async () => {
    await i18n.changeLanguage('es');
    renderGrid();

    const headers = within(screen.getAllByRole('table')[0] as HTMLElement).getAllByRole(
      'columnheader',
    );

    expect(headers.map((header) => header.textContent)).toEqual([
      'Llunes',
      'Mmartes',
      'Xmiércoles',
      'Jjueves',
      'Vviernes',
      'Ssábado',
      'Ddomingo',
    ]);
  });

  it('gives a button to every working day of the period, named by its full date', async () => {
    await i18n.changeLanguage('es');
    renderGrid();

    const buttons = screen.getAllByRole('button');

    // Del 28 de diciembre al 8 de enero hay 10 días laborables.
    expect(buttons).toHaveLength(10);
    expect(screen.getByRole('button', { name: 'lunes, 28 de diciembre de 2026' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('marks the closed days with aria-pressed', async () => {
    await i18n.changeLanguage('es');
    renderGrid({}, ['2026-12-29']);

    expect(screen.getByRole('button', { name: 'martes, 29 de diciembre de 2026' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'lunes, 28 de diciembre de 2026' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('shows weekends and days outside the period as text, never as buttons', async () => {
    await i18n.changeLanguage('es');
    renderGrid();

    expect(
      screen.queryByRole('button', { name: /sábado, 2 de enero de 2027/u }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/sábado, 2 de enero de 2027\. Fin de semana/u)).toBeInTheDocument();
    expect(
      screen.getByText(/lunes, 21 de diciembre de 2026\. Fuera del periodo/u),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /21 de diciembre de 2026/u }),
    ).not.toBeInTheDocument();
  });

  it('tells which day was pressed', async () => {
    await i18n.changeLanguage('es');
    const user = userEvent.setup();
    const { onToggle } = renderGrid();

    await user.click(screen.getByRole('button', { name: 'jueves, 31 de diciembre de 2026' }));

    expect(onToggle).toHaveBeenCalledExactlyOnceWith('2026-12-31');
  });

  it('is read only without a callback: the days are text with their state', async () => {
    await i18n.changeLanguage('es');
    render(
      <DiningMonthGrid startDate={START} endDate={END} closedDays={new Set(['2026-12-29'])} />,
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/martes, 29 de diciembre de 2026\. Sin comedor/u)).toBeInTheDocument();
    expect(screen.getByText(/lunes, 28 de diciembre de 2026\. Con comedor/u)).toBeInTheDocument();
  });

  it('is written in the language of the page', async () => {
    await i18n.changeLanguage('en');
    renderGrid();

    expect(screen.getByText('December 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Monday, December 28, 2026' })).toBeInTheDocument();
    await i18n.changeLanguage('es');
  });

  it('has no accessibility violations', async () => {
    await i18n.changeLanguage('es');
    const { container } = renderGrid({}, ['2026-12-29']);

    expect(await wcagViolations(container)).toEqual([]);
  });
});
