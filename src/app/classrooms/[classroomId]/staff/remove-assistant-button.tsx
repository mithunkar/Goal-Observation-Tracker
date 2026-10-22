"use client";

type RemoveAssistantButtonProps = {
  action: () => Promise<void>;
  assistantName: string;
};

export function RemoveAssistantButton({
  action,
  assistantName,
}: RemoveAssistantButtonProps) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        const confirmed = window.confirm(
          `Remove ${assistantName} from this classroom? They will immediately lose access, but their historical observations will be kept.`,
        );
        if (!confirmed) {
          event.preventDefault();
        }
      }}
    >
      <button className="danger-action" type="submit">
        Remove assistant
      </button>
    </form>
  );
}
