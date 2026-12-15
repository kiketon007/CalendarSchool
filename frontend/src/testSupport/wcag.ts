import axe from 'axe-core';

/**
 * Violaciones de las reglas automáticas de WCAG 2.1 nivel AA de un contenedor, como texto legible. El
 * contraste lo mide el navegador, no jsdom.
 */
export async function wcagViolations(container: HTMLElement): Promise<string[]> {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
  );
}
