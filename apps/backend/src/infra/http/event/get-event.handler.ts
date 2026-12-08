import { requireOrganizer } from "@/infra/http/middleware/require-organizer";
import type { GetEventForOrganizerUseCase } from "@/usecase/event/get-event-for-organizer.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

export class GetEventHandler {
  constructor(private readonly getEventForOrganizer: GetEventForOrganizerUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const organizer = requireOrganizer(req);

    const output = await this.getEventForOrganizer.execute({
      eventId: req.params["id"] ?? "",
      organizerId: organizer.id,
    });

    return { status: 200, body: { event: output.event } };
  }
}
