type Proposta = { id: string; categoria: string; contract_id: string | null };
type Grupo = { motivo: string; quantidade: number; primeira: string };

export function resumirRevisao(propostas: Proposta[], total: number | null) {
  if (total === null || propostas.length !== total) return null;
  const grupos = new Map<string, Grupo>();
  for (const proposta of propostas) {
    let motivo = "Conferir sugestão de conciliação";
    if (proposta.categoria === "aluguel" && !proposta.contract_id) {
      motivo = "Conferir aluguel sem contrato vinculado";
    } else if (proposta.categoria === "outro") {
      motivo = "Revisar lançamento classificado como outro";
    }
    const grupo = grupos.get(motivo);
    if (grupo) grupo.quantidade++;
    else grupos.set(motivo, { motivo, quantidade: 1, primeira: proposta.id });
  }
  return Array.from(grupos.values());
}
