import { createFileRoute } from '@tanstack/react-router'
import { EstudioCampanhas } from '@/components/estudio/EstudioCampanhas'

export const Route = createFileRoute('/dashboard/admin/campanhas')({
  component: EstudioCampanhas,
})
