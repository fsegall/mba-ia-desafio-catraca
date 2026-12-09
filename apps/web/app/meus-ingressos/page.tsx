"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getCurrentUser, type AuthUser } from "@/lib/auth";
import { listMyTickets, type MyTicket } from "@/lib/tickets";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR");
}

export default function MeusIngressosPage() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null | "loading">("loading");
  const [tickets, setTickets] = useState<MyTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCurrentUser().then((user) => {
      setCurrentUser(user);
      if (!user || user.role !== "participant") return;
      listMyTickets()
        .then(setTickets)
        .catch(() => setError("Não foi possível carregar seus ingressos."));
    });
  }, []);

  if (currentUser === "loading") {
    return (
      <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
        <p className="text-sm text-neutral-400">Carregando...</p>
      </main>
    );
  }

  if (!currentUser) {
    return (
      <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
        <section className="mx-auto flex max-w-2xl flex-col gap-6">
          <p className="text-sm uppercase text-emerald-300">catraca</p>
          <h1 className="text-3xl font-semibold">Meus ingressos</h1>
          <Link
            href="/login"
            className="rounded border border-emerald-400 px-4 py-2 text-center font-medium text-emerald-300"
          >
            Entrar para ver seus ingressos
          </Link>
        </section>
      </main>
    );
  }

  if (currentUser.role !== "participant") {
    return (
      <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
        <p className="text-sm text-neutral-400">Esta página é exclusiva de participantes.</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
      <section className="mx-auto flex max-w-2xl flex-col gap-6">
        <p className="text-sm uppercase text-emerald-300">catraca</p>
        <h1 className="text-3xl font-semibold">Meus ingressos</h1>

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        {tickets && tickets.length === 0 && (
          <p className="text-sm text-neutral-400">Você ainda não comprou nenhum ingresso.</p>
        )}

        {tickets && tickets.length > 0 && (
          <ul className="flex flex-col gap-2">
            {tickets.map((ticket) => (
              <li
                key={ticket.id}
                className="flex flex-col gap-1 rounded border border-neutral-700 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-col">
                  <span className="font-medium">{ticket.event.name}</span>
                  <span className="text-sm text-neutral-400">
                    {formatDate(ticket.event.startsAt)} · {ticket.event.venue}
                  </span>
                </div>
                <div className="flex flex-col items-start gap-0.5 sm:items-end">
                  <span className="text-sm text-neutral-400">{ticket.status}</span>
                  <span className="font-mono text-sm text-emerald-300">{ticket.code}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
