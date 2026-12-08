import { requireOrganizer } from "@/infra/http/middleware/require-organizer";
import type { PublishEventUseCase } from "@/usecase/event/publish-event.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

export class PublishEventHandler {
  constructor(private readonly publishEvent: PublishEventUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const organizer = requireOrganizer(req);

    const output = await this.publishEvent.execute({
      eventId: req.params["id"] ?? "",
      organizerId: organizer.id,
    });

    return { status: 200, body: { event: output.event } };
  }
}
