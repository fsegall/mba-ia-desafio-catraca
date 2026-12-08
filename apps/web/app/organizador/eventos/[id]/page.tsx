import { EventManagementView } from "./event-management-view";

// Toda a página depende de params.id; não há shell estático útil pra mostrar
// antes dele, então optamos pela rota bloqueante em vez de um Suspense vazio
// (ver node_modules/next/dist/docs/messages/blocking-prerender-runtime.md).
export const instant = false;

export default async function GestaoEventoPage(props: PageProps<"/organizador/eventos/[id]">) {
  const { id } = await props.params;
  return <EventManagementView eventId={id} />;
}
