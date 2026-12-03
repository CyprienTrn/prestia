import { Messagerie } from "@/components/messagerie/Messagerie";
import { useNonLus } from "@/hooks/useMessagerie";
import { useTitle } from "@/hooks/useTitle";

/** Espace pro : messages des clients. Routes /espace/messages et /espace/messages/:conversationId. */
export function MessagesPage() {
  const nonLus = useNonLus();
  useTitle(nonLus ? `(${nonLus}) Messages` : "Messages");

  return (
    <main className="lg:h-dvh lg:p-6">
      <div className="h-full lg:overflow-hidden lg:rounded-lg lg:border lg:border-line lg:bg-raised lg:shadow-card">
        <Messagerie role="pro" base="/espace/messages" />
      </div>
    </main>
  );
}
