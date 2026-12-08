"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { register, AuthError } from "@/lib/auth";
import { FormField } from "@/components/form-field";

export default function CadastroPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register({ name, email, password });
      router.push("/");
    } catch (cause) {
      setError(cause instanceof AuthError ? cause.message : "Não foi possível cadastrar.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-neutral-950 px-6 py-16 text-neutral-50">
      <section className="mx-auto flex max-w-sm flex-col gap-6">
        <p className="text-sm uppercase text-emerald-300">catraca</p>
        <h1 className="text-3xl font-semibold">Criar conta de participante</h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FormField
            label="Nome"
            type="text"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />

          <FormField
            label="E-mail"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />

          <FormField
            label="Senha"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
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
            {submitting ? "Cadastrando..." : "Cadastrar"}
          </button>
        </form>
      </section>
    </main>
  );
}
