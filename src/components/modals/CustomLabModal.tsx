import { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { EngineDot } from '../icons/InstrumentIcons';
import { CUSTOM_LAB_CHIPS } from '../../data/labs';
import { useFaultlineStore } from '../../store/useFaultlineStore';

export function CustomLabModal() {
  const isOpen = useFaultlineStore((s) => s.isCustomLabOpen);
  const isGenerating = useFaultlineStore((s) => s.isGeneratingCustomLab);
  const setOpen = useFaultlineStore((s) => s.setCustomLabOpen);
  const createCustomLab = useFaultlineStore((s) => s.createCustomLab);
  const engineMode = useFaultlineStore((s) => s.engineMode);

  const [question, setQuestion] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (q: string) => {
    if (!q.trim() || isGenerating) return;
    await createCustomLab(q);
    setQuestion('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-md p-4"
      style={{ backgroundColor: 'var(--modal-backdrop)' }}
    >
      <div className="instrument-panel rounded-2xl w-full max-w-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <EngineDot live={engineMode === 'gemini'} />
            <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-[#F4F3EE]">
              Create Custom Lab
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="w-7 h-7 rounded border border-white/[0.08] bg-[#17171B] text-[#8E8E98] hover:text-[#F4F3EE] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <p className="text-[12px] text-[#8E8E98] leading-relaxed">
            Paste any confusing STEM/CS concept or question. Synthesizes a 5-node prerequisite graph, misconception trap, Socratic prompt, and interactive 3D visualizer ({engineMode === 'gemini' ? 'Gemini 3 Flash' : 'Local Engine'}).
          </p>

          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={3}
            placeholder="Paste any confusing concept or homework question..."
            className="w-full rounded-md bg-[#17171B] border border-white/[0.1] focus:border-white/[0.3] outline-none px-3.5 py-2.5 text-[12px] text-[#F4F3EE] placeholder:text-[#5A5A64] resize-none selectable"
          />

          <div className="flex flex-col gap-1.5">
            <span className="text-[9.5px] font-mono uppercase tracking-[0.06em] text-[#5A5A64]">
              Examples
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_LAB_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => void handleSubmit(chip)}
                  className="px-2.5 py-1.5 rounded-md bg-[#17171B] hover:bg-[#222228] border border-white/[0.08] hover:border-white/[0.2] text-[10.5px] text-[#C8C8D0] transition-colors cursor-pointer text-left"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating || !question.trim()}
            onClick={() => void handleSubmit(question)}
            className="w-full h-10 rounded-xl primary-cta disabled:opacity-45 font-semibold text-[12.5px] flex items-center justify-center gap-2 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                <span>Synthesizing Lab...</span>
              </>
            ) : (
              <span>Generate Diagnostic Lab</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
