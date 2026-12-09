import { requireOrganizer } from "@/infra/http/middleware/require-organizer";
import type { GetEventPanelUseCase } from "@/usecase/event/get-event-panel.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

export class GetEventPanelHandler {
  constructor(private readonly getEventPanel: GetEventPanelUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const organizer = requireOrganizer(req);

    const panel = await this.getEventPanel.execute({
      eventId: req.params["id"] ?? "",
      organizerId: organizer.id,
    });

    return { status: 200, body: panel };
  }
}
