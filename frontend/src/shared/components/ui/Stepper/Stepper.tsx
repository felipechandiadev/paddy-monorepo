'use client';

import React from 'react';

export interface StepperStep {
  id: string;
  label: string;
  /** Texto corto bajo el título, opcional. */
  description?: string;
}

interface StepperProps {
  steps: StepperStep[];
  /** id del paso actual. */
  current: string;
  /** Si se entrega, los pasos ya completados se pueden pulsar para volver. */
  onStepClick?: (id: string) => void;
  className?: string;
  ['data-test-id']?: string;
}

/** Indicador de pasos de un asistente: completado, actual y pendiente. */
export const Stepper: React.FC<StepperProps> = ({ steps, current, onStepClick, className = '', ...props }) => {
  const currentIndex = Math.max(
    0,
    steps.findIndex((step) => step.id === current),
  );

  return (
    <ol
      className={`flex w-full items-start ${className}`}
      aria-label="Progreso"
      data-test-id={props['data-test-id']}
    >
      {steps.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        const clickable = done && !!onStepClick;
        const circle = done
          ? 'bg-primary-600 border-primary-600 text-white'
          : active
            ? 'border-primary-600 bg-white text-primary-700'
            : 'border-gray-300 bg-white text-gray-400';

        const body = (
          <>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold ${circle}`}
            >
              {done ? '✓' : index + 1}
            </span>
            <span className="min-w-0 text-left">
              <span
                className={`block truncate text-sm ${active ? 'font-semibold text-primary-700' : done ? 'text-gray-700' : 'text-gray-500'}`}
              >
                {step.label}
              </span>
              {step.description && <span className="block truncate text-xs text-gray-500">{step.description}</span>}
            </span>
          </>
        );

        return (
          <li
            key={step.id}
            className={`flex items-center ${index < steps.length - 1 ? 'flex-1' : ''}`}
            aria-current={active ? 'step' : undefined}
          >
            {clickable ? (
              <button
                type="button"
                onClick={() => onStepClick(step.id)}
                className="flex items-center gap-2 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                {body}
              </button>
            ) : (
              <div className="flex items-center gap-2">{body}</div>
            )}
            {index < steps.length - 1 && (
              <span className={`mx-3 h-0.5 flex-1 rounded ${done ? 'bg-primary-600' : 'bg-gray-200'}`} aria-hidden />
            )}
          </li>
        );
      })}
    </ol>
  );
};

export default Stepper;
