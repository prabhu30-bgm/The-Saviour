import React, { useEffect, useRef } from 'react';
import { CheckCircle2, AlertTriangle, X } from 'lucide-react';

const attachLightDismissFallback = (dialog, onClose) => {
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) {
    return () => {};
  }

  const isOutside = (e) => {
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  let pressedOutside = false;
  const handlePointerDown = (e) => {
    pressedOutside = isOutside(e);
  };
  const handlePointerUp = (e) => {
    if (pressedOutside && isOutside(e)) {
      onClose();
    }
  };

  dialog.addEventListener('pointerdown', handlePointerDown);
  dialog.addEventListener('pointerup', handlePointerUp);
  return () => {
    dialog.removeEventListener('pointerdown', handlePointerDown);
    dialog.removeEventListener('pointerup', handlePointerUp);
  };
};

export const ProofReviewDialog = ({ incident, onConfirm, onClose }) => {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (incident && !dialog.open) {
      dialog.showModal();
    } else if (!incident && dialog.open) {
      dialog.close();
    }

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleClose);
    const cleanupFallback = attachLightDismissFallback(dialog, () => dialog.close());
    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback();
    };
  }, [incident, onClose]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="proof-review-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl"
    >
      {incident && (
        <div className="p-6">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <CheckCircle2 size={18} />
              </div>
              <h1 id="proof-review-title" className="text-sm font-bold text-slate-900">
                Review Rescue Proof &amp; Resolution
              </h1>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close review modal"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={16} />
            </button>
          </div>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Incident</p>
                <p className="mt-1 font-semibold text-slate-800">{incident.title}</p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Volunteer Responder</p>
                <p className="mt-1 font-semibold text-slate-800">
                  {incident.assignedVolunteer?.name || 'Assigned Volunteer'}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Resolution Summary Report
              </p>
              <p className="max-h-28 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 leading-relaxed text-slate-700">
                {incident.resolutionReport || 'No report submitted.'}
              </p>
            </div>

            {incident.resolutionImage && (
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Confirmation Proof Image
                </p>
                <div className="flex max-h-60 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <img
                    src={incident.resolutionImage}
                    alt="Rescue confirmation proof"
                    className="max-h-60 object-contain"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => dialogRef.current?.close()}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm(incident._id)}
              className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800"
            >
              Confirm Rescue
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
};

export const ConfirmActionDialog = ({ actionState, onConfirm, onClose }) => {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (actionState && !dialog.open) {
      dialog.showModal();
    } else if (!actionState && dialog.open) {
      dialog.close();
    }

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleClose);
    const cleanupFallback = attachLightDismissFallback(dialog, () => dialog.close());
    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback();
    };
  }, [actionState, onClose]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="confirm-action-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl"
    >
      {actionState && (
        <div className="p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <AlertTriangle size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <h1 id="confirm-action-title" className="text-sm font-bold text-slate-900">
                {actionState.title}
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {actionState.description}
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => dialogRef.current?.close()}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await onConfirm();
                dialogRef.current?.close();
              }}
              className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700"
            >
              {actionState.confirmLabel || 'Confirm'}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
};
