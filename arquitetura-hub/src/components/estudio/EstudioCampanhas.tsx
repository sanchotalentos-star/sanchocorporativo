import { ExternalLink } from 'lucide-react'
import { memberKey } from '@/lib/memberStorage'

/**
 * Estúdio de Campanhas: ferramenta autônoma (public/estudio/campanhas.html)
 * embutida no hub. Cada membro tem as próprias campanhas salvas no
 * navegador, separadas pelo parâmetro `ns`.
 */
export function EstudioCampanhas() {
  const ns  = memberKey('campanhas')
  const src = `/estudio/campanhas.html?embed=1&ns=${encodeURIComponent(ns)}`
  const full = `/estudio/campanhas.html?ns=${encodeURIComponent(ns)}`

  return (
    <div style={{ padding: '20px 0 24px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#C5A880', margin: 0 }}>
            Campanhas de evidência
          </p>
          <p style={{ fontSize: 14, color: '#6B6560', margin: '4px 0 0', maxWidth: 640, lineHeight: 1.5 }}>
            Do briefing às peças: benchmark cruzado com outros segmentos, mote, narrativa em 5 atos,
            canais de presença (eventos próprios, parceiros e palcos), textos para imprensa, redes e WhatsApp.
          </p>
        </div>
        <a href={full} target="_blank" rel="noopener"
           style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: '#0F0E0D', textDecoration: 'none', border: '1px solid #E5E1DA', borderRadius: 6, padding: '7px 12px', background: '#fff' }}>
          <ExternalLink size={13} /> Abrir em tela cheia
        </a>
      </div>
      <iframe
        title="Estúdio de Campanhas"
        src={src}
        style={{ width: '100%', height: 'calc(100vh - 150px)', minHeight: 640, border: '1px solid #E5E1DA', borderRadius: 10, background: '#fff' }}
      />
    </div>
  )
}
