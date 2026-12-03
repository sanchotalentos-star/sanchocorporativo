export function EmConstrucao({ titulo, fase, itens }: { titulo: string; fase: string; itens: string[] }) {
  return (
    <section>
      <h1 className="titulo text-3xl">{titulo}</h1>
      <div className="mt-4 rounded-2xl border border-dashed border-borda bg-superficie p-5">
        <p className="text-sm text-suave">Chega na <b className="text-texto">{fase}</b>:</p>
        <ul className="mt-2 space-y-1 text-sm list-disc pl-5">
          {itens.map((i) => <li key={i}>{i}</li>)}
        </ul>
      </div>
    </section>
  );
}
