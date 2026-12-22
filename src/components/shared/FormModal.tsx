import type { FormEvent, ReactNode } from 'react';
import { Button, Modal } from '@/components/ui';

export interface FormModalProps {
  isOpen: boolean;
  title: ReactNode;
  headerMeta?: ReactNode;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  isSubmitting?: boolean;
  submitDisabled?: boolean;
  submitLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: ReactNode;
}

/**
 * Standard form dialog wrapping Modal with submit busy-lock and cancel/submit footer.
 * @example
 * <FormModal isOpen={open} title="Create Task" onClose={close} onSubmit={save} isSubmitting={isPending}>
 *   <FormField label="Title"><Input ... /></FormField>
 * </FormModal>
 */
export function FormModal({
  isOpen,
  title,
  headerMeta,
  onClose,
  onSubmit,
  isSubmitting = false,
  submitDisabled = false,
  submitLabel = 'Save',
  cancelLabel = 'Cancel',
  variant = 'default',
  size = 'md',
  children,
}: FormModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      title={title}
      headerMeta={headerMeta}
      onClose={isSubmitting ? () => {} : onClose}
      size={size}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            form="rtm-form-modal"
            variant={variant === 'danger' ? 'danger' : 'primary'}
            isLoading={isSubmitting}
            disabled={submitDisabled || isSubmitting}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id="rtm-form-modal" onSubmit={onSubmit} className="flex flex-col gap-4">
        {children}
      </form>
    </Modal>
  );
}
