import { useEffect, useRef, useState } from 'react';
import { mealTypesService, type MealType } from '../services/mealTypesService';
import { useSession } from '../session/SessionProvider';

/** Los tipos de comida del colegio tal como los ve el formulario de un alumno, según cómo vaya su carga. */
export type MealTypesState =
  | { status: 'loading' }
  /** En el orden alfabético del castellano que da el servidor. */
  | { status: 'loaded'; mealTypes: MealType[] }
  | { status: 'error' };

/**
 * Carga los tipos de comida del colegio (`GET /api/meal-types`, para los dos roles) una sola vez por
 * intento, aunque `StrictMode` ejecute los efectos dos veces, para elegir el de un alumno (US-CONFIG-MEALS_c).
 * `retry` vuelve a pedirlos tras un fallo y pasa a «cargando»; `refresh` los vuelve a pedir conservando la
 * lista que se ve hasta que llegue la nueva (un tipo que ya no existe). Una respuesta que llega tras
 * desmontar se descarta; si la sesión ya no es válida no hace nada: `AuthenticatedLayout` lleva a `/login`.
 * Con `enabled` en `false` no pide nada hasta que pase a `true` (carga perezosa: pasar lista solo los necesita al
 * añadir un alumno, US-COMEDOR-19).
 */
export function useMealTypes(enabled = true): {
  state: MealTypesState;
  retry: () => void;
  refresh: () => void;
} {
  const { authorizedFetch } = useSession();
  const [state, setState] = useState<MealTypesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(false);
  const requestedAttempt = useRef<number | undefined>(undefined);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled || requestedAttempt.current === attempt) {
      return;
    }
    requestedAttempt.current = attempt;
    void mealTypesService.list(authorizedFetch).then((outcome) => {
      if (!mounted.current) {
        return;
      }
      switch (outcome.status) {
        case 'loaded':
          setState({ status: 'loaded', mealTypes: outcome.mealTypes });
          break;
        case 'unauthenticated':
          break;
        case 'unavailable':
          setState({ status: 'error' });
          break;
      }
    });
  }, [attempt, authorizedFetch, enabled]);

  return {
    state,
    retry: () => {
      setState({ status: 'loading' });
      setAttempt((current) => current + 1);
    },
    refresh: () => {
      setAttempt((current) => current + 1);
    },
  };
}
