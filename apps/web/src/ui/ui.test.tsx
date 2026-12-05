import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { UiGallery } from '../routes/UiGallery';
import { ToastProvider, MoneyInput } from '.';
import { useState } from 'react';

describe('ui', () => {
  it('gallery renders every component with no axe violations', async () => {
    const { container } = render(
      <ToastProvider>
        <UiGallery />
      </ToastProvider>,
    );
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } }); // jsdom can't compute colors
    expect(
      results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`),
    ).toEqual([]);
  });

  it('MoneyInput stores cents', async () => {
    let last: number | null = -1;
    function Wrap() {
      const [c, setC] = useState<number | null>(null);
      last = c;
      return <MoneyInput label="Price" cents={c} onCents={setC} />;
    }
    render(<Wrap />);
    await userEvent.type(screen.getByLabelText('Price'), '12.5');
    expect(last).toBe(1250);
  });

  it('typed confirmation blocks the destructive action until typed', async () => {
    render(
      <ToastProvider>
        <UiGallery />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Delete item…' }));
    const del = screen.getByRole('button', { name: 'Delete' });
    expect(del).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Type/), 'delete');
    expect(del).toBeEnabled();
  });
});
