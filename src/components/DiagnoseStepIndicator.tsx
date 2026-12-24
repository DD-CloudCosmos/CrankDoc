import Link from 'next/link'
import { Check } from 'lucide-react'

interface DiagnoseStepIndicatorProps {
  currentStep: 1 | 2 | 3
  bikeId?: string
}

const STEPS = [
  { number: 1, label: 'Select' },
  { number: 2, label: 'Symptom' },
  { number: 3, label: 'Fix' },
] as const

function getStepHref(stepNumber: number, bikeId?: string): string | null {
  if (stepNumber === 1) return '/diagnose'
  if (stepNumber === 2 && bikeId) return `/diagnose?bike=${bikeId}`
  return null
}

export function DiagnoseStepIndicator({ currentStep, bikeId }: DiagnoseStepIndicatorProps) {
  return (
    <div className="flex items-center justify-center gap-0 mb-3 md:mb-5 max-w-xs mx-auto">
      {STEPS.map((step, index) => {
        const isActive = step.number === currentStep
        const isCompleted = step.number < currentStep
        const isFuture = step.number > currentStep
        const href = isCompleted ? getStepHref(step.number, bikeId) : null

        return (
          <div key={step.number} className="flex items-center flex-1 last:flex-initial">
            <div className="flex items-center gap-1.5">
              {/* Step circle */}
              {isCompleted && href ? (
                <Link
                  href={href}
                  className="relative w-6 h-6 rounded-full text-xs bg-primary text-primary-foreground flex items-center justify-center after:absolute after:-inset-2.5"
                  aria-label={`Go back to ${step.label}`}
                >
                  <Check className="w-4 h-4" />
                </Link>
              ) : isCompleted ? (
                <div className="w-6 h-6 rounded-full text-xs bg-primary text-primary-foreground flex items-center justify-center">
                  <Check className="w-4 h-4" />
                </div>
              ) : isActive ? (
                <div className="w-6 h-6 rounded-full text-xs bg-primary text-primary-foreground flex items-center justify-center ">
                  {step.number}
                </div>
              ) : (
                <div className="w-6 h-6 rounded-full text-xs border-2 border-border flex items-center justify-center text-muted-foreground">
                  {step.number}
                </div>
              )}

              {/* Label */}
              <span
                className={`text-xs ${
                  isFuture ? 'text-muted-foreground' : 'text-foreground'
                }`}
              >
                {step.label}
              </span>
            </div>

            {/* Connecting line (not after the last step) */}
            {index < STEPS.length - 1 && (
              <div
                className={`h-px flex-1 mx-2 ${
                  step.number < currentStep ? 'bg-primary' : 'bg-border'
                }`}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
