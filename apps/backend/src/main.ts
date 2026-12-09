import { pathToFileURL } from "node:url";
import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";

import { config } from "@/config/env";
import { GetHelloUseCase } from "@/usecase/hello/get-hello.usecase";
import { GetHealthUseCase } from "@/usecase/health/get-health.usecase";
import { RegisterParticipantUseCase } from "@/usecase/auth/register-participant.usecase";
import { LoginUseCase } from "@/usecase/auth/login.usecase";
import { LogoutUseCase } from "@/usecase/auth/logout.usecase";
import { GetCurrentUserUseCase } from "@/usecase/auth/get-current-user.usecase";
import { CreateEventUseCase } from "@/usecase/event/create-event.usecase";
import { EditEventUseCase } from "@/usecase/event/edit-event.usecase";
import { PublishEventUseCase } from "@/usecase/event/publish-event.usecase";
import { CancelEventUseCase } from "@/usecase/event/cancel-event.usecase";
import { ListMyEventsUseCase } from "@/usecase/event/list-my-events.usecase";
import { GetEventForOrganizerUseCase } from "@/usecase/event/get-event-for-organizer.usecase";
import { GetEventPanelUseCase } from "@/usecase/event/get-event-panel.usecase";
import { PurchaseTicketUseCase } from "@/usecase/ticket/purchase-ticket.usecase";
import { ResolveGatewayOutcomeUseCase } from "@/usecase/ticket/resolve-gateway-outcome.usecase";
import { CascadeTicketsUseCase } from "@/usecase/ticket/cascade-tickets.usecase";
import { StorefrontUseCase } from "@/usecase/storefront/storefront.usecase";
import { StorefrontDetailUseCase } from "@/usecase/storefront/storefront-detail.usecase";
import { CheckInTicketUseCase } from "@/usecase/ticket/check-in-ticket.usecase";
import { ListMyTicketsUseCase } from "@/usecase/ticket/list-my-tickets.usecase";
import { GetSellableEventsForPartnerUseCase } from "@/usecase/event/get-sellable-events-for-partner.usecase";
import { GetTicketForPartnerUseCase } from "@/usecase/ticket/get-ticket-for-partner.usecase";
import { PrismaDatabaseHealthGateway } from "@/infra/gateway/prisma-database-health.gateway";
import { PaymentGatewaySimulator } from "@/infra/gateway/payment-gateway.simulator";
import { PrismaUserRepository } from "@/infra/persistence/prisma-user.repository";
import { PrismaSessionRepository } from "@/infra/persistence/prisma-session.repository";
import { PrismaEventRepository } from "@/infra/persistence/prisma-event.repository";
import { PrismaTicketRepository } from "@/infra/persistence/prisma-ticket.repository";
import { PrismaEventOccupancyAdapter } from "@/infra/persistence/prisma-event-occupancy.adapter";
import { BcryptPasswordHasher } from "@/infra/security/bcrypt-password-hasher";
import { RandomSessionTokenGenerator } from "@/infra/security/random-session-token.generator";
import { ApiKeyGuard } from "@/infra/http/middleware/api-key.guard";
import { GetHelloHandler } from "@/infra/http/hello/get-hello.handler";
import { GetHealthHandler } from "@/infra/http/health/get-health.handler";
import { RegisterHandler } from "@/infra/http/auth/register.handler";
import { LoginHandler } from "@/infra/http/auth/login.handler";
import { LogoutHandler } from "@/infra/http/auth/logout.handler";
import { GetMeHandler } from "@/infra/http/auth/get-me.handler";
import { CreateEventHandler } from "@/infra/http/event/create-event.handler";
import { EditEventHandler } from "@/infra/http/event/edit-event.handler";
import { PublishEventHandler } from "@/infra/http/event/publish-event.handler";
import { CancelEventHandler } from "@/infra/http/event/cancel-event.handler";
import { ListMyEventsHandler } from "@/infra/http/event/list-my-events.handler";
import { GetEventHandler } from "@/infra/http/event/get-event.handler";
import { GetEventPanelHandler } from "@/infra/http/event/get-event-panel.handler";
import { PurchaseTicketHandler } from "@/infra/http/ticket/purchase-ticket.handler";
import { ListStorefrontEventsHandler } from "@/infra/http/public/list-storefront-events.handler";
import { GetStorefrontEventHandler } from "@/infra/http/public/get-storefront-event.handler";
import { CheckInTicketHandler } from "@/infra/http/ticket/check-in-ticket.handler";
import { ListMyTicketsHandler } from "@/infra/http/ticket/list-my-tickets.handler";
import { ListPartnerEventsHandler } from "@/infra/http/partner/list-partner-events.handler";
import { PurchaseTicketForPartnerHandler } from "@/infra/http/partner/purchase-ticket-for-partner.handler";
import { GetPartnerTicketHandler } from "@/infra/http/partner/get-partner-ticket.handler";
import { buildHttpRoutes } from "@/infra/http/index";
import { buildFastifyServer } from "@/infra/http/fastify-server";

