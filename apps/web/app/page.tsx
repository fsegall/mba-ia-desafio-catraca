"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { listStorefrontEvents, type StorefrontEventSummary } from "@/lib/storefront";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR");
}

function formatPrice(priceCents: number): string {
  return (priceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function VitrinePage() {
  const [events, setEvents] = useState<StorefrontEventSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listStorefrontEvents()
      .then(setEvents)
      .catch(() => setError("Não foi possível carregar os eventos."));
  }, []);

  return (
    <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
      <section className="mx-auto flex max-w-3xl flex-col gap-6">
        <p className="text-sm uppercase text-emerald-300">catraca</p>
        <h1 className="text-4xl font-semibold tracking-normal sm:text-5xl">Eventos</h1>

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        {events && events.length === 0 && (
          <p className="text-sm text-neutral-400">Nenhum evento publicado no momento.</p>
        )}

        {events && events.length > 0 && (
          <ul className="flex flex-col gap-3">
            {events.map((event) => (
              <li key={event.id}>
                <Link
                  href={`/events/${event.id}`}
                  className="flex flex-col gap-1 rounded border border-neutral-700 px-4 py-3 hover:border-emerald-400 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="font-medium">{event.name}</span>
                  <span className="text-sm text-neutral-400">
                    {formatDate(event.startsAt)} · {event.venue} · {formatPrice(event.priceCents)}
                  </span>
                  {event.availableSeats === 0 && (
                    <span className="text-sm font-medium text-red-400">Ingressos esgotados</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
