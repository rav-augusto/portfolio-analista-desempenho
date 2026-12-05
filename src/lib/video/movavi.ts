// Ler os cortes direto do projeto do Movavi (.mepx).
//
// Toda a deteccao de cortes por diferenca de quadro existe pra adivinhar
// uma informacao que o analista JA TEM: ele mesmo marcou onde cada lance
// comeca e termina, no Movavi, antes de exportar. O .mepx guarda isso.
//
// Medido no projeto do jogo contra o Danubio: 32 entradas de clipe = 16
// lances (cada um aparece duas vezes, video e audio), somando 129,3s —
// exatamente a duracao do MP4 exportado. A deteccao automatica no mesmo
// arquivo achou 31 lances numa versao e 2 noutra. Nao ha' comparacao.
//
// De brinde vem o tempo de cada lance NO JOGO ORIGINAL (sourcePosition):
// o lance das 1:09.7 do recorte e' o minuto 65:35 da partida de 75min.
// Isso nenhuma deteccao daria, porque nao esta' no MP4.
//
// O .mepx e' um ZIP com config.xml dentro. Leitura sem regex de proposito:
// buscar por indice e' mais chato de escrever e mais dificil de quebrar
// com um XML de 226KB numa linha so'.

import { unzipSync, strFromU8 } from 'fflate'

export type LanceMovavi = {
  /** Segundos no video EXPORTADO (o MP4 que ele carrega no sistema). */
  inicio: number
  fim: number
  /** Segundos no JOGO ORIGINAL, de onde o clipe foi recortado. */
  tempoJogo: number | null
}

export type ProjetoMovavi = {
  lances: LanceMovavi[]
  /** Duracao da partida original, em segundos. */
  duracaoJogoS: number | null
  /** Duracao somada dos clipes — tem que bater com o MP4 exportado. */
  duracaoExportS: number
}

const MARCA = '<Value type="Timeline::ClipTiming"'
const FIM = '</Value>'

/** Valor inteiro de <tag ... value="N"/> dentro de um bloco. */
function valor(bloco: string, tag: string): number | null {
  const i = bloco.indexOf('<' + tag + ' ')
  if (i < 0) return null
  const fim = bloco.indexOf('>', i)
  if (fim < 0) return null
  const dentro = bloco.slice(i, fim)
  const j = dentro.indexOf('value="')
  if (j < 0) return null
  const k = dentro.indexOf('"', j + 7)
  if (k < 0) return null
  const n = Number(dentro.slice(j + 7, k))
  return Number.isFinite(n) ? n : null
}

export async function lerProjetoMovavi(arquivo: File): Promise<ProjetoMovavi> {
  let zip: Record<string, Uint8Array>
  try {
    zip = unzipSync(new Uint8Array(await arquivo.arrayBuffer()))
  } catch {
    throw new Error('Não consegui abrir o .mepx. Ele precisa ser o arquivo de projeto do Movavi, não o vídeo.')
  }

  const nome = Object.keys(zip).find(n => n.toLowerCase().endsWith('config.xml'))
  if (!nome) throw new Error('O .mepx não tem config.xml dentro — formato de projeto diferente do esperado.')
  const xml = strFromU8(zip[nome])

  const partes = xml.split(MARCA)
  const vistos = new Set<string>()
  const lances: LanceMovavi[] = []
  let duracaoJogo: number | null = null

  for (let i = 1; i < partes.length; i++) {
    const corte = partes[i].indexOf(FIM)
    const bloco = corte < 0 ? partes[i] : partes[i].slice(0, corte)

    const ts = valor(bloco, 'timestamp')
    const dur = valor(bloco, 'duration')
    if (ts === null || dur === null || dur <= 0) continue

    // Cada lance aparece duas vezes: a trilha de video e a de audio
    // tem o mesmo recorte. Sem isto o analista veria 32 lances iguais
    // dois a dois.
    const chave = ts + 'x' + dur
    if (vistos.has(chave)) continue
    vistos.add(chave)

    const sp = valor(bloco, 'sourcePosition')
    const sd = valor(bloco, 'sourceDuration')
    if (sd && sd > (duracaoJogo ?? 0) * 1000) duracaoJogo = sd / 1000

    lances.push({
      inicio: ts / 1000,
      fim: (ts + dur) / 1000,
      tempoJogo: sp === null || sp === 0 ? null : sp / 1000,
    })
  }

  if (!lances.length) {
    throw new Error('Não achei nenhum clipe no projeto. Ele foi salvo com a linha do tempo montada?')
  }

  lances.sort((a, b) => a.inicio - b.inicio)
  return {
    lances,
    duracaoJogoS: duracaoJogo,
    duracaoExportS: lances.reduce((a, l) => a + (l.fim - l.inicio), 0),
  }
}

/** "65:35" — o minuto do lance na partida, pro analista se situar. */
export function minutoDoJogo(s: number): string {
  const m = Math.floor(s / 60)
  const r = Math.round(s % 60)
  return `${m}:${String(r).padStart(2, '0')}`
}
