import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { diningCalendarsService } from '../services/diningCalendarsService';
import { sessionService } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { activeCalendar, sessionOf } from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { CreateDiningCalendarPage } from './CreateDiningCalendarPage';

const texts = es.dining;

/** Muestra dónde acabó la navegación y con qué estado. */
function Probe() {
  const location = useLocation();
  return (
    <output data-testid="probe">
      {JSON.stringify({ path: location.pathname, state: location.state as unknown })}
    </output>
  );
}

describe('CreateDiningCalendarPage', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let create: MockInstance<typeof diningCalendarsService.create>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
    refresh = vi.spyOn(sessionService, 'refresh');
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf('ADMIN') });
    create = vi.spyOn(diningCalendarsService, 'create');
  });

  afterEach(async () => {
    vi.useRealTimers();
    refresh.mockRestore();
    create.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderPage() {
    return render(
      <MemoryRouter initialEntries={['/comedor/calendarios/nuevo']}>
        <SessionProvider>
          <Routes>
            <Route path="/comedor/calendarios/nuevo" element={<CreateDiningCalendarPage />} />
            <Route path="*" element={<Probe />} />
          </Routes>
        </SessionProvider>
      </MemoryRouter>,
    );
  }

  const field = (label: string) => screen.getByLabelText(label);

  it('proposes the school year from today, in Madrid', async () => {
    renderPage();

    expect(
      await screen.findByRole('heading', { name: texts.form.createTitle }),
    ).toBeInTheDocument();
    expect(field(texts.form.name)).toHaveValue('2026-2027');
    expect(field(texts.form.startDate)).toHaveValue('2026-09-01');
    expect(field(texts.form.endDate)).toHaveValue('2027-06-30');
    expect(field(texts.form.price)).toHaveValue('');
  });

  it('proposes the running year in March', async () => {
    vi.setSystemTime(new Date('2027-03-03T10:00:00Z'));
    renderPage();

    expect(await screen.findByLabelText(texts.form.name)).toHaveValue('2026-2027');
    expect(field(texts.form.startDate)).toHaveValue('2026-09-01');
  });

  it('sends the price in cents from a comma, and goes to the calendar replacing the entry', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    create.mockResolvedValue({ status: 'created', calendar: activeCalendar });
    renderPage();

    await user.type(await screen.findByLabelText(texts.form.price), '6,5');
    await user.click(screen.getByRole('button', { name: texts.form.submit }));

    await waitFor(() => {
      expect(create).toHaveBeenCalledExactlyOnceWith(expect.any(Function), {
        name: '2026-2027',
        startDate: '2026-09-01',
        endDate: '2027-06-30',
        priceCents: 650,
      });
    });
    expect(JSON.parse((await screen.findByTestId('probe')).textContent ?? '')).toEqual({
      path: `/comedor/calendarios/${activeCalendar.id}`,
      state: { diningCreated: '2026-2027' },
    });
  });

  it('shows the errors under each field and puts the focus on the first invalid one', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();

    await user.clear(await screen.findByLabelText(texts.form.name));
    await user.clear(field(texts.form.endDate));
    await user.click(screen.getByRole('button', { name: texts.form.submit }));

    expect(create).not.toHaveBeenCalled();
    expect(field(texts.form.name)).toHaveFocus();
    expect(field(texts.form.name)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(texts.fieldErrors.name.REQUIRED)).toBeInTheDocument();
    expect(screen.getByText(texts.fieldErrors.endDate.REQUIRED)).toBeInTheDocument();
    expect(screen.getByText(texts.fieldErrors.price.REQUIRED)).toBeInTheDocument();
  });

  it('rejects a period longer than 12 months at the end date', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();

    await user.type(await screen.findByLabelText(texts.form.price), '6');
    await user.clear(field(texts.form.endDate));
    await user.type(field(texts.form.endDate), '2027-09-01');
    await user.click(screen.getByRole('button', { name: texts.form.submit }));

    expect(screen.getByText(texts.fieldErrors.endDate.TOO_LONG)).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it('marks the name when it is already taken, keeping what was written', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    create.mockResolvedValue({ status: 'alreadyExists' });
    renderPage();

    await user.type(await screen.findByLabelText(texts.form.price), '6,50');
    await user.click(screen.getByRole('button', { name: texts.form.submit }));

    expect(await screen.findByText(texts.fieldErrors.name.DUPLICATE)).toBeInTheDocument();
    expect(field(texts.form.name)).toHaveFocus();
    expect(field(texts.form.price)).toHaveValue('6,50');
  });

  it('explains that the active calendar has to be archived first, with a link to the dining hall', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    create.mockResolvedValue({ status: 'alreadyActive' });
    renderPage();

    await user.type(await screen.findByLabelText(texts.form.price), '6');
    await user.click(screen.getByRole('button', { name: texts.form.submit }));

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.form.errors.alreadyActive);
    expect(screen.getByRole('link', { name: texts.form.errors.goToDining })).toHaveAttribute(
      'href',
      '/comedor',
    );
  });

  it('marks the fields that the server rejects', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    create.mockResolvedValue({
      status: 'validationError',
      details: [{ field: 'priceCents', code: 'OUT_OF_RANGE' }],
    });
    renderPage();

    await user.type(await screen.findByLabelText(texts.form.price), '6');
    await user.click(screen.getByRole('button', { name: texts.form.submit }));

    expect(await screen.findByText(texts.fieldErrors.price.OUT_OF_RANGE)).toBeInTheDocument();
    expect(field(texts.form.price)).toHaveFocus();
  });

  it.each([
    ['forbidden', texts.form.errors.forbidden],
    ['unavailable', texts.form.errors.unavailable],
  ] as const)('shows a general alert on %s and keeps the form', async (status, text) => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    create.mockResolvedValue({ status });
    renderPage();

    await user.type(await screen.findByLabelText(texts.form.price), '6');
    await user.click(screen.getByRole('button', { name: texts.form.submit }));

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(field(texts.form.price)).toHaveValue('6');
  });

  it('sends only once on a double submit', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let finish: (value: Awaited<ReturnType<typeof diningCalendarsService.create>>) => void = () => {
      return;
    };
    create.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderPage();

    await user.type(await screen.findByLabelText(texts.form.price), '6');
    const button = screen.getByRole('button', { name: texts.form.submit });
    await user.dblClick(button);

    expect(create).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: texts.form.submitting })).toBeDisabled();
    finish({ status: 'unavailable' });
    await screen.findByRole('alert');
  });

  it('has no accessibility violations, also with errors', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { container } = renderPage();
    await user.click(await screen.findByRole('button', { name: texts.form.submit }));

    expect(await wcagViolations(container)).toEqual([]);
  });
});
