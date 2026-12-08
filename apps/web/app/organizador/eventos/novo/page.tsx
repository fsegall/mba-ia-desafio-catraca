"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createEvent, EventApiError } from "@/lib/events";
import { FormField } from "@/components/form-field";

export default function NovoEventoPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [venue, setVenue] = useState("");
  const [capacityTotal, setCapacityTotal] = useState("1");
  const [priceCents, setPriceCents] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const created = await createEvent({
        name,
        startsAt: new Date(startsAt).toISOString(),
        venue,
        capacityTotal: Number(capacityTotal),
        priceCents: Math.round(Number(priceCents) * 100),
      });
      router.push(`/organizador/eventos/${created.id}`);
    } catch (cause) {
      setError(cause instanceof EventApiError ? cause.message : "Não foi possível criar o evento.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
      <section className="mx-auto flex max-w-sm flex-col gap-6">
        <p className="text-sm uppercase text-emerald-300">catraca</p>
        <h1 className="text-3xl font-semibold">Novo evento</h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FormField
            label="Nome"
            type="text"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />

          <FormField
            label="Data e hora"
            type="datetime-local"
            required
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
          />

          <FormField
            label="Local"
            type="text"
            required
            value={venue}
            onChange={(event) => setVenue(event.target.value)}
          />

          <FormField
            label="Lotação"
            type="number"
            required
            min={1}
            step={1}
            value={capacityTotal}
            onChange={(event) => setCapacityTotal(event.target.value)}
          />

          <FormField
            label="Preço (R$)"
            type="number"
            required
            min={0.01}
            step={0.01}
            value={priceCents}
            onChange={(event) => setPriceCents(event.target.value)}
          />

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="rounded bg-emerald-400 px-4 py-2 font-medium text-neutral-950 disabled:opacity-50"
          >
            {submitting ? "Criando..." : "Criar evento"}
          </button>
        </form>
      </section>
    </main>
  );
}