export function bootstrap(): Promise<FastifyInstance> {
  const prisma = new PrismaClient({ datasources: { db: { url: config.databaseUrl } } });
  const databaseHealth = new PrismaDatabaseHealthGateway(prisma);
  const userRepository = new PrismaUserRepository(prisma);
  const sessionRepository = new PrismaSessionRepository(prisma);
  const eventRepository = new PrismaEventRepository(prisma);
  const ticketRepository = new PrismaTicketRepository(prisma);
  const passwordHasher = new BcryptPasswordHasher();
  const sessionTokenGenerator = new RandomSessionTokenGenerator();
  const eventOccupancyGateway = new PrismaEventOccupancyAdapter(prisma);
  const paymentGateway = new PaymentGatewaySimulator(config.gatewayFastModeDivisor);

  const getHello = new GetHelloUseCase();
  const getHealth = new GetHealthUseCase(databaseHealth);
  const registerParticipant = new RegisterParticipantUseCase(
    userRepository,
    sessionRepository,
    passwordHasher,
    sessionTokenGenerator,
    config.sessionTtlMs,
  );
  const login = new LoginUseCase(
    userRepository,
    sessionRepository,
    passwordHasher,
    sessionTokenGenerator,
    config.sessionTtlMs,
  );
  const logout = new LogoutUseCase(sessionRepository);
  const getCurrentUser = new GetCurrentUserUseCase(sessionRepository, userRepository);

  const createEvent = new CreateEventUseCase(eventRepository);
  const editEvent = new EditEventUseCase(eventRepository, eventOccupancyGateway);
  const publishEvent = new PublishEventUseCase(eventRepository);
  const cascadeTickets = new CascadeTicketsUseCase(ticketRepository);
  const cancelEvent = new CancelEventUseCase(eventRepository, cascadeTickets);
  const listMyEvents = new ListMyEventsUseCase(eventRepository);
  const getEventForOrganizer = new GetEventForOrganizerUseCase(eventRepository);
  const getEventPanel = new GetEventPanelUseCase(eventRepository, ticketRepository);
  const resolveGatewayOutcome = new ResolveGatewayOutcomeUseCase(ticketRepository);
  const purchaseTicket = new PurchaseTicketUseCase(
    eventRepository,
    ticketRepository,
    paymentGateway,
    resolveGatewayOutcome,
  );
  const storefront = new StorefrontUseCase(eventRepository, ticketRepository);
  const storefrontDetail = new StorefrontDetailUseCase(eventRepository, ticketRepository);
  const checkInTicket = new CheckInTicketUseCase(eventRepository, ticketRepository);
  const listMyTickets = new ListMyTicketsUseCase(ticketRepository, eventRepository);
  const getSellableEventsForPartner = new GetSellableEventsForPartnerUseCase(eventRepository, eventOccupancyGateway);
  const getTicketForPartner = new GetTicketForPartnerUseCase(ticketRepository);
  const apiKeyGuard = new ApiKeyGuard(config.partnerApiKey);

  const getHelloHandler = new GetHelloHandler(getHello);
  const getHealthHandler = new GetHealthHandler(getHealth);
  const registerHandler = new RegisterHandler(
    registerParticipant,
    config.sessionCookieName,
    config.sessionTtlMs,
  );
  const loginHandler = new LoginHandler(login, config.sessionCookieName, config.sessionTtlMs);
  const logoutHandler = new LogoutHandler(logout, config.sessionCookieName);
  const getMeHandler = new GetMeHandler();
  const createEventHandler = new CreateEventHandler(createEvent);
  const editEventHandler = new EditEventHandler(editEvent);
  const publishEventHandler = new PublishEventHandler(publishEvent);
  const cancelEventHandler = new CancelEventHandler(cancelEvent);
  const listMyEventsHandler = new ListMyEventsHandler(listMyEvents);
  const getEventHandler = new GetEventHandler(getEventForOrganizer);
  const getEventPanelHandler = new GetEventPanelHandler(getEventPanel);
  const purchaseTicketHandler = new PurchaseTicketHandler(purchaseTicket);
  const listStorefrontEventsHandler = new ListStorefrontEventsHandler(storefront);
  const getStorefrontEventHandler = new GetStorefrontEventHandler(storefrontDetail);
  const checkInTicketHandler = new CheckInTicketHandler(checkInTicket);
  const listMyTicketsHandler = new ListMyTicketsHandler(listMyTickets);
  const listPartnerEventsHandler = new ListPartnerEventsHandler(apiKeyGuard, getSellableEventsForPartner);
  const purchaseTicketForPartnerHandler = new PurchaseTicketForPartnerHandler(apiKeyGuard, purchaseTicket);
  const getPartnerTicketHandler = new GetPartnerTicketHandler(apiKeyGuard, getTicketForPartner);

  const routes = buildHttpRoutes({
    getHelloHandler,
    getHealthHandler,
    registerHandler,
    loginHandler,
    logoutHandler,
    getMeHandler,
    createEventHandler,
    editEventHandler,
    publishEventHandler,
    cancelEventHandler,
    listMyEventsHandler,
    getEventHandler,
    getEventPanelHandler,
    purchaseTicketHandler,
    listStorefrontEventsHandler,
    getStorefrontEventHandler,
    checkInTicketHandler,
    listMyTicketsHandler,
    listPartnerEventsHandler,
    purchaseTicketForPartnerHandler,
    getPartnerTicketHandler,
  });
  const app = buildFastifyServer({
    routes,
    logger: { level: config.logLevel },
    corsOrigin: config.webOrigin,
    sessionCookieName: config.sessionCookieName,
    resolveSessionUser: async (token) => {
      const output = await getCurrentUser.execute({ token });
      return output.user;
    },
  });

  app.addHook("onClose", () => prisma.$disconnect());
  return Promise.resolve(app);
}

async function start(): Promise<void> {
  const app = await bootstrap();
  await app.listen({ port: config.port, host: "0.0.0.0" });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await start();
}
