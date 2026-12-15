// Punto de entrada del frontend. No contiene lógica (está excluido de la cobertura):
// solo carga estilos e i18n y monta la aplicación dentro del router y del proveedor de sesión.
import './styles/theme.scss';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router';
import { App } from './App';
import './i18n/i18n';
import { SessionProvider } from './session/SessionProvider';

// Un router de datos con una sola ruta comodín: las rutas siguen declaradas en `App` con `<Routes>`, pero así
// las páginas pueden bloquear la navegación con `useBlocker` (el aviso de cambios sin guardar de la lista).
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <SessionProvider>
        <App />
      </SessionProvider>
    ),
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
