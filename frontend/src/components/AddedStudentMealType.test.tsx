import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import es from '../i18n/es.json';
import '../i18n/i18n';
import type { MealType } from '../services/mealTypesService';
import { AddedStudentMealType } from './AddedStudentMealType';

const texts = es.dining.attendance.panel.mealType;

const options: MealType[] = [
  {
    id: 'normal',
    name: 'Normal',
    color: 'blue',
    isDefault: true,
    createdAt: '2026-12-19T09:30:00.000Z',
  },
  {
    id: 'vegetariana',
    name: 'Vegetariana',
    color: 'indigo',
    isDefault: false,
    createdAt: '2026-12-19T09:31:00.000Z',
  },
];

function setup(props: Partial<Parameters<typeof AddedStudentMealType>[0]> = {}) {
  const handlers = {
    onChange: vi.fn(),
    onKeep: vi.fn(),
    onSelect: vi.fn(),
    onRetry: vi.fn(),
  };
  const view = render(
    <AddedStudentMealType
      studentId="pablo"
      name="Pablo Mora"
      step="ask"
      typeName="Normal"
      {...handlers}
      {...props}
    />,
  );
  return { ...handlers, ...view };
}

async function wcagViolations(container: HTMLElement): Promise<string[]> {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map((violation) => `${violation.id}: ${violation.help}`);
}

describe('AddedStudentMealType', () => {
  describe('the question', () => {
    it('is announced as a status with the name of the student and of the default type', () => {
      setup();

      expect(screen.getByRole('status')).toHaveTextContent(
        'Pablo Mora tiene el tipo predeterminado «Normal». ¿Quieres cambiarlo?',
      );
    });

    it('has the two buttons named after the student', async () => {
      const { onChange, onKeep } = setup();

      await userEvent.click(
        screen.getByRole('button', { name: 'Cambiar el tipo de comida de Pablo Mora' }),
      );
      await userEvent.click(
        screen.getByRole('button', { name: 'Mantener el tipo de comida de Pablo Mora' }),
      );

      expect(onChange).toHaveBeenCalledOnce();
      expect(onKeep).toHaveBeenCalledOnce();
      expect(screen.getByRole('button', { name: /Cambiar el tipo/u })).toHaveTextContent(
        texts.change,
      );
      expect(screen.getByRole('button', { name: /Mantener el tipo/u })).toHaveTextContent(
        texts.keep,
      );
    });

    it('does not escape the name twice', () => {
      setup({ name: "Pablo O'Neil", typeName: 'Sin gluten & lactosa' });

      expect(screen.getByRole('status')).toHaveTextContent(
        "Pablo O'Neil tiene el tipo predeterminado «Sin gluten & lactosa»",
      );
    });
  });

  describe('the select', () => {
    it('is labelled with the name of the student and offers «Sin tipo de comida» and the types', () => {
      setup({ step: 'choose', options, selected: 'normal' });

      const select = screen.getByRole('combobox', { name: 'Tipo de comida de Pablo Mora' });
      expect(select).toHaveValue('normal');
      expect(
        within(select)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual([texts.none, 'Normal', 'Vegetariana']);
    });

    it('does not offer «Sin tipo de comida» when it is not allowed', () => {
      setup({ step: 'choose', options, selected: 'normal', allowNone: false });

      expect(screen.queryByRole('option', { name: texts.none })).not.toBeInTheDocument();
    });

    it('tells which type was chosen', async () => {
      const { onSelect } = setup({ step: 'choose', options, selected: '' });

      await userEvent.selectOptions(screen.getByRole('combobox'), 'vegetariana');

      expect(onSelect).toHaveBeenCalledExactlyOnceWith('vegetariana');
    });
  });

  describe('the load error', () => {
    it('is an alert with a retry', async () => {
      const { onRetry } = setup({ step: 'error' });

      expect(screen.getByRole('alert')).toHaveTextContent(texts.loadError);
      await userEvent.click(screen.getByRole('button', { name: texts.retry }));
      expect(onRetry).toHaveBeenCalledOnce();
    });
  });

  it('has no accessibility violations in any of its three steps', async () => {
    for (const props of [
      { step: 'ask' as const },
      { step: 'choose' as const, options, selected: 'normal' },
      { step: 'error' as const },
    ]) {
      const view = setup(props);
      expect(await wcagViolations(view.container)).toEqual([]);
      view.unmount();
    }
  });
});
