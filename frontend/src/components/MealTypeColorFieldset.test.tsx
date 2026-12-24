import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import es from '../i18n/es.json';
import '../i18n/i18n';
import type { MealType, MealTypeColor } from '../services/mealTypesService';
import { wcagViolations } from '../testSupport/wcag';
import { SUBJECT_COLORS } from '../utils/subjectOptions';
import { MealTypeColorFieldset } from './MealTypeColorFieldset';

function mealType(n: number, name: string, color: MealTypeColor): MealType {
  return {
    id: `0192f5a0-0000-7000-8000-0000000000f${String(n)}`,
    name,
    color,
    isDefault: false,
    createdAt: '2026-12-19T09:30:00.000Z',
  };
}

const vegetarian = mealType(1, 'Vegetariana', 'green');
const glutenFree = mealType(2, 'Sin gluten', 'orange');

/** Un colegio con un tipo por cada color de la paleta. */
const fullSchool = SUBJECT_COLORS.map((color, index) =>
  mealType(index + 1, `Tipo ${String(index + 1)}`, color),
);

function Harness({
  current = vegetarian,
  mealTypes = [vegetarian, glutenFree],
  initial = current.color,
  onChange = vi.fn(),
  disabled = false,
}: {
  current?: MealType;
  mealTypes?: MealType[];
  initial?: MealTypeColor;
  onChange?: (color: MealTypeColor) => void;
  disabled?: boolean;
}) {
  const [value, setValue] = useState<MealTypeColor>(initial);
  return (
    <MealTypeColorFieldset
      mealType={current}
      mealTypes={mealTypes}
      value={value}
      disabled={disabled}
      onChange={(color) => {
        setValue(color);
        onChange(color);
      }}
    />
  );
}

const optionNames = () =>
  screen.getAllByRole('radio').map((radio) => radio.parentElement?.textContent);

describe('MealTypeColorFieldset', () => {
  it('is a group named «Color» with the 12 colors of the palette in their order, each with its name written', () => {
    render(<Harness />);

    expect(screen.getByRole('group', { name: es.mealTypes.color.legend })).toBeInTheDocument();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(12);
    expect(radios.map((radio) => radio.id)).toEqual(
      SUBJECT_COLORS.map((color) => `meal-type-color-${color}`),
    );
    expect(optionNames().map((text) => text?.replace(/En uso.*/u, ''))).toEqual(
      SUBJECT_COLORS.map((color) => es.subjects.colors[color]),
    );
  });

  it('has the color of the type selected and enabled', () => {
    render(<Harness />);

    const green = screen.getByRole('radio', { name: 'Verde' });
    expect(green).toBeChecked();
    expect(green).toBeEnabled();
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1);
  });

  it('disables the colors of the other types, saying which type uses each one', () => {
    render(<Harness />);

    const orange = screen.getByRole('radio', { name: /Naranja/u });

    expect(orange).toBeDisabled();
    expect(orange).toHaveAccessibleDescription('En uso: Sin gluten');
    expect(screen.getByRole('radio', { name: 'Azul' })).toBeEnabled();
    expect(screen.getByRole('radio', { name: 'Azul' })).not.toHaveAccessibleDescription();
  });

  it('does not say that the type itself uses its own color', () => {
    render(<Harness />);

    expect(screen.queryByText('En uso: Vegetariana')).not.toBeInTheDocument();
  });

  it('reports the color that is chosen and moves the selection', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Rosa' }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith('pink');
    expect(screen.getByRole('radio', { name: 'Rosa' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Verde' })).not.toBeChecked();
  });

  it('does not let the color of another type be chosen', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await userEvent.click(screen.getByRole('radio', { name: /Naranja/u }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Verde' })).toBeChecked();
  });

  it('shows no warning while there are free colors', () => {
    render(<Harness />);

    expect(screen.queryByText(es.mealTypes.color.noneFree)).not.toBeInTheDocument();
  });

  it('says that no color is free when the school has a type per color, and only its own is enabled', () => {
    render(<Harness current={fullSchool[7]} mealTypes={fullSchool} />);

    expect(screen.getByText(es.mealTypes.color.noneFree)).toBeInTheDocument();
    const enabled = screen
      .getAllByRole('radio')
      .filter((radio) => !(radio as HTMLInputElement).disabled);
    expect(enabled).toHaveLength(1);
    expect(enabled[0]).toBeChecked();
    expect(screen.getAllByText(/^En uso: /u)).toHaveLength(11);
  });

  it('disables every option while it is saving', () => {
    render(<Harness disabled />);

    for (const radio of screen.getAllByRole('radio')) {
      expect(radio).toBeDisabled();
    }
  });

  it('marks the swatches as decorative: the name is written next to them', () => {
    render(<Harness />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it.each([
    ['with free colors', () => <Harness />],
    ['with no free color', () => <Harness current={fullSchool[0]} mealTypes={fullSchool} />],
  ])('passes axe %s', async (_label, tree) => {
    const { container } = render(tree());

    expect(await wcagViolations(container)).toEqual([]);
  });
});
