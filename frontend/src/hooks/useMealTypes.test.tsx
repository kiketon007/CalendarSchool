import { act, renderHook, waitFor } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { mealTypesService, type MealType } from '../services/mealTypesService';
import { sessionService, type SessionData } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { useMealTypes } from './useMealTypes';

const sessionData: SessionData = {
  session: { accessToken: 'signed.access.token', expiresIn: 900 },
  user: {
    id: '0192f5a0-0000-7000-8000-0000000000a1',
    email: 'jose.garcia@example.com',
    firstName: 'José María',
    lastName: 'García-López',
    role: 'MEMBER',
    defaultClassId: null,
  },
  school: { id: '0192f5a0-0000-7000-8000-000000000001', name: 'CEIP Lluís Vives' },
};

const mealTypes: MealType[] = [
  {
    id: '0192f5a0-0000-7000-8000-0000000000f1',
    name: 'Sin gluten',
    color: 'blue',
    isDefault: false,
    createdAt: '2026-12-19T09:30:00.000Z',
  },
];

function wrapperOf({ strict }: { strict: boolean }) {
  return function Wrapper({ children }: { children: ReactNode }) {
    const tree = <SessionProvider>{children}</SessionProvider>;
    return strict ? <StrictMode>{tree}</StrictMode> : tree;
  };
}

describe('useMealTypes', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let list: MockInstance<typeof mealTypesService.list>;

  beforeEach(() => {
    refresh = vi
      .spyOn(sessionService, 'refresh')
      .mockResolvedValue({ status: 'authenticated', data: sessionData });
    list = vi.spyOn(mealTypesService, 'list').mockResolvedValue({ status: 'loaded', mealTypes });
  });

  afterEach(() => {
    refresh.mockRestore();
    list.mockRestore();
  });

  it('starts loading and then exposes the meal types in the order of the server', async () => {
    const { result } = renderHook(() => useMealTypes(), { wrapper: wrapperOf({ strict: false }) });

    expect(result.current.state).toEqual({ status: 'loading' });
    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'loaded', mealTypes });
    });
  });

  it('asks for the meal types once, also in strict mode', async () => {
    const { result } = renderHook(() => useMealTypes(), { wrapper: wrapperOf({ strict: true }) });

    await waitFor(() => {
      expect(result.current.state.status).toBe('loaded');
    });
    expect(list).toHaveBeenCalledOnce();
  });

  it('does not ask for anything while it is disabled and asks once when it is enabled', async () => {
    const { result, rerender } = renderHook(({ enabled }) => useMealTypes(enabled), {
      wrapper: wrapperOf({ strict: true }),
      initialProps: { enabled: false },
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(list).not.toHaveBeenCalled();
    expect(result.current.state).toEqual({ status: 'loading' });

    rerender({ enabled: true });

    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'loaded', mealTypes });
    });
    expect(list).toHaveBeenCalledOnce();
  });

  it('reports an error when they cannot be loaded and recovers with retry', async () => {
    list.mockResolvedValueOnce({ status: 'unavailable' });
    const { result } = renderHook(() => useMealTypes(), { wrapper: wrapperOf({ strict: false }) });
    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'error' });
    });

    act(() => {
      result.current.retry();
    });

    expect(result.current.state).toEqual({ status: 'loading' });
    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'loaded', mealTypes });
    });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('keeps showing the list while refresh asks for a new one', async () => {
    const { result } = renderHook(() => useMealTypes(), { wrapper: wrapperOf({ strict: false }) });
    await waitFor(() => {
      expect(result.current.state.status).toBe('loaded');
    });
    let resolve: (value: Awaited<ReturnType<typeof mealTypesService.list>>) => void = () =>
      undefined;
    list.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );

    act(() => {
      result.current.refresh();
    });

    expect(result.current.state).toEqual({ status: 'loaded', mealTypes });
    await act(async () => {
      resolve({ status: 'loaded', mealTypes: [] });
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'loaded', mealTypes: [] });
    });
  });

  it('does nothing when the session is lost: the layout takes the person to the login', async () => {
    list.mockResolvedValue({ status: 'unauthenticated' });

    const { result } = renderHook(() => useMealTypes(), { wrapper: wrapperOf({ strict: false }) });

    await waitFor(() => {
      expect(list).toHaveBeenCalledOnce();
    });
    expect(result.current.state).toEqual({ status: 'loading' });
  });

  it('ignores the answer that arrives after unmounting', async () => {
    let resolve: (value: Awaited<ReturnType<typeof mealTypesService.list>>) => void = () =>
      undefined;
    list.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { result, unmount } = renderHook(() => useMealTypes(), {
      wrapper: wrapperOf({ strict: false }),
    });
    await waitFor(() => {
      expect(list).toHaveBeenCalledOnce();
    });

    unmount();
    resolve({ status: 'loaded', mealTypes });
    await Promise.resolve();

    expect(result.current.state).toEqual({ status: 'loading' });
  });
});
