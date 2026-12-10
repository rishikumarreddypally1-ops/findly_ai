import { Lock, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { PrivateClueInput } from '@/schemas/report';

interface PrivateClueBuilderProps {
  title: string;
  subtitle: string;
  clues: PrivateClueInput[];
  onChange: (clues: PrivateClueInput[]) => void;
}

export function PrivateClueBuilder({
  title,
  subtitle,
  clues,
  onChange,
}: PrivateClueBuilderProps) {
  function addClue() {
    if (clues.length >= 5) return;
    onChange([
      ...clues,
      {
        mode: 'descriptive_detail',
        prompt: '',
        answer: '',
      },
    ]);
  }

  function updateClue(index: number, patch: Partial<PrivateClueInput>) {
    const next = clues.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    onChange(next);
  }

  function removeClue(index: number) {
    onChange(clues.filter((_, idx) => idx !== index));
  }

  return (
    <div className="rounded-2xl border border-indigo-500/25 bg-navy-950/60 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">{title}</h3>
            <Badge tone="indigo">Encrypted Vault</Badge>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{subtitle}</p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={addClue}
          disabled={clues.length >= 5}
        >
          <Plus className="h-3.5 w-3.5" />
          Add Private Clue ({clues.length}/5)
        </Button>
      </div>

      {clues.length === 0 ? (
        <p className="rounded-xl border border-navy-800 bg-navy-900/50 px-3.5 py-3 text-xs text-slate-400">
          No private clue added yet. Adding a non-visible detail (such as an item inside a pocket,
          a hidden sticker, or the last 4 digits of a serial number) strengthens ownership
          verification later.
        </p>
      ) : (
        <div className="space-y-3">
          {clues.map((clue, index) => (
            <div
              key={index}
              className="rounded-xl border border-navy-700 bg-navy-900/80 p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-indigo-300">
                  Private Clue #{index + 1}
                </span>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Clue ${index + 1} comparison mode`}
                    value={clue.mode}
                    onChange={(e) =>
                      updateClue(index, {
                        mode: e.target.value as 'exact_secret' | 'descriptive_detail',
                      })
                    }
                    className="rounded-lg border border-navy-600 bg-navy-950 px-2.5 py-1 text-xs text-slate-200 focus:border-indigo-400 focus:outline-none"
                  >
                    <option value="descriptive_detail">Descriptive Detail (Encrypted)</option>
                    <option value="exact_secret">Exact Code / Serial Suffix (Hashed)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => removeClue(index)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-navy-800 hover:text-rose-400"
                    aria-label={`Remove private clue ${index + 1}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400">
                  Verification question prompt (asked blindly without revealing the answer)
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  maxLength={180}
                  value={clue.prompt}
                  onChange={(e) => updateClue(index, { prompt: e.target.value })}
                  placeholder="e.g. What sticker is inside the front pocket?"
                  className="mt-1 w-full rounded-lg border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400">
                  Secret answer (stored hashed or encrypted — never returned to other users)
                </label>
                <input
                  type="text"
                  required
                  minLength={1}
                  maxLength={160}
                  value={clue.answer}
                  onChange={(e) => updateClue(index, { answer: e.target.value })}
                  placeholder="e.g. Blue dinosaur sticker"
                  className="mt-1 w-full rounded-lg border border-navy-600 bg-navy-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
