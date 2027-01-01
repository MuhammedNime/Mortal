import React from 'react';

interface ModalDialogProps {
  open: boolean;
  title: string;
  ar: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export const ModalDialog: React.FC<ModalDialogProps> = ({
  open,
  title,
  ar,
  onClose,
  children,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-md rounded-[10px] border border-[#b47739] bg-[#1a0d10] text-[#efdbbd] p-5 shadow-2xl"
        dir={ar ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[#ffc46b] text-lg font-semibold mb-3">{title}</h2>
        {children}
      </div>
    </div>
  );
};
