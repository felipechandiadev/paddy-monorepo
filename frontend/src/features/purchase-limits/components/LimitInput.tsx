import { TextField } from '@/shared/components/ui/TextField/TextField';

interface Props {
  label: string;
  /** Solo dígitos; vacío = sin límite. */
  digits: string;
  onChange: (digits: string) => void;
  disabled?: boolean;
  compact?: boolean;
  'data-test-id'?: string;
}

/** Campo de límite con separador de miles. */
export default function LimitInput({ digits, onChange, ...props }: Props) {
  return (
    <TextField
      {...props}
      value={digits ? Number(digits).toLocaleString('es-CL') : ''}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 12))}
      inputMode="numeric"
    />
  );
}
