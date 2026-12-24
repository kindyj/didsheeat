import { Button, Form, Paragraph } from '@/ui';

interface ConfirmationProps {
  /** What happens on the second press. */
  words: string;
  submit_label: string;
  cancel_label: string;
  /** What it throws is shown, and the question stays. */
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}

/** Says what is about to happen, and does it only on a second press. */
export function Confirmation({
  words,
  submit_label,
  cancel_label,
  onConfirm,
  onCancel,
}: ConfirmationProps) {
  return (
    <>
      <Paragraph>{words}</Paragraph>
      <Form submit_label={submit_label} tone="danger" onSubmit={onConfirm} />
      <Button label={cancel_label} tone="plain" onPress={onCancel} />
    </>
  );
}
