import { describe, expect, it } from 'vitest';
import { mealTypeChipHtml } from './mealTypeChipHtml';
import { SUBJECT_COLOR_STYLES } from './subjectColors';
import { SUBJECT_COLORS } from './subjectOptions';

describe('mealTypeChipHtml', () => {
  it('writes the name over the background, the text and the border of its color', () => {
    const { background, text, border } = SUBJECT_COLOR_STYLES.green;

    expect(mealTypeChipHtml({ id: 'm1', name: 'Vegetariana', color: 'green' })).toBe(
      `<span class="meal-type" style="background-color: ${background}; color: ${text}; border-color: ${border};">Vegetariana</span>`,
    );
  });

  it('uses the styles of every color of the palette', () => {
    for (const color of SUBJECT_COLORS) {
      const html = mealTypeChipHtml({ id: 'm', name: 'Tipo', color });

      expect(html).toContain(`background-color: ${SUBJECT_COLOR_STYLES[color].background};`);
    }
  });

  it('escapes the name', () => {
    const html = mealTypeChipHtml({
      id: 'm1',
      name: 'Sin <b>gluten</b> & "lactosa"',
      color: 'blue',
    });

    expect(html).toContain('Sin &lt;b&gt;gluten&lt;/b&gt; &amp; &quot;lactosa&quot;');
    expect(html).not.toContain('<b>');
  });
});
