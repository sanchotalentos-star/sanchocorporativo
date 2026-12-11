import { createFileRoute } from '@tanstack/react-router'
import { EstudioCampanhas } from '@/components/estudio/EstudioCampanhas'

export const Route = createFileRoute('/dashboard/membro/campanhas')({
  component: EstudioCampanhas,
})
