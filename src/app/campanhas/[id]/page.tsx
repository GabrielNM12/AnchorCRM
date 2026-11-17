import { Suspense } from "react";
import { CampaignDetailView } from "@/components/campaigns/CampaignDetailView";
import { Loading } from "@/components/ui";

// O id só é conhecido na requisição: lemos o params dentro do Suspense
// para o restante do layout continuar pré-renderizado.
export default function Page({ params }: PageProps<"/campanhas/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      {params.then(({ id }) => (
        <CampaignDetailView id={id} />
      ))}
    </Suspense>
  );
}
