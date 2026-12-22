import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '../i18n/i18n';
import { wcagViolations } from '../testSupport/wcag';
import { SUBJECT_COLOR_STYLES } from '../utils/subjectColors';
import { SUBJECT_COLORS } from '../utils/subjectOptions';
import { MealTypeChip } from './MealTypeChip';

describe('MealTypeChip', () => {
  it('writes the name of the meal type, so the color is never the only clue', () => {
    render(<MealTypeChip id="chip-1" name="Sin gluten" color="orange" />);

    expect(screen.getByText('Sin gluten')).toHaveAttribute('id', 'chip-1');
  });

  it.each(SUBJECT_COLORS.map((color) => [color]))(
    'paints %s with the background, the text and the border of its style',
    (color) => {
      render(<MealTypeChip id="chip" name="Vegetariana" color={color} />);

      expect(screen.getByText('Vegetariana')).toHaveStyle({
        backgroundColor: SUBJECT_COLOR_STYLES[color].background,
        color: SUBJECT_COLOR_STYLES[color].text,
        borderColor: SUBJECT_COLOR_STYLES[color].border,
      });
    },
  );

  it('breaks a very long name instead of overflowing', () => {
    render(<MealTypeChip id="chip" name={'x'.repeat(100)} color="blue" />);

    expect(screen.getByText('x'.repeat(100))).toHaveClass('text-break');
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<MealTypeChip id="chip" name="Sin gluten" color="orange" />);

    expect(await wcagViolations(container)).toEqual([]);
  });
});
