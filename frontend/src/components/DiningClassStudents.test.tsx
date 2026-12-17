import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { diningReportsService } from '../services/diningReportsService';
import { sessionService } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { ACTIVE_ID, CLASS_A_ID, classListOf, sessionOf } from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { downloadFile } from '../utils/download';
import { DiningClassStudents } from './DiningClassStudents';

vi.mock('../utils/download', () => ({ downloadFile: vi.fn() }));

const texts = es.dining.report;
const NAME = '1º Primaria A';

const row = {
  classId: CLASS_A_ID,
  className: 'A',
  courseName: '1º Primaria',
  listed: true,
  attendees: 3,
  costCents: 1950,
};

describe('DiningClassStudents', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let getClassList: MockInstance<typeof diningReportsService.getClassList>;

  beforeEach(() => {
    refresh = vi.spyOn(sessionService, 'refresh');
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf('ADMIN') });
    getClassList = vi.spyOn(diningReportsService, 'getClassList');
    getClassList.mockResolvedValue({ status: 'loaded', classList: classListOf() });
    vi.mocked(downloadFile).mockReset();
  });

  afterEach(async () => {
    refresh.mockRestore();
    getClassList.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderRow(overrides: Partial<typeof row> = {}) {
    return render(
      <MemoryRouter>
        <SessionProvider>
          <ul>
            <DiningClassStudents
              calendarId={ACTIVE_ID}
              calendarName="2026-2027"
              day="2026-11-09"
              row={{ ...row, ...overrides }}
              euros={(cents) => `${String(cents / 100)} €`}
            />
          </ul>
        </SessionProvider>
      </MemoryRouter>,
    );
  }

  const toggle = async () => screen.findByRole('button', { name: `Ver alumnos de ${NAME}` });

  it('is folded at first, without asking for anything, with an accessible button of at least 44 px', async () => {
    renderRow();

    const button = await toggle();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-controls');
    expect(button).toHaveStyle({ minHeight: '2.75rem' });
    expect(getClassList).not.toHaveBeenCalled();
    expect(screen.getByText(`${row.courseName} · ${row.className}`)).toBeInTheDocument();
  });

  it('asks for the students when it is expanded and shows them with their data and marks', async () => {
    renderRow();
    const user = userEvent.setup();

    await user.click(await toggle());

    expect(getClassList).toHaveBeenCalledWith(
      expect.any(Function),
      ACTIVE_ID,
      CLASS_A_ID,
      '2026-11-09',
    );
    expect(await screen.findByText('Abad, Luis')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Ver alumnos de ${NAME}` })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const list = screen.getByRole('list', { name: `Alumnos de ${NAME}` });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0] as HTMLElement).getByText(texts.classList.added)).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByText('García López, Ana')).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByText('Sin gluten')).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByText('Alergia a las nueces')).toBeInTheDocument();
    expect(
      within(items[1] as HTMLElement).getByText(texts.classList.scholarship),
    ).toBeInTheDocument();
    expect(within(items[2] as HTMLElement).getByText(texts.classList.deleted)).toBeInTheDocument();
    expect(screen.getByText('3 asistentes')).toBeInTheDocument();
  });

  it('shows «Cargando…» as a status while the students are being asked for', async () => {
    getClassList.mockReturnValue(new Promise(() => undefined));
    renderRow();

    await userEvent.setup().click(await toggle());

    expect(await screen.findByRole('status')).toHaveTextContent(texts.classList.loading);
  });

  it('shows a notice with «Reintentar» when the request fails, and asks again', async () => {
    getClassList.mockResolvedValueOnce({ status: 'unavailable' });
    renderRow();
    const user = userEvent.setup();

    await user.click(await toggle());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(texts.classList.loadError);
    await user.click(within(alert).getByRole('button', { name: texts.retry }));
    expect(await screen.findByText('Abad, Luis')).toBeInTheDocument();
    expect(getClassList).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not ask again for a class already loaded when it is folded and expanded again', async () => {
    renderRow();
    const user = userEvent.setup();

    await user.click(await toggle());
    await screen.findByText('Abad, Luis');
    await user.click(await toggle());
    expect(await toggle()).toHaveAttribute('aria-expanded', 'false');
    await user.click(await toggle());

    expect(await screen.findByText('Abad, Luis')).toBeInTheDocument();
    expect(getClassList).toHaveBeenCalledTimes(1);
  });

  it('says that no student has eaten, without a list or an export, when the list has no attendees', async () => {
    getClassList.mockResolvedValue({
      status: 'loaded',
      classList: classListOf({ attendees: 0, students: [] }),
    });
    renderRow({ attendees: 0 });

    await userEvent.setup().click(await toggle());

    expect(await screen.findByText(texts.classList.empty)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: `Alumnos de ${NAME}` })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /exportar/iu })).not.toBeInTheDocument();
  });

  it('has no button to expand a class without a list', async () => {
    renderRow({ listed: false, attendees: 0, costCents: 0 });

    expect(await screen.findByText(texts.day.notListed)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('exports only that class when «Exportar» is pressed, and not before it is expanded', async () => {
    renderRow();
    const user = userEvent.setup();
    expect(screen.queryByRole('button', { name: /exportar/iu })).not.toBeInTheDocument();

    await user.click(await toggle());
    await user.click(await screen.findByRole('button', { name: `Exportar la lista de ${NAME}` }));

    expect(downloadFile).toHaveBeenCalledTimes(1);
    const file = vi.mocked(downloadFile).mock.calls[0]?.[0];
    expect(file?.fileName).toBe('lista-comedor-1o-primaria-a-2026-11-09.html');
    expect(file?.content).toContain('Calendario: 2026-2027');
    expect(file?.content).toContain('García López, Ana');
  });

  it('has no accessibility violations expanded', async () => {
    const { container } = renderRow();

    await userEvent.setup().click(await toggle());
    await screen.findByText('Abad, Luis');

    await waitFor(async () => {
      expect(await wcagViolations(container)).toEqual([]);
    });
  });
});
