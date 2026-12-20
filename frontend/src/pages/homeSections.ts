import type { ComponentType } from 'react';
import type { Tone } from '../components/FeatureCard';
import { BookOpenIcon } from '../components/icons/BookOpenIcon';
import { CalendarClockIcon } from '../components/icons/CalendarClockIcon';
import { CalendarDaysIcon } from '../components/icons/CalendarDaysIcon';
import type { IconProps } from '../components/icons/IconProps';
import { LibraryIcon } from '../components/icons/LibraryIcon';
import { PresentationIcon } from '../components/icons/PresentationIcon';
import { SlidersHorizontalIcon } from '../components/icons/SlidersHorizontalIcon';
import { UsersRoundIcon } from '../components/icons/UsersRoundIcon';
import { UtensilsIcon } from '../components/icons/UtensilsIcon';

export interface HomeSection {
  /** Clave de `onboarding.features.<key>` (nombre y descripción). */
  key: string;
  /** Ruta de la sección: la misma que su enlace de la barra lateral. */
  to: string;
  Icon: ComponentType<IconProps>;
  tone: Tone;
}

/**
 * Secciones de trabajo de la portada, en su orden (Comedor, la tarea diaria, primero) y con
 * los tonos del tema en rotación. Cada una repite el destino, el nombre y el icono de su enlace de la
 * barra lateral (`components/navigation`); `homeSections.test.ts` falla si una sección de la barra no
 * tiene tarjeta o si divergen.
 */
export const HOME_SECTIONS: readonly HomeSection[] = [
  { key: 'dining', to: '/comedor', Icon: UtensilsIcon, tone: 'lavender' },
  { key: 'schedules', to: '/horarios', Icon: CalendarClockIcon, tone: 'peach' },
  { key: 'courses', to: '/cursos', Icon: BookOpenIcon, tone: 'mint' },
  { key: 'professors', to: '/profesores', Icon: PresentationIcon, tone: 'yellow' },
  { key: 'students', to: '/alumnos', Icon: UsersRoundIcon, tone: 'lavender' },
  { key: 'calendars', to: '/calendarios', Icon: CalendarDaysIcon, tone: 'peach' },
  { key: 'subjects', to: '/asignaturas', Icon: LibraryIcon, tone: 'mint' },
  { key: 'constraints', to: '/reglas', Icon: SlidersHorizontalIcon, tone: 'yellow' },
];
