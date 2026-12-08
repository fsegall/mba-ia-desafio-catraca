"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { listMyEvents, type EventSummary } from "@/lib/events";

export default function MeusEventosPage() {
  const [events, setEvents] = useState<EventSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listMyEvents()
      .then(setEvents)
      .catch(() => setError("Não foi possível carregar seus eventos."));
  }, []);

  return (
    <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
      <section className="mx-auto flex max-w-2xl flex-col gap-6">
        <p className="text-sm uppercase text-emerald-300">catraca</p>
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-semibold">Meus eventos</h1>
          <Link
            href="/organizador/eventos/novo"
            className="rounded bg-emerald-400 px-4 py-2 font-medium text-neutral-950"
          >
            Novo evento
          </Link>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        {events && events.length === 0 && (
          <p className="text-sm text-neutral-400">Você ainda não tem nenhum evento.</p>
        )}

        {events && events.length > 0 && (
          <ul className="flex flex-col gap-2">
            {events.map((event) => (
              <li key={event.id}>
                <Link
                  href={`/organizador/eventos/${event.id}`}
                  className="flex items-center justify-between rounded border border-neutral-700 px-4 py-3 hover:border-emerald-400"
                >
                  <span>{event.name}</span>
                  <span className="text-sm text-neutral-400">{event.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
