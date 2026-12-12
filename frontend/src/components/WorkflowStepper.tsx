import { Check } from 'lucide-react';
import { useLanguage } from '../context/useLanguage';

interface WorkflowStepperProps {
  currentStep: 1 | 2 | 3;
}

export default function WorkflowStepper({ currentStep }: WorkflowStepperProps) {
  const { t } = useLanguage();

  const steps = [
    { num: 1, label: t('Upload File', 'ផ្ទុកឡើងឯកសារ') },
    { num: 2, label: t('Select Model', 'ជ្រើសរើសម៉ូដែល') },
    { num: 3, label: t('Recognize & Index', 'ទទួលស្គាល់ និងរក្សាទុក') },
  ];

  return (
    <div className="max-w-2xl mx-auto mb-6 sm:mb-8 px-1">
      <div className="flex items-start sm:items-center justify-between gap-1">
        {steps.map((step, idx) => {
          const isDone = currentStep > step.num;
          const isActive = currentStep === step.num;
          return (
            <div key={step.num} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 text-center sm:text-left min-w-0">
                <div
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                    isDone
                      ? 'bg-cyan-600 text-white'
                      : isActive
                      ? 'bg-sky-900 text-white ring-4 ring-sky-100'
                      : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {isDone ? <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : step.num}
                </div>
                <span
                  className={`text-[11px] sm:text-sm font-semibold leading-tight sm:whitespace-nowrap ${
                    isActive || isDone ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </span>
              </div>

              {idx < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 sm:mx-4 mt-3.5 sm:mt-0 rounded ${
                    isDone ? 'bg-cyan-600' : 'bg-slate-200'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
