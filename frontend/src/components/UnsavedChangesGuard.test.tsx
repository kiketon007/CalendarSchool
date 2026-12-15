import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { Link, MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import i18n from '../i18n/i18n';
import { UnsavedChangesGuard } from './UnsavedChangesGuard';

function page(when: boolean) {
  return (
    <>
      <UnsavedChangesGuard when={when} />
      <p>Lista</p>
      <Link to="/otra">Ir a otra</Link>
    </>
  );
}

function renderWithDataRouter(when: boolean) {
  const router = createMemoryRouter(
    [
      { path: '/lista', element: page(when) },
      { path: '/otra', element: <p>Otra página</p> },
    ],
    { initialEntries: ['/lista'] },
  );
  render(
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  return router;
}

describe('UnsavedChangesGuard', () => {
  it('lets the navigation go when there are no changes', async () => {
    const router = renderWithDataRouter(false);

    await userEvent.click(screen.getByRole('link', { name: 'Ir a otra' }));

    expect(router.state.location.pathname).toBe('/otra');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks before leaving with changes, focusing the safe option', async () => {
    const router = renderWithDataRouter(true);

    await userEvent.click(screen.getByRole('link', { name: 'Ir a otra' }));

    const dialog = await screen.findByRole('dialog', { name: 'Cambios sin guardar' });
    expect(dialog).toHaveTextContent('Tienes cambios sin guardar en la lista');
    expect(screen.getByRole('button', { name: 'Seguir en la lista' })).toHaveFocus();
    expect(router.state.location.pathname).toBe('/lista');
  });

  it('stays on the page with «Seguir en la lista» and with Escape', async () => {
    const router = renderWithDataRouter(true);
    await userEvent.click(screen.getByRole('link', { name: 'Ir a otra' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir en la lista' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe('/lista');

    await userEvent.click(screen.getByRole('link', { name: 'Ir a otra' }));
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe('/lista');
  });

  it('leaves with «Salir sin guardar»', async () => {
    const router = renderWithDataRouter(true);
    await userEvent.click(screen.getByRole('link', { name: 'Ir a otra' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Salir sin guardar' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/otra');
    });
  });

  it('warns the browser before unloading only while there are changes', () => {
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <UnsavedChangesGuard when={false} />
        </MemoryRouter>
      </I18nextProvider>,
    );
    const quiet = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(quiet);
    expect(quiet.defaultPrevented).toBe(false);

    rerender(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <UnsavedChangesGuard when />
        </MemoryRouter>
      </I18nextProvider>,
    );
    const warned = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(warned);
    expect(warned.defaultPrevented).toBe(true);
  });

  it('works without a data router, keeping only the browser warning', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>{page(true)}</MemoryRouter>
      </I18nextProvider>,
    );

    await userEvent.click(screen.getByRole('link', { name: 'Ir a otra' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
