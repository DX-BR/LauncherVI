import type { OperacaoDownload } from '@shared/downloads'
import { useDados, type Notificacao } from '../dados'
import { useI18n, type Chave } from '../i18n'
import { fotoDoProjeto } from './fotos'
import { IconeFechar } from './Icones'
import { estiloTema } from './temas'

const OPERACAO: Record<OperacaoDownload, Chave> = {
  instalar: 'operacao.instalar',
  atualizar: 'operacao.atualizar',
  trocar: 'operacao.trocar',
  reparar: 'operacao.reparar'
}

function Item({ n, nome }: { n: Notificacao; nome: string }): React.JSX.Element {
  const { t } = useI18n()
  const { dispensar } = useDados()
  const foto = fotoDoProjeto(n.projetoId)
  const operacao = n.operacao ? t(OPERACAO[n.operacao]) : ''
  const titulo =
    n.tipo === 'download-ok'
      ? t('notif.pronto', { operacao, tag: n.tag ?? '' })
      : n.tipo === 'download-erro'
        ? t('notif.falhou', { operacao, tag: n.tag ?? '' })
        : t('notif.jogoErro')
  return (
    <div
      className={`notificacao notif-${n.tipo === 'download-ok' ? 'ok' : 'erro'}`}
      style={estiloTema(n.projetoId)}
      role="status"
    >
      <div className="notif-topo">
        <span className="notif-app">LAUNCHER VI</span>
        <span className="notif-quando">{t('notif.agora')}</span>
        <button
          type="button"
          className="notif-fechar"
          aria-label={t('notif.fechar')}
          onClick={() => dispensar(n.id)}
        >
          <IconeFechar />
        </button>
      </div>
      <div className="notif-corpo">
        <span className="notif-avatar">
          {foto ? <img src={foto} alt="" /> : <span>{nome.slice(0, 1)}</span>}
        </span>
        <div>
          <strong>{nome}</strong>
          <p>{titulo}</p>
          {n.detalhe && <p className="notif-detalhe">{n.detalhe}</p>}
        </div>
      </div>
    </div>
  )
}

/** Notificações no canto da tela, como as do celular do jogo. */
export function Notificacoes(): React.JSX.Element {
  const { notificacoes, projetos } = useDados()
  const nome = (id: string): string => projetos?.find((p) => p.id === id)?.nome ?? id
  return (
    <div className="notificacoes" aria-live="polite">
      {notificacoes.map((n) => (
        <Item key={n.id} n={n} nome={nome(n.projetoId)} />
      ))}
    </div>
  )
}
