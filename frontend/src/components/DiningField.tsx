import type { ChangeEvent } from 'react';
import Form from 'react-bootstrap/Form';

interface DiningFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'date';
  /** Mensaje ya traducido del error del campo; con él el campo queda marcado como inválido. */
  error?: string;
  /** Ayuda ya traducida, ligada al campo. */
  help?: string;
  inputMode?: 'decimal';
  autoComplete?: string;
  disabled?: boolean;
  maxLength?: number;
}

/**
 * Un campo de los formularios del comedor: etiqueta visible, error bajo el campo con `aria-invalid` y
 * `aria-describedby`, y ayuda opcional. No tiene textos propios: llegan ya traducidos.
 */
export function DiningField({
  id,
  label,
  value,
  onChange,
  type = 'text',
  error,
  help,
  inputMode,
  autoComplete,
  disabled,
  maxLength,
}: DiningFieldProps) {
  const errorId = `${id}-error`;
  const helpId = `${id}-help`;
  const describedBy =
    [error === undefined ? undefined : errorId, help === undefined ? undefined : helpId]
      .filter((part) => part !== undefined)
      .join(' ') || undefined;
  return (
    <Form.Group controlId={id} className="mb-3">
      <Form.Label>{label}</Form.Label>
      <Form.Control
        type={type}
        value={value}
        isInvalid={error !== undefined}
        aria-invalid={error !== undefined}
        aria-describedby={describedBy}
        inputMode={inputMode}
        autoComplete={autoComplete}
        disabled={disabled}
        maxLength={maxLength}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          onChange(event.target.value);
        }}
      />
      {error !== undefined && (
        <Form.Control.Feedback type="invalid" id={errorId} className="d-block">
          {error}
        </Form.Control.Feedback>
      )}
      {help !== undefined && (
        <Form.Text id={helpId} className="text-body-secondary">
          {help}
        </Form.Text>
      )}
    </Form.Group>
  );
}
