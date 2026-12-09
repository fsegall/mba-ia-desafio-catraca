import { EventDetailView } from "./event-detail-view";

// Mesma justificativa da página de gestão do organizador: tudo depende de
// params.id, não há shell estático útil antes dele.
export const instant = false;

export default async function EventoPage(props: PageProps<"/events/[id]">) {
  const { id } = await props.params;
  return <EventDetailView eventId={id} />;
}
