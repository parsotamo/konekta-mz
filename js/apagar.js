// Apagar a conta a partir da web, sem a aplicação (exigência da Play Store).
//
// Faz o mesmo que o ecrã /apagar-conta da aplicação: entra com o e-mail e a
// palavra-passe e chama a Edge Function `apagar-conta`, que apaga a conta da
// sessão -- nunca uma que venha no pedido. São dois pedidos HTTP simples, sem
// o supabase-js: a página fica com poucos quilobytes e sem dependências.
//
// Não toca no DOM nem na rede por conta própria (o `fetch` entra como
// argumento), para se testar no Node: testes/apagar.test.js.

export const PALAVRA = 'APAGAR'

/** Como no ecrã da aplicação: sem espaços à volta, maiúsculas ou minúsculas. */
export function confirmado(escrito) {
  return String(escrito ?? '').trim().toUpperCase() === PALAVRA
}

/** O primeiro problema do formulário, ou `null` se está pronto a enviar. */
export function validar({ email, palavraPasse, confirmacao }) {
  const e = String(email ?? '').trim()
  if (!e || !e.includes('@')) return 'Escreva o e-mail com que entra na Konekta.'
  if (!palavraPasse) return 'Escreva a palavra-passe.'
  if (!confirmado(confirmacao)) return `Para confirmar, escreva ${PALAVRA}.`
  return null
}

/** A frase para uma recusa do Supabase ao entrar, ou `null` se não se conhece. */
export function erroAoEntrar(estado, corpo) {
  const codigo = corpo?.error_code ?? corpo?.error
  if (estado === 429 || codigo === 'over_request_rate_limit') {
    return 'Demasiadas tentativas. Espere alguns minutos e tente outra vez.'
  }
  if (codigo === 'invalid_credentials' || codigo === 'invalid_grant') {
    return 'O e-mail ou a palavra-passe não estão certos.'
  }
  if (codigo === 'email_not_confirmed') {
    return 'Este e-mail ainda não foi confirmado, por isso não se consegue ' +
      'entrar. Peça o apagar da conta por e-mail, como se explica em baixo.'
  }
  return null
}

async function lerJson(resposta) {
  try {
    return await resposta.json()
  } catch {
    return {}
  }
}

/**
 * Entra e apaga. Devolve `{ ok: true }` ou `{ ok: false, mensagem }`.
 *
 * `servidor` traz `url`, `chave`, `contacto` e, nos testes, um `fetch` falso.
 */
export async function apagarConta(dados, servidor) {
  const { url, chave, contacto } = servidor
  const pedir = servidor.fetch ?? globalThis.fetch.bind(globalThis)

  const invalido = validar(dados)
  if (invalido) return { ok: false, mensagem: invalido }

  const semLigacao =
    'Sem ligação à internet. Verifique a ligação e tente outra vez.'
  const geral = 'Não foi possível apagar a conta. Tente outra vez daqui a ' +
    `pouco ou escreva para ${contacto}.`

  // 1. Entrar.
  let resposta
  try {
    resposta = await pedir(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: chave, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: String(dados.email).trim(),
        password: dados.palavraPasse,
      }),
    })
  } catch {
    return { ok: false, mensagem: semLigacao }
  }
  const sessao = await lerJson(resposta)
  if (!resposta.ok || !sessao.access_token) {
    return { ok: false, mensagem: erroAoEntrar(resposta.status, sessao) ?? geral }
  }

  // 2. Apagar.
  const comSessao = { apikey: chave, Authorization: `Bearer ${sessao.access_token}` }
  try {
    resposta = await pedir(`${url}/functions/v1/apagar-conta`, {
      method: 'POST',
      headers: { ...comSessao, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmacao: PALAVRA }),
    })
  } catch {
    // O pedido pode ter chegado e só a resposta se ter perdido.
    return {
      ok: false,
      mensagem: 'A ligação falhou a meio, e não se sabe se a conta foi ' +
        'apagada. Tente entrar na aplicação: se a conta já não existir, foi.',
    }
  }
  const resultado = await lerJson(resposta)
  if (resposta.ok && resultado.apagada === true) return { ok: true }

  // A conta ficou: fecha-se a sessão que se abriu só para isto.
  try {
    await pedir(`${url}/auth/v1/logout`, { method: 'POST', headers: comSessao })
  } catch {
    // Sem importância: a sessão expira sozinha.
  }
  return { ok: false, mensagem: geral }
}
