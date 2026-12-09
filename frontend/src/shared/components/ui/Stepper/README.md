# Stepper

Indicador de pasos para asistentes (wizards). No maneja el estado: el padre decide el paso actual.

```tsx
<Stepper
  steps={[{ id: 'base', label: 'Base' }, { id: 'rule', label: 'Regla' }, { id: 'preview', label: 'Vista previa' }]}
  current={step}
  onStepClick={setStep} // opcional: permite volver a pasos completados
/>
```

Para botones +/− de números usa `NumberStepper`.
